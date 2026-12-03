// Ô "tìm nhanh" ở trang chủ: đọc câu khách gõ ("studio q3 dưới 8tr", "2pn bình thạnh 10-12 triệu")
// và đổi thành bộ lọc có sẵn { area, layout, minPrice, maxPrice }. Viết bằng quy tắc, không cần AI:
// chạy ngay trên trình duyệt, miễn phí. Không hiểu được gì thì mới nhờ AI ở server (xem HeroSearch.jsx).
// Có đuôi .js ở import để test chạy bằng Node (npm test) cũng import được.
import { AREAS } from "./constants.js";

// Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng: "Quận Bình Thạnh" → "quan binh thanh"
export function normalizeText(text) {
  return String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

// Các cách gõ của 1 khu vực. "Quận 3" → "quan 3", "q3", "q 3", "q.3", "district 3"
export function areaAliases(area) {
  const aliases = [normalizeText(area)];
  const match = area.match(/^Quận (\d+)$/);
  if (match) {
    const number = match[1];
    aliases.push("q" + number);
    aliases.push("q " + number);
    aliases.push("q." + number);
    aliases.push("quan" + number);
    aliases.push("district " + number);
  } else {
    // "Bình Thạnh" → thêm "quan binh thanh" (khách hay gõ cả chữ "quận")
    aliases.push("quan " + normalizeText(area));
  }
  return aliases;
}

// Ghép chuỗi thành regex an toàn (dấu "." trong "q.3" không bị hiểu là "ký tự bất kỳ")
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Tìm cụm từ đứng riêng (không dính chữ / số khác): "q1" không khớp trong "q10"
function wordRegex(phrase) {
  return new RegExp("(^|[^a-z0-9])" + escapeRegex(phrase) + "(?=$|[^a-z0-9])", "g");
}

// Đổi số + đơn vị thành VND. "8" / "8tr" / "8 trieu" / "8.5tr" / "8500k" / "8500000"
// Số nhỏ không có đơn vị (vd "dưới 8") hiểu là triệu, vì giá thuê luôn tính bằng triệu.
function toVnd(numberText, unit) {
  const value = Number(numberText.replace(",", "."));
  if (Number.isNaN(value) || value <= 0) {
    return null;
  }

  let vnd;
  if (unit === "k" || unit === "nghin" || unit === "ngan") {
    vnd = value * 1000;
  } else if (unit === "tr" || unit === "trieu" || unit === "m" || unit === "cu") {
    vnd = value * 1000000;
  } else if (value < 1000) {
    vnd = value * 1000000;
  } else {
    vnd = value;
  }
  return Math.round(vnd);
}

const NUMBER = "(\\d+(?:[.,]\\d+)?)";
const UNIT = "\\s*(trieu|tr|m|cu|k|nghin|ngan)?";

// Đọc giá trong câu (đã bỏ dấu, đã xoá phần khu vực / loại phòng). Trả { minPrice, maxPrice } (số hoặc null)
export function parsePrice(text) {
  // "8tr5" → "8.5tr"
  const cleaned = text.replace(/(\d+)\s*(tr|trieu|cu)\s*(\d)(?!\d)/g, "$1.$3$2");
  const result = { minPrice: null, maxPrice: null };

  // Khoảng giá: "7-9tr", "7 den 9 trieu", "tu 7tr toi 9tr", "7 ~ 9"
  const range = new RegExp(NUMBER + UNIT + "\\s*(?:-|~|den|toi|to)\\s*" + NUMBER + UNIT);
  const rangeMatch = cleaned.match(range);
  if (rangeMatch) {
    // "7-9tr": đơn vị chỉ ghi ở số sau thì số trước dùng chung đơn vị
    let firstUnit = rangeMatch[2];
    if (!firstUnit) {
      firstUnit = rangeMatch[4];
    }
    const low = toVnd(rangeMatch[1], firstUnit);
    const high = toVnd(rangeMatch[3], rangeMatch[4]);
    if (low !== null && high !== null) {
      result.minPrice = Math.min(low, high);
      result.maxPrice = Math.max(low, high);
      return result;
    }
  }

  // Giới hạn trên: "duoi 8tr", "toi da 8", "max 8", "< 8", "khong qua 8"
  const below = new RegExp("(?:duoi|toi da|khong qua|max|<|under|below)\\s*" + NUMBER + UNIT);
  const belowMatch = cleaned.match(below);
  if (belowMatch) {
    result.maxPrice = toVnd(belowMatch[1], belowMatch[2]);
  }

  // Giới hạn dưới: "tren 8tr", "tu 8", "toi thieu 8", "min 8", "> 8"
  const above = new RegExp("(?:tren|tu|toi thieu|min|>|over|above|from)\\s*" + NUMBER + UNIT);
  const aboveMatch = cleaned.match(above);
  if (aboveMatch) {
    result.minPrice = toVnd(aboveMatch[1], aboveMatch[2]);
  }

  // Chỉ ghi "8 triệu" / "8tr" (có đơn vị, không có chữ dưới / trên) → xem là ngân sách tối đa
  if (result.minPrice === null && result.maxPrice === null) {
    const budget = new RegExp(NUMBER + "\\s*(trieu|tr|cu|k)(?=$|[^a-z])");
    const budgetMatch = cleaned.match(budget);
    if (budgetMatch) {
      result.maxPrice = toVnd(budgetMatch[1], budgetMatch[2]);
    }
  }

  return result;
}

// Loại phòng. Trả mã trong LAYOUTS hoặc ""
function parseLayout(text) {
  if (/(^|[^a-z])studio(?=$|[^a-z])/.test(text)) {
    return { layout: "studio", pattern: /(^|[^a-z])studio(?=$|[^a-z])/g };
  }
  if (/(^|[^a-z])duplex(?=$|[^a-z])/.test(text)) {
    return { layout: "duplex", pattern: /(^|[^a-z])duplex(?=$|[^a-z])/g };
  }
  // "1pn", "2 pn", "1 phong ngu", "2br", "3 bedroom", "1 phong"
  const bedroom = /(^|[^a-z0-9])([123])\s*(?:pn|phong ngu|phong|br|bedrooms?|beds?)(?=$|[^a-z])/;
  const match = text.match(bedroom);
  if (match) {
    return { layout: match[2] + "br", pattern: new RegExp(bedroom.source, "g") };
  }
  return { layout: "", pattern: null };
}

// Kết quả: { found, filters: { area, layout, minPrice, maxPrice } } — giá trị là chuỗi như bộ lọc ở trang chủ
// ("" = không lọc). found = false nghĩa là không đọc được điều kiện nào.
export function parseSearchText(text) {
  let rest = normalizeText(text);

  // Khu vực: giữ đúng thứ tự trong AREAS, xoá cụm đã khớp để số trong "quan 3" không bị đọc thành giá
  const areas = [];
  for (const area of AREAS) {
    for (const alias of areaAliases(area)) {
      const pattern = wordRegex(alias);
      if (pattern.test(rest)) {
        if (!areas.includes(area)) {
          areas.push(area);
        }
        rest = rest.replace(wordRegex(alias), " ");
      }
    }
  }

  const layoutResult = parseLayout(rest);
  if (layoutResult.pattern) {
    rest = rest.replace(layoutResult.pattern, " ");
  }

  const price = parsePrice(rest);

  const filters = {
    area: areas.join(","),
    layout: layoutResult.layout,
    minPrice: "",
    maxPrice: "",
  };
  if (price.minPrice !== null) {
    filters.minPrice = String(price.minPrice);
  }
  if (price.maxPrice !== null) {
    filters.maxPrice = String(price.maxPrice);
  }

  let found = false;
  if (filters.area !== "" || filters.layout !== "" || filters.minPrice !== "" || filters.maxPrice !== "") {
    found = true;
  }

  return { found: found, filters: filters };
}
