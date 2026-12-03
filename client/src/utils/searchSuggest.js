// Gợi ý khi đang gõ ở ô tìm nhanh: đoán tiếp chữ đang gõ dở dựa trên phần đã hiểu.
//   "studio q"   → Studio · Quận 1, Studio · Quận 3...
//   "1pn bình t" → 1 phòng ngủ · Bình Thạnh
//   "q3 du"      → Quận 3 · dưới 5 / 8 / 10 triệu
// Chạy trên trình duyệt, không gọi server. Chỉ gợi ý khu vực đang có phòng (danh sách từ GET /api/rooms/areas).
// Có đuôi .js ở import để test chạy bằng Node (npm test) cũng import được.
import { areaAliases, normalizeText, parseSearchText } from "./searchParser.js";

// Các cách gõ của từng loại phòng, dùng để đoán khi khách mới gõ vài chữ đầu
const LAYOUT_WORDS = {
  studio: ["studio"],
  duplex: ["duplex"],
  "1br": ["1pn", "1 phong ngu", "1br"],
  "2br": ["2pn", "2 phong ngu", "2br"],
  "3br": ["3pn", "3 phong ngu", "3br"],
};

const UNDER_PRESETS = [5000000, 8000000, 10000000, 15000000];
const OVER_PRESETS = [8000000, 10000000, 15000000];

const MAX_SUGGESTIONS = 5;

const MAX_TAIL_WORDS = 3;

function sameFilters(a, b) {
  return a.area === b.area && a.layout === b.layout && a.minPrice === b.minPrice && a.maxPrice === b.maxPrice;
}

// Tìm phần đang gõ dở ở cuối câu. Trả { free, used }:
//   free: CỤM chữ cuối web chưa hiểu (tối đa 3 chữ), vd "binh t" khi đang gõ "Bình T(hạnh)".
//         Đoán theo cả cụm, không tách lẻ chữ "t" (nếu tách sẽ khớp nhầm "Tân Bình").
//   used: chữ cuối đã được hiểu thành điều kiện (vd "quận 1": chữ "1" là số quận), khi đó vẫn đoán tiếp
//         khu vực theo 1-2 chữ cuối ("quận 1" → "quận 10"), nhưng không đoán loại phòng / giá từ chữ đó.
// Câu kết thúc bằng dấu cách nghĩa là đã gõ xong chữ cuối → không có phần dở.
function findTail(text, normalized, base) {
  const result = { free: "", used: [] };
  if (/\s$/.test(text)) {
    return result;
  }

  const words = normalized.split(" ");
  // Bỏ dần 1, 2, 3 chữ cuối: kết quả hiểu được vẫn y như cũ nghĩa là các chữ đó chưa được hiểu
  let freeCount = 0;
  for (let size = 1; size <= MAX_TAIL_WORDS && size <= words.length; size++) {
    const prefix = parseSearchText(words.slice(0, words.length - size).join(" ")).filters;
    if (!sameFilters(prefix, base)) {
      break;
    }
    freeCount = size;
  }

  if (freeCount > 0) {
    result.free = words.slice(words.length - freeCount).join(" ");
  } else {
    result.used.push(words[words.length - 1]);
    if (words.length >= 2) {
      result.used.push(words[words.length - 2] + " " + words[words.length - 1]);
    }
  }
  return result;
}

function startsWithAny(phrases, tails) {
  for (const phrase of phrases) {
    for (const tail of tails) {
      if (tail !== "" && phrase.startsWith(tail)) {
        return true;
      }
    }
  }
  return false;
}

// text: câu đang gõ. areas: [{ area, count }] khu vực đang có phòng.
// Trả tối đa 5 bộ lọc gợi ý { area, layout, minPrice, maxPrice } (giá trị dạng chuỗi như ở trang chủ)
export function buildSuggestions(text, areas) {
  const normalized = normalizeText(text);
  if (normalized === "") {
    return [];
  }

  const parsed = parseSearchText(text);
  const base = parsed.filters;
  const tailInfo = findTail(text, normalized, base);

  // Khu vực: khớp CẢ cụm chưa hiểu ("binh t" không được khớp "Tân Bình" chỉ vì chữ "t"),
  // hoặc 1-2 chữ cuối đã hiểu (để "quận 1" vẫn gợi ý "quận 10")
  let areaTails = tailInfo.used;
  // Loại phòng / giá: cả cụm chưa hiểu và riêng chữ cuối của cụm (vd "gan 1p" vẫn đoán được "1pn")
  let freeTails = [];
  let lastFreeWord = "";
  if (tailInfo.free !== "") {
    areaTails = [tailInfo.free];
    const freeWords = tailInfo.free.split(" ");
    lastFreeWord = freeWords[freeWords.length - 1];
    freeTails = [tailInfo.free, lastFreeWord];
  }
  // Câu kết thúc bằng dấu cách (vừa gõ xong 1 chữ)
  const finishedWord = /\s$/.test(text);

  const results = [];
  const seen = [];
  function add(filters) {
    const key = filters.area + "|" + filters.layout + "|" + filters.minPrice + "|" + filters.maxPrice;
    if (key === "|||" || seen.includes(key)) {
      return;
    }
    seen.push(key);
    results.push(filters);
  }

  // 1. Chính phần đã hiểu (vd "studio quận 3")
  if (parsed.found) {
    add(base);
  }

  // 2. Đoán khu vực (khu vực nhiều phòng đứng trước). Kể cả khi đã hiểu được 1 khu vực:
  //    gõ "quận 1" thì có thể khách đang định gõ "quận 10", "quận 11"
  if (areaTails.length > 0) {
    const sorted = areas.slice().sort((a, b) => b.count - a.count);
    for (const item of sorted) {
      if (item.area !== base.area && startsWithAny(areaAliases(item.area), areaTails)) {
        add({ ...base, area: item.area });
      }
    }
  }

  // 3. Đoán loại phòng
  if (base.layout === "" && freeTails.length > 0) {
    for (const layout of Object.keys(LAYOUT_WORDS)) {
      if (startsWithAny(LAYOUT_WORDS[layout], freeTails)) {
        add({ ...base, layout: layout });
      }
    }
  }

  // 4. Đoán giá
  if (base.minPrice === "" && base.maxPrice === "") {
    const tail = lastFreeWord;
    if (tail.length >= 2 && "duoi".startsWith(tail)) {
      for (const price of UNDER_PRESETS) {
        add({ ...base, maxPrice: String(price) });
      }
    } else if (tail.length >= 2 && ("tren".startsWith(tail) || "tu" === tail)) {
      for (const price of OVER_PRESETS) {
        add({ ...base, minPrice: String(price) });
      }
    } else if (/^\d{1,2}$/.test(tail) && Number(tail) > 0 && base.layout !== "") {
      // Đã có loại phòng mà gõ thêm 1 con số (vd "studio 8") → hiểu là ngân sách theo triệu
      const price = Number(tail) * 1000000;
      add({ ...base, maxPrice: String(price) });
      add({ ...base, minPrice: String(price) });
    } else if (finishedWord && parsed.found) {
      // Vừa gõ xong 1 chữ (có dấu cách cuối) → gợi ý thêm mức giá hay dùng
      add({ ...base, maxPrice: String(UNDER_PRESETS[1]) });
      add({ ...base, maxPrice: String(UNDER_PRESETS[2]) });
    }
  }

  return results.slice(0, MAX_SUGGESTIONS);
}
