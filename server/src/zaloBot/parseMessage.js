// Đọc tin "cập nhật hàng" chuyển tiếp cho bot Zalo thành dữ liệu phòng, bằng quy tắc (không dùng AI).
// File này KHÔNG đụng tới DB nên test được dễ dàng. Đọc sai cũng chưa ghi gì: bot luôn nhắn lại
// những gì nó hiểu và chờ "ok" (xem handleMessage.js).
import { toKey } from "../import/roHang.js";

const MIN_PRICE = 1000000;
const MAX_PRICE = 500000000;

// ===== Tách tin =====

// 1 dòng chỉ có "===" (từ 3 dấu = trở lên) hoặc "xong" nghĩa là đã hết 1 căn
export function isSeparator(line) {
  return /^={3,}$/.test(line.trim()) || toKey(line) === "xong";
}

// Tin có thể chứa nhiều căn cách nhau bằng dấu ngăn.
// Trả về { done: [chữ của từng căn đã có dấu ngăn], rest: phần còn lại chưa có dấu ngăn }
export function splitListings(text) {
  const done = [];
  let current = [];
  for (const line of text.split(/\r?\n/)) {
    if (isSeparator(line)) {
      done.push(current.join("\n").trim());
      current = [];
    } else {
      current.push(line);
    }
  }
  return { done: done, rest: current.join("\n").trim() };
}

// ===== Tiền =====

// "6" + "3" → 6,3 triệu; "6" + "35" → 6,35 triệu
function fromMillions(whole, fraction) {
  return Math.round(Number(whole + "." + (fraction || "0")) * 1000000);
}

const PRICE_PATTERNS = [
  // 9,6 triệu | 9.6tr
  {
    regex: /(?<![\d.,])(\d{1,3})[.,](\d{1,3})\s*(?:trieu|tr|cu)(?![a-z])/g,
    read: (match) => fromMillions(match[1], match[2]),
  },
  // 6tr3 | 6 triệu 3 | 6tr | 6tr rưỡi. "6tr 3 phòng" thì số 3 không phải phần lẻ
  {
    regex: /(?<![\d.,])(\d{1,3})\s*(?:trieu|tr|cu)(?:(\d{1,3})(?!\d)|\s+(\d)(?!\s*[a-z/%\d])|\s*(ruoi))?(?![a-z])/g,
    read: (match) => fromMillions(match[1], match[4] ? "5" : match[2] || match[3]),
  },
  // 8.500.000 | 8,500,000
  {
    regex: /(?<![\d.,])\d{1,3}(?:[.,]\d{3}){2}(?![.,]?\d)/g,
    read: (match) => Number(match[0].replace(/[.,]/g, "")),
  },
  // 8500000 (số điện thoại 10 số không lọt vào đây)
  { regex: /(?<![\d.,])\d{7,8}(?![.,]?\d)/g, read: (match) => Number(match[0]) },
];

// Tìm mọi mức giá trong 1 dòng đã bỏ dấu. Trả về [{ value, start, end }]
export function findPrices(line) {
  const prices = [];
  for (const pattern of PRICE_PATTERNS) {
    for (const match of line.matchAll(pattern.regex)) {
      const start = match.index;
      const end = start + match[0].length;
      const value = pattern.read(match);
      if (value < MIN_PRICE || value > MAX_PRICE) {
        continue;
      }
      if (prices.some((price) => start < price.end && end > price.start)) {
        continue;
      }
      // "cọc 5tr", "phí 1tr" không phải giá thuê
      if (/(?<![a-z])(coc|giu cho|hoa hong|hh|phi|dich vu|dv|nuoc|xe)\s*:?\s*$/.test(line.slice(0, start))) {
        continue;
      }
      prices.push({ value: value, start: start, end: end });
    }
  }
  prices.sort((a, b) => a.start - b.start);
  return prices;
}

// Tiền phí: "4000" | "4.000" | "4k" | "3k8" | "3,8k" | "150k" → số đồng
function readFeeAmount(text) {
  let match = text.match(/^(\d+)k(\d)$/);
  if (match) {
    return Number(match[1]) * 1000 + Number(match[2]) * 100;
  }
  match = text.match(/^(\d+)(?:[.,](\d))?k$/);
  if (match) {
    return Math.round(Number(match[1] + "." + (match[2] || "0")) * 1000);
  }
  return Number(text.replace(/[.,]/g, ""));
}

// Số tiền đứng sau tên phí, kèm đơn vị nếu có: "nước 150k/ng"
const FEE_AMOUNT =
  "\\s*:?\\s*(\\d+k\\d|\\d+(?:[.,]\\d)?k|\\d{1,3}(?:[.,]\\d{3})+|\\d{4,7})(?!\\d)" +
  "\\s*(?:d|vnd)?\\s*(?:/?\\s*(nguoi|ng|phong|p)(?![a-z]))?";

function findFee(line, names) {
  const match = line.match(new RegExp("(?<![a-z])(?:" + names + ")" + FEE_AMOUNT));
  if (!match) {
    return null;
  }
  let unit = "";
  if (match[2] === "ng" || match[2] === "nguoi") {
    unit = "person";
  } else if (match[2]) {
    unit = "room";
  }
  return { amount: readFeeAmount(match[1]), unit: unit };
}

function readFees(line) {
  const fees = {};

  if (/(?<![a-z])dien\s*:?\s*(theo\s*)?(gia\s*)?(nha nuoc|nn)(?![a-z])/.test(line)) {
    fees.electricity = { pricing: "state" };
  }
  const electricity = findFee(line, "dien");
  if (electricity) {
    fees.electricity = { pricing: "fixed", amount: electricity.amount, unit: "kwh" };
  }

  const water = findFee(line, "nuoc");
  if (water) {
    let unit = water.unit;
    if (unit === "") {
      // Không ghi đơn vị: 1 khối nước không tới 50 nghìn, đắt hơn thì là giá theo người
      unit = "m3";
      if (water.amount >= 50000) {
        unit = "person";
      }
    }
    fees.water = { pricing: "fixed", amount: water.amount, unit: unit };
  }

  const management = findFee(line, "dich vu|dv|quan ly|pql");
  if (management) {
    fees.management = { pricing: "fixed", amount: management.amount, unit: management.unit || "room" };
  }
  const wifi = findFee(line, "wifi|internet");
  if (wifi) {
    fees.wifi = { pricing: "fixed", amount: wifi.amount, unit: wifi.unit || "room" };
  }
  const parking = findFee(line, "xe|xe may");
  if (parking) {
    fees.parking = { pricing: "fixed", amount: parking.amount, unit: "vehicle" };
  }
  return fees;
}

// ===== Phòng =====

const ROOM_CODE = "(?:\\d{3,4}[a-d]?|[a-oq-z]\\d{2,3})";
const ROOM_CODES_REGEX = new RegExp(
  "(?<![a-z0-9/])(?:ma phong|phong|can|p)\\s*[.:]?\\s*(" +
    ROOM_CODE +
    "(?:\\s*(?:,|&|\\+|-|va)\\s*(?:phong\\s*|p\\.?\\s*)?" +
    ROOM_CODE +
    ")*)(?![a-z0-9/])",
  "g",
);

// "phòng 201, 301" | "P201" | "p.G01" → mã phòng. "P14" / "P.5" là phường nên không lấy.
function readRoomCodes(line) {
  const codes = [];
  for (const match of line.matchAll(ROOM_CODES_REGEX)) {
    for (const part of match[1].matchAll(new RegExp(ROOM_CODE, "g"))) {
      const code = part[0].toUpperCase();
      if (!codes.includes(code)) {
        codes.push(code);
      }
    }
  }
  return codes;
}

export function readLayouts(line) {
  const layouts = [];
  if (/(?<![a-z])(studio|stu)(?![a-z])/.test(line)) {
    layouts.push("studio");
  }
  if (/(?<![a-z])duplex(?![a-z])/.test(line)) {
    layouts.push("duplex");
  }
  for (const match of line.matchAll(/(?<!\d)([1-3])\s*(?:pn|phong ngu|ngu|br)(?![a-z])/g)) {
    const layout = match[1] + "br";
    if (!layouts.includes(layout)) {
      layouts.push(layout);
    }
  }
  return layouts;
}

// "trống 15/1" → ngày 15/1 gần nhất sắp tới, "YYYY-MM-DD". now: để test không phụ thuộc ngày thật
function readAvailableFrom(line, now) {
  const match = line.match(/(?<![a-z])(?:trong|vao o|o duoc|nhan phong)\D{0,12}(\d{1,2})\/(\d{1,2})(?!\d|\/)/);
  if (!match) {
    return null;
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
  const thisYear = Number(today.slice(0, 4));
  for (const year of [thisYear, thisYear + 1]) {
    const text = year + "-" + match[2].padStart(2, "0") + "-" + match[1].padStart(2, "0");
    const date = new Date(text + "T00:00:00Z");
    // Ngày không có thật (31/2): JS báo lỗi hoặc tự nhảy sang tháng sau, so lại để loại
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
      return null;
    }
    if (text >= today) {
      return text;
    }
  }
  return null;
}

// Vị trí bắt đầu của phần ưu đãi trong dòng, không có thì -1.
// Xét trên chữ còn dấu vì "tặng" và "tầng" bỏ dấu là giống nhau.
function findPromo(line) {
  return line.search(/hỗ trợ|hổ trợ|ưu đãi|khuyến mãi|khuyến mại|tặng/i);
}

// Ưu đãi sẽ nằm trong mô tả khách xem được: bỏ dòng có số điện thoại hoặc hoa hồng
function isSafeForPublic(line) {
  const key = toKey(line);
  return !/\d[\d .]{7,}\d/.test(key) && !/(?<![a-z])(hh|hoa hong|sale|ctv|mg|moi gioi)(?![a-z])/.test(key);
}

// Đọc 1 căn. Không đọc được gì thì trường đó là null / rỗng.
export function parseListing(text, now) {
  const result = {
    prices: [],
    priceChange: null, // { from, to } khi tin ghi "7tr xuống 6tr3"
    roomCodes: [],
    layouts: [],
    status: "available",
    availableFrom: null,
    leaseMonths: null,
    depositMonths: null,
    commission: null, // { sixMonths, twelveMonths }
    size: null,
    window: null,
    privateWasher: null,
    hasElevator: null,
    fees: {},
    promo: [],
  };
  let singleCommission = null;

  for (const rawLine of text.normalize("NFC").split(/\r?\n/)) {
    let mainPart = rawLine;
    const promoAt = findPromo(rawLine);
    if (promoAt !== -1) {
      mainPart = rawLine.slice(0, promoAt);
      const promo = rawLine.slice(promoAt).trim();
      if (isSafeForPublic(promo)) {
        result.promo.push(promo);
      }
    }
    const line = toKey(mainPart);
    if (line === "") {
      continue;
    }

    const prices = findPrices(line);
    if (prices.length === 2) {
      const between = line.slice(prices[0].end, prices[1].start);
      if (/(?<![a-z])(xuong|con|len|thanh|sang)(?![a-z])|->|=>|→|➡/.test(between)) {
        result.priceChange = { from: prices[0].value, to: prices[1].value };
      }
    }
    for (const price of prices) {
      if (!result.prices.includes(price.value)) {
        result.prices.push(price.value);
      }
    }
    for (const code of readRoomCodes(line)) {
      if (!result.roomCodes.includes(code)) {
        result.roomCodes.push(code);
      }
    }
    for (const layout of readLayouts(line)) {
      if (!result.layouts.includes(layout)) {
        result.layouts.push(layout);
      }
    }

    // "hết" nhưng không phải "hết hạn / hết hợp đồng / hết tháng"
    if (
      /(?<![a-z])(da coc|da thue|da chot|het(?! (han|hop dong|hd|thang|nam)(?![a-z])))(?![a-z])/.test(line)
    ) {
      result.status = "rented";
    }
    const availableFrom = readAvailableFrom(line, now);
    if (availableFrom !== null) {
      result.availableFrom = availableFrom;
    }

    const lease = line.match(/(?<![a-z])(?:hd|hop dong)\D{0,12}(\d{1,2})\s*(nam|thang|th|t)(?![a-z])/);
    if (lease) {
      result.leaseMonths = Number(lease[1]);
      if (lease[2] === "nam") {
        result.leaseMonths = result.leaseMonths * 12;
      }
    }
    const deposit = line.match(/(?<![a-z])coc\s*:?\s*(\d(?:[.,]\d)?)\s*(?:thang|th|t)(?![a-z])/);
    if (deposit) {
      result.depositMonths = Number(deposit[1].replace(",", "."));
    }
    const commission = line.match(
      /(?<![a-z])(?:hh|hoa hong)\s*:?\s*(\d{1,3})(?!\d)\s*%?(?:\s*[-/]\s*(\d{1,3})(?!\d))?(?!\s*(?:k|tr|trieu)(?![a-z]))/,
    );
    if (commission) {
      if (commission[2]) {
        result.commission = { sixMonths: Number(commission[1]), twelveMonths: Number(commission[2]) };
      } else {
        singleCommission = Number(commission[1]);
      }
    }

    const size = line.match(/(?<![\d.,/])(\d{2,3})\s*m(?:2|²)/);
    if (size) {
      result.size = Number(size[1]);
    }
    if (/khong (co )?cua so/.test(line)) {
      result.window = "none";
    } else if (/(?<!khong )(?<!khong co )(?<![a-z])(ban cong|bancong)(?![a-z])/.test(line)) {
      result.window = "balcony";
    } else if (/(?<![a-z])cua so(?![a-z])/.test(line) && result.window !== "balcony") {
      result.window = "outside";
    }
    if (/may giat rieng/.test(line)) {
      result.privateWasher = true;
    }
    if (/khong (co )?thang may|(?<![a-z])thang bo(?![a-z])/.test(line)) {
      result.hasElevator = false;
    } else if (/(?<![a-z])thang may(?![a-z])/.test(line)) {
      result.hasElevator = true;
    }
    Object.assign(result.fees, readFees(line));
  }

  // "HĐ 1 năm ... hh 80%": 80% là cho hợp đồng 12 tháng. Không ghi thời hạn thì không biết gán vào đâu, bỏ qua
  if (singleCommission !== null && result.commission === null) {
    if (result.leaseMonths === 6) {
      result.commission = { sixMonths: singleCommission };
    } else if (result.leaseMonths === 12) {
      result.commission = { twelveMonths: singleCommission };
    }
  }
  if (result.status === "available" && result.availableFrom !== null) {
    result.status = "upcoming";
  }
  return result;
}
