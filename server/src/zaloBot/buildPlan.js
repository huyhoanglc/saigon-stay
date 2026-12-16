// Từ dữ liệu đọc được trong tin + dữ liệu đang có trong DB → kế hoạch sửa (chưa ghi gì).
// Không đụng tới DB nên test được dễ dàng.
import { MAX_IMAGES } from "../utils/validate.js";
import { formatMoney } from "./describePlan.js";

const MAX_DESCRIPTION = 5000;

// Mã tạm cho phòng mới khi tin không ghi mã phòng: 6300000 → "6tr3"
export function priceToCode(price) {
  const millions = Math.floor(price / 1000000);
  const rest = price % 1000000;
  if (rest === 0) {
    return millions + "tr";
  }
  return millions + "tr" + String(rest).padStart(6, "0").replace(/0+$/, "");
}

// So 2 giá trị, object thì so từng khoá (không phụ thuộc thứ tự khoá). Thiếu và null coi như nhau.
export function isSameValue(a, b) {
  const left = a ?? null;
  const right = b ?? null;
  if (left === null || right === null || typeof left !== "object" || typeof right !== "object") {
    return left === right;
  }
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    if ((left[key] ?? null) !== (right[key] ?? null)) {
      return false;
    }
  }
  return true;
}

// Đọc giá trị hiện tại của 1 trường, ở dạng so sánh được với kế hoạch. field có thể là "fees.water"
export function readField(doc, field) {
  let value = doc;
  for (const key of field.split(".")) {
    value = value?.[key];
  }
  if (field === "hasElevator") {
    return Boolean(value);
  }
  if (value === undefined || value === null) {
    return null;
  }
  if (field === "availableFrom") {
    return new Date(value).toISOString().slice(0, 10);
  }
  if (field === "commission") {
    const commission = {};
    for (const key of ["sixMonths", "twelveMonths"]) {
      if (value[key] !== undefined && value[key] !== null) {
        commission[key] = value[key];
      }
    }
    return commission;
  }
  if (field.startsWith("fees.")) {
    if (value.pricing === "state") {
      return { pricing: "state" };
    }
    return { pricing: value.pricing, amount: value.amount, unit: value.unit };
  }
  return value;
}

// Chỉ giữ những trường khác với giá trị đang có. Không có gì khác thì trả null
function diff(doc, wanted) {
  const before = {};
  const after = {};
  for (const field of Object.keys(wanted)) {
    const current = readField(doc, field);
    if (!isSameValue(current, wanted[field])) {
      before[field] = current;
      after[field] = wanted[field];
    }
  }
  if (Object.keys(after).length === 0) {
    return null;
  }
  return { before: before, after: after };
}

// Chi tiết của riêng 1 phòng (không gồm giá + trạng thái)
function roomDetails(parsed, layout) {
  const details = {};
  if (layout !== null) {
    details.layout = layout;
  }
  if (parsed.window !== null) {
    details.window = parsed.window;
  }
  if (parsed.privateWasher !== null) {
    details.privateWasher = parsed.privateWasher;
  }
  if (parsed.size !== null) {
    details.size = parsed.size;
  }
  if (parsed.depositMonths !== null) {
    details.depositMonths = parsed.depositMonths;
  }
  if (parsed.leaseMonths !== null) {
    details.minLeaseMonths = parsed.leaseMonths;
  }
  return details;
}

// Giá trong tin: { price, oldPrice } hoặc { error }
function readPlanPrice(parsed) {
  const SPLIT_HINT = " Mày tách mỗi mức giá thành 1 căn (ghi lại địa chỉ), cách nhau bằng ===";
  if (parsed.priceChange) {
    if (parsed.prices.length > 2) {
      return { error: "Tin có nhiều mức giá." + SPLIT_HINT };
    }
    return { price: parsed.priceChange.to, oldPrice: parsed.priceChange.from };
  }
  if (parsed.prices.length > 1) {
    return { error: "Thấy nhiều mức giá (" + parsed.prices.map(formatMoney).join(", ") + ")." + SPLIT_HINT };
  }
  if (parsed.prices.length === 1) {
    return { price: parsed.prices[0], oldPrice: null };
  }
  return { price: null, oldPrice: null };
}

// Những thay đổi muốn có ở 1 phòng đã có. knowsRoom: biết chắc tin nói về đúng phòng này
function wantedForRoom(parsed, room, price, layout, knowsRoom, notes, photos) {
  const wanted = {};
  // Ảnh mới xếp sau ảnh cũ, quá số ảnh tối đa thì bỏ bớt ảnh mới
  const oldImages = room.images || [];
  const images = [...oldImages, ...photos.slice(0, Math.max(0, MAX_IMAGES - oldImages.length))];
  if (images.length > oldImages.length) {
    wanted.images = images;
  }
  if (images.length < oldImages.length + photos.length) {
    notes.push("Phòng " + room.code + " chỉ chứa tối đa " + MAX_IMAGES + " ảnh nên bỏ bớt ảnh mới");
  }
  if (price !== null) {
    wanted.price = price;
  }
  // Nhiều phòng chung giá thì chỉ sửa giá + trạng thái, vì "ban công" trong tin có thể chỉ đúng với 1 phòng
  if (knowsRoom) {
    Object.assign(wanted, roomDetails(parsed, layout));
    if (parsed.commission) {
      wanted.commission = { ...readField(room, "commission"), ...parsed.commission };
    }
  } else if (layout !== null && !room.layout) {
    wanted.layout = layout;
  }

  if (parsed.status === "rented") {
    wanted.status = "rented";
    return wanted;
  }
  // Không có loại phòng thì không được hiện lên web. Phòng đang ẩn còn phải có ảnh mới tự hiện
  let missing = "";
  if (!wanted.layout && !room.layout) {
    missing = "loại phòng";
  } else if (room.status === "hidden" && images.length === 0) {
    missing = "ảnh";
  }
  if (missing !== "") {
    notes.push("Phòng " + room.code + " chưa hiện lên web vì thiếu " + missing);
    return wanted;
  }
  wanted.status = parsed.status;
  if (parsed.status === "upcoming") {
    wanted.availableFrom = parsed.availableFrom;
  }
  return wanted;
}

// building: tòa đã tìm ra ({} nếu là tòa mới), rooms: mọi phòng của tòa (kèm commission, images).
// layoutAnswer: loại phòng người dùng trả lời thêm, "" nếu chưa.
// photos: link ảnh Zalo gửi kèm, gắn cho mọi phòng trong tin. Lúc ghi mới đổi thành link Cloudinary.
// Trả về { error } (chưa làm được, nói lý do) hoặc
// { creates: [dữ liệu phòng], updates: [{ roomId, code, before, after }], building: { before, after } | null, notes, needLayout }
export function buildPlan(parsed, building, rooms, layoutAnswer, photos) {
  const notes = [];

  let layout = null;
  if (layoutAnswer !== "") {
    layout = layoutAnswer;
  } else if (parsed.layouts.length === 1) {
    layout = parsed.layouts[0];
  }

  const { price, oldPrice, error } = readPlanPrice(parsed);
  if (error) {
    return { error: error };
  }
  if (price === null && parsed.roomCodes.length === 0) {
    return { error: "Không thấy giá hay mã phòng trong tin." };
  }

  // ===== Phòng đã có: tìm theo mã phòng, tin không ghi mã thì theo giá =====
  let matched = [];
  const missingCodes = [];
  if (parsed.roomCodes.length > 0) {
    for (const code of parsed.roomCodes) {
      const room = rooms.find((item) => item.code.toUpperCase() === code);
      if (room) {
        matched.push(room);
      } else {
        missingCodes.push(code);
      }
    }
  } else {
    matched = rooms.filter((room) => room.price === (oldPrice ?? price));
    // Biết loại phòng thì chỉ lấy phòng cùng loại (hoặc chưa ghi loại)
    if (layout !== null) {
      matched = matched.filter((room) => !room.layout || room.layout === layout);
    }
  }

  if (parsed.status === "rented" && missingCodes.length > 0) {
    return { error: "Tin báo hết nhưng trên web không có phòng " + missingCodes.join(", ") + "." };
  }
  if (parsed.status === "rented" && matched.length === 0) {
    return { error: "Tin báo hết nhưng tòa này không có phòng giá " + formatMoney(oldPrice ?? price) + " trên web." };
  }
  if (oldPrice !== null && matched.length === 0 && missingCodes.length === 0) {
    return { error: "Tòa này không có phòng giá " + formatMoney(oldPrice) + " để đổi giá." };
  }

  const updates = [];
  const knowsRoom = parsed.roomCodes.length > 0 || matched.length === 1;
  for (const room of matched) {
    const change = diff(room, wantedForRoom(parsed, room, price, layout, knowsRoom, notes, photos));
    if (change !== null) {
      updates.push({ roomId: String(room._id), code: room.code, before: change.before, after: change.after });
    }
  }

  // ===== Phòng mới =====
  let newCodes = missingCodes;
  if (parsed.roomCodes.length === 0 && matched.length === 0) {
    const base = priceToCode(price);
    let code = base;
    let number = 2;
    while (rooms.some((room) => room.code.toLowerCase() === code.toLowerCase())) {
      code = base + "-" + number;
      number = number + 1;
    }
    newCodes = [code];
  }
  if (newCodes.length > 0 && price === null) {
    return { error: "Phòng " + newCodes.join(", ") + " chưa có trên web mà tin không ghi giá nên chưa tạo được." };
  }
  const creates = [];
  for (const code of newCodes) {
    const data = { code: code, price: price, status: "hidden", ...roomDetails(parsed, layout) };
    if (parsed.commission) {
      data.commission = parsed.commission;
    }
    if (parsed.availableFrom) {
      data.availableFrom = parsed.availableFrom;
    }
    if (photos.length > 0) {
      data.images = photos.slice(0, MAX_IMAGES);
    }
    if (parsed.promo.length > 0) {
      data.description = ("Ưu đãi: " + parsed.promo.join(". ")).slice(0, MAX_DESCRIPTION);
    }
    creates.push(data);
  }
  if (parsed.promo.length > 0 && creates.length === 0) {
    notes.push("Chưa ghi ưu đãi \"" + parsed.promo.join(". ") + "\" vào phòng cũ, mày tự thêm vào mô tả nếu cần");
  }

  // ===== Tòa nhà: thang máy + phí =====
  const wantedBuilding = {};
  if (parsed.hasElevator !== null) {
    wantedBuilding.hasElevator = parsed.hasElevator;
  }
  for (const name of Object.keys(parsed.fees)) {
    wantedBuilding["fees." + name] = parsed.fees[name];
  }

  // Còn phòng thiếu loại phòng thì hỏi lại (không bắt buộc trả lời)
  let needLayout = false;
  if (layout === null && parsed.status !== "rented") {
    needLayout = creates.length > 0 || matched.some((room) => !room.layout);
  }

  return {
    creates: creates,
    updates: updates,
    building: diff(building, wantedBuilding),
    notes: notes,
    needLayout: needLayout,
  };
}

export function isEmptyPlan(plan) {
  return plan.creates.length === 0 && plan.updates.length === 0 && plan.building === null;
}
