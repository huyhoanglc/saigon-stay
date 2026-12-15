// Tìm tòa nhà được nhắc trong tin Zalo, hoặc đọc địa chỉ để tạo tòa mới. Không đụng tới DB.
import { toKey, abbreviateStreet } from "../import/roHang.js";
import { cleanStreetName } from "../utils/streetName.js";

// Các quận / huyện TP.HCM, để đọc được khu vực chưa có tòa nào trên web
const ALL_AREAS = [
  "Quận 1", "Quận 2", "Quận 3", "Quận 4", "Quận 5", "Quận 6", "Quận 7", "Quận 8", "Quận 9", "Quận 10",
  "Quận 11", "Quận 12", "Bình Thạnh", "Phú Nhuận", "Tân Bình", "Tân Phú", "Gò Vấp", "Bình Tân",
  "Thủ Đức", "Nhà Bè", "Bình Chánh", "Hóc Môn", "Củ Chi",
];

const MAX_SUGGESTIONS = 5;

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Đưa tên đường và nội dung tin về cùng 1 kiểu: bỏ dấu, y = i (Sỹ / Sĩ), số viết bằng chữ
function normalizeAddress(text) {
  return toKey(text)
    .replace(/y/g, "i")
    .replace(/cach mang thang (8|tam)(?![a-z0-9])/g, "cach mang thang tam")
    .replace(/(?<![a-z0-9])(?:ba|3) thang (?:hai|2)(?![a-z0-9])/g, "3 thang 2");
}

// Nội dung tin: "606/56 đường 3/2" → đường 3 tháng 2 (số nhà đứng trước nên không nhầm với số nhà "3/2")
function normalizeMessage(text) {
  return normalizeAddress(text).replace(/(\d[^\s]* (?:duong )?)3\/2(?![\d/])/g, "$13 thang 2");
}

function areaPattern(area) {
  const key = normalizeAddress(area);
  const number = key.match(/^quan (\d+)$/);
  if (number) {
    return "q(?:uan)?\\s*\\.?\\s*" + number[1];
  }
  return "(?:quan |q\\.? ?|huien )?" + escapeRegex(key);
}

// Mọi khu vực nhắc tới trong tin
function findAreas(key) {
  return ALL_AREAS.filter((area) => new RegExp("(?<![a-z0-9])" + areaPattern(area) + "(?![a-z0-9])").test(key));
}

// Khu vực đứng ngay sau địa chỉ: "284/6 Lê Văn Sỹ, P14, Q3" → "Quận 3"
function readAreaAfter(rest) {
  for (const area of ALL_AREAS) {
    const regex = new RegExp(
      "^[\\s,.(-]*(?:(?:phuong|p)\\s*\\.?\\s*\\d{1,2}[\\s,.-]+)?" + areaPattern(area) + "(?![a-z0-9])",
    );
    if (regex.test(rest)) {
      return area;
    }
  }
  return null;
}

const BETWEEN = "\\s*[,.-]?\\s*(?:duong |d\\. ?|d )?";

function streetNames(street) {
  const cleaned = cleanStreetName(street);
  const names = { full: escapeRegex(normalizeAddress(cleaned)), short: null };
  // Viết tắt 1 chữ cái thì dễ trùng lung tung, không dùng
  const short = normalizeAddress(abbreviateStreet(cleaned));
  if (short.length >= 2) {
    names.short = escapeRegex(short);
  }
  return names;
}

// buildings: mảng { address: { houseNumber, street, area } }
// Trả về { matches: [tòa khớp], suggestions: [tòa cùng đường, cùng số đầu] }
export function findBuildings(text, buildings) {
  const key = normalizeMessage(text);
  const areas = findAreas(key);

  // Mỗi tên đường chỉ dựng biểu thức 1 lần (hơn 1.000 tòa nhưng chỉ khoảng 300 đường)
  const patterns = {};
  function streetPattern(street) {
    if (!patterns[street]) {
      const names = streetNames(street);
      let pattern = names.full;
      if (names.short !== null) {
        pattern = "(?:" + names.full + "|" + names.short + ")";
      }
      patterns[street] = BETWEEN + pattern + "(?![a-z0-9])";
    }
    return patterns[street];
  }

  let matches = [];
  const suggestions = [];
  for (const building of buildings) {
    const address = building.address;
    if (!address.houseNumber || !address.street) {
      continue;
    }
    const house = normalizeAddress(address.houseNumber.replace(/\(.*\)/, ""));
    const housePattern = escapeRegex(house).replace(/\s*-\s*/g, "\\s*-\\s*");
    const street = streetPattern(address.street);
    if (new RegExp("(?<![a-z0-9/])" + housePattern + street).test(key)) {
      matches.push(building);
      continue;
    }
    const firstNumber = house.match(/^\d+/);
    if (firstNumber && new RegExp("(?<![a-z0-9/])" + firstNumber[0] + "(?:/[a-z0-9/]+)?" + street).test(key)) {
      suggestions.push(building);
    }
  }

  // Trùng số nhà + tên đường ở nhiều quận: lấy đúng quận ghi trong tin.
  // Tin ghi quận khác hẳn với tòa tìm được thì coi như chưa tìm ra, chỉ gợi ý.
  if (areas.length > 0) {
    const inArea = matches.filter((building) => areas.includes(building.address.area));
    if (inArea.length === 0) {
      suggestions.unshift(...matches);
    }
    matches = inArea;
  }
  return { matches: matches, suggestions: suggestions.slice(0, MAX_SUGGESTIONS) };
}

const HOUSE = "(?<![a-z0-9/])([a-z]{0,2}\\d+[a-z0-9]*(?:/[a-z0-9]+)*(?:\\s*-\\s*\\d+[a-z]?)*)";

// Chữ hay gặp trong tin mà không phải tên đường, để "3 tháng đầu" không bị đọc thành địa chỉ
const NOT_STREET = /(?<![a-z])(phong|trieu|thang may|gia|coc|hop dong|dien|nuoc|nam|ngu|nguoi|lau|tang)(?![a-z])/;

function readArea(rest, areas) {
  const after = readAreaAfter(rest);
  if (after !== null) {
    return after;
  }
  if (areas.length === 1) {
    return areas[0];
  }
  return null;
}

// Đọc địa chỉ của tòa CHƯA có trên web. streets: các tên đường đang có (để viết đúng dấu, đúng kiểu).
// Trả về { houseNumber, street, area } hoặc { problem: "house" | "area" }
export function readNewAddress(text, streets) {
  const key = normalizeMessage(text);
  const areas = findAreas(key);

  // Đường đã có trên web: ưu tiên tên đầy đủ, tên dài trước ("Nguyễn Trãi" / "Nguyễn Trãi Nối Dài")
  let best = null;
  const shortMatches = [];
  for (const street of streets) {
    const names = streetNames(street);
    const full = key.match(new RegExp(HOUSE + BETWEEN + names.full + "(?![a-z0-9])"));
    if (full && (best === null || names.full.length > best.length)) {
      best = { street: street, length: names.full.length, match: full };
    }
    if (names.short !== null) {
      const short = key.match(new RegExp(HOUSE + BETWEEN + names.short + "(?![a-z0-9])"));
      if (short) {
        shortMatches.push({ street: street, match: short });
      }
    }
  }
  // Viết tắt chỉ dùng khi ra đúng 1 đường ("NGT" là Ngô Gia Tự hay Nguyễn Gia Trí thì không đoán)
  if (best === null && shortMatches.length === 1) {
    best = shortMatches[0];
  }
  if (best !== null) {
    const area = readArea(key.slice(best.match.index + best.match[0].length), areas);
    if (area === null) {
      return { problem: "area" };
    }
    return { houseNumber: best.match[1].replace(/\s/g, "").toUpperCase(), street: cleanStreetName(best.street), area: area };
  }

  // Đường chưa có trên web: chỉ nhận khi cả dòng có dạng "số nhà + tên đường + quận", để không đoán bừa
  for (const rawLine of text.normalize("NFC").split(/\r?\n/)) {
    const match = rawLine
      .trim()
      .match(/^(?:(?:địa chỉ|đ\/c|đc|số nhà|số|nhà|hẻm)\s*:?\s*)?(\d+[\da-z]*(?:\/[\da-z]+)*)\s*,?\s+(?:đường\s+)?(\p{L}[\p{L}\s]*?)(?=\s*[,.(-]|\s+q\.?\s*\d|\s+quận|\s+p\.?\s*\d|\s+phường|$)(.*)$/iu);
    if (!match) {
      continue;
    }
    let street = match[2].trim();
    let rest = match[3];
    // "12 Hoa Lan Phú Nhuận": tên quận viết liền sau tên đường
    for (const area of ALL_AREAS) {
      if (toKey(street).endsWith(" " + toKey(area))) {
        street = street.split(/\s+/).slice(0, -area.split(" ").length).join(" ");
        rest = area;
      }
    }
    const words = street.split(/\s+/).length;
    // 1 chữ thường là viết tắt ("NGT"), không đoán
    if (words < 2 || words > 6 || NOT_STREET.test(toKey(street))) {
      continue;
    }
    const area = readAreaAfter(normalizeAddress(rest));
    if (area === null) {
      continue;
    }
    return { houseNumber: match[1].toUpperCase(), street: titleCase(street), area: area };
  }
  return { problem: "house" };
}

// "hoa lan" → "Hoa Lan"
function titleCase(text) {
  return text
    .split(/\s+/)
    .map((word) => word[0].toLocaleUpperCase("vi") + word.slice(1))
    .join(" ");
}
