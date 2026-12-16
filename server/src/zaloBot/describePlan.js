// Đổi kế hoạch (buildPlan.js) thành tin nhắn dễ đọc để người dùng kiểm tra trước khi "ok".

const LAYOUT_NAMES = { studio: "Studio", duplex: "Duplex", "1br": "1PN", "2br": "2PN", "3br": "3PN" };
const STATUS_NAMES = { available: "còn trống", upcoming: "sắp trống", rented: "đã thuê", hidden: "ẩn" };
const WINDOW_NAMES = { balcony: "ban công", outside: "cửa sổ ngoài", hallway: "cửa sổ hành lang", none: "không cửa sổ" };
const UNIT_NAMES = { kwh: "kWh", m3: "m3", person: "người", room: "phòng", vehicle: "xe", month: "tháng" };
const FIELD_NAMES = {
  price: "giá",
  status: "trạng thái",
  layout: "loại phòng",
  window: "cửa sổ",
  privateWasher: "máy giặt riêng",
  size: "diện tích",
  depositMonths: "cọc",
  minLeaseMonths: "HĐ tối thiểu",
  commission: "hoa hồng",
  availableFrom: "ngày trống",
  images: "ảnh",
  hasElevator: "thang máy",
  "fees.electricity": "điện",
  "fees.water": "nước",
  "fees.management": "dịch vụ",
  "fees.wifi": "wifi",
  "fees.parking": "giữ xe",
};
const MAX_LISTED_ROOMS = 12;

export function formatMoney(value) {
  return Number(value).toLocaleString("vi-VN") + "đ";
}

function describeValue(field, value) {
  if (value === null || value === undefined) {
    return "chưa có";
  }
  if (field === "images") {
    return value.length + " ảnh";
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

// { before, after } → "giá: 7.000.000đ → 6.300.000đ; trạng thái: ..."
function describeChange(change) {
  const parts = [];
  for (const field of Object.keys(change.after)) {
    parts.push(
      FIELD_NAMES[field] + ": " + describeValue(field, change.before[field]) + " → " + describeValue(field, change.after[field]),
    );
  }
  return parts.join("; ");
}

// rooms: phòng đang có của tòa. isNewBuilding: tòa chưa có trên web, sẽ được tạo
// similar: địa chỉ các tòa gần giống, để nhận ra khi tin gõ sai số nhà
export function describePlan(number, address, plan, rooms, isNewBuilding, similar) {
  const lines = ["#" + number + " " + address];

  if (isNewBuilding) {
    lines.push("🆕 TÒA MỚI, chưa có trên web, sẽ tạo");
    if (similar.length > 0) {
      lines.push("   Gần giống đang có: " + similar.join("; "));
    }
    if (plan.building) {
      const parts = Object.keys(plan.building.after).map(
        (field) => FIELD_NAMES[field] + ": " + describeValue(field, plan.building.after[field]),
      );
      lines.push("   " + parts.join("; "));
    }
  } else if (plan.building) {
    lines.push("🏢 Cả tòa: " + describeChange(plan.building));
  }

  for (const room of plan.creates) {
    lines.push("➕ Phòng mới " + room.code + " (để ẩn)");
    for (const field of Object.keys(FIELD_NAMES)) {
      if (field !== "status" && room[field] !== undefined) {
        lines.push("   " + FIELD_NAMES[field] + ": " + describeValue(field, room[field]));
      }
    }
    if (room.description) {
      lines.push("   " + room.description);
    }
  }

  // Các phòng đổi giống hệt nhau thì gộp 1 dòng
  const groups = [];
  for (const update of plan.updates) {
    const text = describeChange(update);
    const group = groups.find((item) => item.text === text);
    if (group) {
      group.codes.push(update.code);
    } else {
      groups.push({ text: text, codes: [update.code] });
    }
  }
  for (const group of groups) {
    lines.push("✏️ Phòng " + group.codes.join(", ") + ": " + group.text);
  }

  for (const note of plan.notes) {
    lines.push("⚠️ " + note);
  }
  // Tạo phòng mới ở tòa đã có phòng: liệt kê để dễ nhận ra "thật ra là phòng cũ vừa đổi giá"
  if (plan.creates.length > 0 && rooms.length > 0) {
    const existing = rooms.slice(0, MAX_LISTED_ROOMS).map((room) => room.code + " (" + formatMoney(room.price) + ")");
    let text = "Tòa đang có: " + existing.join(", ");
    if (rooms.length > MAX_LISTED_ROOMS) {
      text = text + "...";
    }
    lines.push(text);
  }
  if (plan.needLayout) {
    lines.push("❓ Loại phòng gì? Trả lời: studio, 1pn, 2pn, 3pn hoặc duplex");
  }
  lines.push("", "Đúng thì trả lời: ok");
  return lines.join("\n");
}
