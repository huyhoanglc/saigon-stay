// Đổi kế hoạch (buildPlan.js) thành tin nhắn dễ đọc để người dùng kiểm tra trước khi "ok".

import { getAdminSiteUrl, getPublicSiteUrl } from "../utils/origins.js";

const LAYOUT_NAMES = { studio: "Studio", duplex: "Duplex", "1br": "1PN", "2br": "2PN", "3br": "3PN" };
const STATUS_NAMES = { available: "còn trống", upcoming: "sắp trống", rented: "đã thuê", hidden: "ẩn" };
const WINDOW_NAMES = { balcony: "ban công", outside: "cửa sổ ngoài", hallway: "cửa sổ hành lang", none: "không cửa sổ" };
const UNIT_NAMES = { kwh: "kWh", m3: "m3", person: "người", room: "phòng", vehicle: "xe", month: "tháng" };
// Tên từng dòng trong form, theo đúng thứ tự hiện ra
const ROOM_FIELDS = {
  status: "🔔 Trạng thái",
  layout: "🛏️ Loại phòng",
  price: "💰 Giá phòng",
  commission: "🤝 Hoa hồng",
  minLeaseMonths: "📝 HĐ tối thiểu",
  images: "📷 Số ảnh",
  depositMonths: "🔐 Cọc",
  window: "🪟 Cửa sổ",
  privateWasher: "🧺 Máy giặt riêng",
  size: "📐 Diện tích",
  availableFrom: "📅 Ngày trống",
};
// Phòng mới luôn hiện các dòng này, tin không ghi thì để "chưa có" cho dễ thấy mà bổ sung
const REQUIRED_FIELDS = ["layout", "price", "commission", "minLeaseMonths", "images"];
const FEE_NAMES = {
  "fees.electricity": "điện",
  "fees.water": "nước",
  "fees.management": "dịch vụ",
  "fees.wifi": "wifi",
  "fees.parking": "giữ xe",
};
const FORM_MARK = "📋";
const QUESTION_MARK = "❗";
// Tin mở đầu bằng 1 trong các icon này thì dòng đầu là tiêu đề
const TITLE_MARKS = [FORM_MARK, QUESTION_MARK, "✅", "❌", "↩️", "📖"];
const MAX_LISTED_ROOMS = 12;

export function formatMoney(value) {
  return Number(value).toLocaleString("vi-VN") + "đ";
}

function describeValue(field, value) {
  if (value === null || value === undefined) {
    return "chưa có";
  }
  if (field === "images") {
    return String(value.length);
  }
  if (field.startsWith("fees.")) {
    if (value.pricing === "state") {
      return "giá nhà nước";
    }
    return formatMoney(value.amount) + "/" + UNIT_NAMES[value.unit];
  }
  if (field === "commission") {
    const parts = [];
    if (value.sixMonths !== undefined) {
      parts.push(value.sixMonths + "% (HĐ 6 tháng)");
    }
    if (value.twelveMonths !== undefined) {
      parts.push(value.twelveMonths + "% (HĐ 12 tháng)");
    }
    return parts.join(", ") || "chưa có";
  }
  if (typeof value === "boolean") {
    return value ? "có" : "không";
  }
  switch (field) {
    case "price":
      return formatMoney(value);
    case "status":
      return STATUS_NAMES[value];
    case "layout":
      return LAYOUT_NAMES[value];
    case "window":
      return WINDOW_NAMES[value];
    case "size":
      return value + "m2";
    case "depositMonths":
    case "minLeaseMonths":
      return value + " tháng";
    case "availableFrom":
      return value.split("-").reverse().join("/");
    default:
      return String(value);
  }
}

function describeBeforeAfter(field, change) {
  return describeValue(field, change.before[field]) + " → " + describeValue(field, change.after[field]);
}

// Tòa mới thì chỉ có giá trị mới, tòa đã có thì hiện "cũ → mới"
function describeFees(building, isNewBuilding) {
  const parts = [];
  for (const field of Object.keys(FEE_NAMES)) {
    if (building && building.after[field] !== undefined) {
      const value = isNewBuilding ? describeValue(field, building.after[field]) : describeBeforeAfter(field, building);
      parts.push(FEE_NAMES[field] + " " + value);
    }
  }
  return parts.join(", ");
}

// Các phòng tạo trong 1 tin chỉ khác nhau mã phòng nên gộp 1 form
function describeNewRooms(plan, isNewBuilding) {
  const room = plan.creates[0];
  let codes = plan.creates.map((item) => item.code).join(", ");
  // Cùng form có cả phòng cũ thì ghi rõ để không nhầm
  if (plan.updates.length > 0) {
    codes = codes + " (phòng mới)";
  }
  const lines = ["🚪 Mã phòng: " + codes];
  for (const field of Object.keys(ROOM_FIELDS)) {
    if (field !== "status" && (REQUIRED_FIELDS.includes(field) || room[field] !== undefined)) {
      lines.push(ROOM_FIELDS[field] + ": " + describeValue(field, room[field]));
    }
    if (field === "price") {
      const missing = isNewBuilding ? "chưa có" : "giữ như trên web";
      lines.push("🧾 Các chi phí: " + (describeFees(plan.building, isNewBuilding) || missing));
    }
  }
  if (room.description) {
    lines.push("🎁 " + room.description);
  }
  return lines;
}

// Các phòng đổi giống hệt nhau thì gộp lại
function describeUpdates(updates) {
  const groups = [];
  for (const update of updates) {
    const text = Object.keys(ROOM_FIELDS)
      .filter((field) => update.after[field] !== undefined)
      .map((field) => ROOM_FIELDS[field] + ": " + describeBeforeAfter(field, update))
      .join("\n");
    const group = groups.find((item) => item.text === text);
    if (group) {
      group.codes.push(update.code);
    } else {
      groups.push({ text: text, codes: [update.code] });
    }
  }
  return groups.flatMap((group) => ["🚪 Mã phòng: " + group.codes.join(", "), group.text]);
}

// Thiếu loại phòng thì hỏi trước, trả lời xong mới hiện form để duyệt. address: chuỗi địa chỉ
export function describeMissingLayout(address) {
  return [
    QUESTION_MARK + " Thiếu thông tin quan trọng:",
    "📍 " + address,
    "Loại phòng gì: Studio/ Duplex/ 1PN/ 2PN",
  ].join("\n");
}

// Link xem các phòng vừa ghi. Phòng đang ẩn thì trang khách báo không tìm thấy nên dẫn tới trang admin.
// Chỉ sửa tòa, không sửa phòng nào thì dẫn tới tòa đó trên trang admin.
export function describeLinks(rooms, buildingId, maxLinks) {
  if (rooms.length === 0) {
    return ["🔗 Xem dự án trên admin: " + getAdminSiteUrl() + "/buildings/" + buildingId];
  }
  const lines = rooms.slice(0, maxLinks).map((room) => {
    if (room.status === "hidden") {
      return "🔗 Phòng " + room.code + " (đang ẩn, xem trên admin): " + getAdminSiteUrl() + "/rooms/" + room._id;
    }
    return "🔗 Phòng " + room.code + ": " + getPublicSiteUrl() + "/rooms/" + room._id;
  });
  if (rooms.length > maxLinks) {
    lines.push("... và " + (rooms.length - maxLinks) + " phòng khác");
  }
  return lines;
}

// isOnWeb: sau khi hoàn tác, tòa còn trên web không
export function describeUndo(address, plan, isOnWeb) {
  const lines = ["↩️ Đã hoàn tác đưa thông tin lên web"];
  if (!isOnWeb) {
    lines.push("Không có thông tin căn " + address + " trên web");
    return lines.join("\n");
  }
  lines.push("📍 " + address);
  if (plan.creates.length > 0) {
    lines.push("Đã xoá phòng: " + plan.creates.map((room) => room.code).join(", "));
  }
  if (plan.updates.length > 0) {
    lines.push("Trả lại thông tin cũ cho phòng: " + plan.updates.map((update) => update.code).join(", "));
  }
  if (plan.creates.length === 0 && plan.updates.length === 0) {
    lines.push("Trả lại thông tin cũ của dự án");
  }
  return lines.join("\n");
}

// address: { houseNumber, street, area }. rooms: phòng đang có của tòa.
// isNewBuilding: tòa chưa có trên web, sẽ được tạo
// similar: địa chỉ các tòa gần giống, để nhận ra khi tin gõ sai số nhà
// waitingNote: lời nhắc khi còn căn khác cũng đang chờ duyệt, "" nếu không có
export function describePlan(address, plan, rooms, isNewBuilding, similar, waitingNote) {
  let title = "Dự án đã có trên web, sẽ cập nhật";
  if (isNewBuilding) {
    title = "Dự án chưa có trên web, sẽ tạo dự án mới";
  } else if (plan.creates.length > 0) {
    title = "Dự án đã có trên web, sẽ thêm phòng mới";
  }
  const lines = [
    FORM_MARK + " " + title,
    "",
    "📍 Địa chỉ: " + [address.houseNumber, address.street, address.area].filter(Boolean).join(" - "),
  ];

  if (plan.creates.length > 0) {
    lines.push(...describeNewRooms(plan, isNewBuilding));
  }
  lines.push(...describeUpdates(plan.updates));
  const fees = describeFees(plan.building, isNewBuilding);
  if (plan.creates.length === 0 && fees !== "") {
    lines.push("🧾 Các chi phí (cả tòa): " + fees);
  }
  if (plan.building && plan.building.after.hasElevator !== undefined) {
    let elevator = describeBeforeAfter("hasElevator", plan.building);
    if (isNewBuilding) {
      elevator = describeValue("hasElevator", plan.building.after.hasElevator);
    }
    lines.push("🛗 Thang máy (cả tòa): " + elevator);
  }

  const warnings = plan.notes.map((note) => "⚠️ " + note);
  if (isNewBuilding && similar.length > 0) {
    warnings.push("⚠️ Gần giống đang có: " + similar.join("; "));
  }
  // Tạo phòng mới ở tòa đã có phòng: liệt kê để dễ nhận ra "thật ra là phòng cũ vừa đổi giá"
  if (plan.creates.length > 0 && rooms.length > 0) {
    const existing = rooms.slice(0, MAX_LISTED_ROOMS).map((room) => room.code + " (" + formatMoney(room.price) + ")");
    let text = "⚠️ Tòa đang có: " + existing.join(", ");
    if (rooms.length > MAX_LISTED_ROOMS) {
      text = text + "...";
    }
    warnings.push(text);
  }
  if (waitingNote !== "") {
    warnings.push("⚠️ " + waitingNote);
  }
  if (warnings.length > 0) {
    lines.push("", ...warnings);
  }
  // Zalo Bot không có nút bấm nên phải trả lời bằng chữ
  lines.push("", "Trả lời 1 trong 2:", "✅ Cập nhật", "❌ Từ chối");
  return lines.join("\n");
}

// In đậm, tô màu cho tin bot gửi. Trả về text_styles của Zalo: start, len tính theo chỉ số chuỗi JavaScript.
// Bảng mã: https://bot.zaloplatforms.com/docs/apis/sendMessage/
export function readTextStyles(text) {
  if (!TITLE_MARKS.some((mark) => text.startsWith(mark))) {
    return [];
  }
  const styles = [];
  let start = 0;
  for (const line of text.split("\n")) {
    const label = line.match(/^[^:]+:/);
    if (start === 0) {
      styles.push({ start: start, len: line.length, st: ["b", "f_18"] });
    } else if (line.startsWith("⚠️")) {
      styles.push({ start: start, len: line.length, st: ["c_f27806"] });
    } else if (line === "✅ Cập nhật") {
      styles.push({ start: start, len: line.length, st: ["b", "c_15a85f"] });
    } else if (line === "❌ Từ chối") {
      styles.push({ start: start, len: line.length, st: ["b", "c_db342e"] });
    } else if (label) {
      styles.push({ start: start, len: label[0].length, st: ["b"] });
    }
    start = start + line.length + 1;
  }
  return styles;
}
