import { formatPrice } from "./format";

// Các trường là số tiền → hiện dạng "10.500.000 ₫"
const MONEY_FIELDS = ["price", "originalPrice"];

// Trường lưu mã (enum) → nhóm bản dịch để hiện chữ, vd layout "1br" → t("layout.1br")
const ENUM_GROUPS = {
  layout: "layout",
  roadType: "road",
  parking: "parking",
  window: "window",
  furniture: "furniture",
  role: "userRole",
};

// Tên trường dễ đọc. Key bản dịch không dùng dấu chấm (i18next coi dấu chấm là tầng con),
// nên "address.street" → "admin.activity.fields.address_street".
// Chưa có bản dịch thì hiện luôn tên trường gốc.
export function formatFieldLabel(t, field) {
  const key = "admin.activity.fields." + field.replace(/\./g, "_");
  // Trường phí: "fees.electricity.amount" → "Điện · Số tiền"
  if (field.startsWith("fees.")) {
    const parts = field.split(".");
    const feeName = t("fee." + parts[1], { defaultValue: parts[1] });
    const partName = t("admin.activity.fields.fee_" + parts[2], { defaultValue: parts[2] });
    return feeName + " · " + partName;
  }
  return t(key, { defaultValue: field });
}

// Giá trị dễ đọc của 1 trường trong nhật ký. target cần để biết "status" là của phòng hay yêu cầu tư vấn.
export function formatLogValue(t, language, target, field, value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  if (typeof value === "boolean") {
    if (value) {
      return t("admin.buildings.yes");
    }
    return t("admin.buildings.no");
  }

  const lastPart = field.split(".").pop();

  // Hoa hồng lưu theo % tiền 1 tháng: "commission.sixMonths" → "40%"
  if (field.startsWith("commission.")) {
    return value + "%";
  }

  if (MONEY_FIELDS.includes(field) || lastPart === "amount") {
    if (typeof value === "number") {
      return formatPrice(value, language);
    }
  }

  if (field === "status") {
    if (target === "inquiry") {
      return t("inquiryStatus." + value, { defaultValue: String(value) });
    }
    return t("roomStatus." + value, { defaultValue: String(value) });
  }

  if (field === "isActive") {
    if (value) {
      return t("admin.users.active");
    }
    return t("admin.users.locked");
  }

  // Phí dịch vụ: đơn vị (kwh, m3...) và cách tính giá (cố định / giá nhà nước)
  if (field.startsWith("fees.") && lastPart === "unit") {
    return t("unit." + value, { defaultValue: String(value) });
  }
  if (field.startsWith("fees.") && lastPart === "pricing") {
    if (value === "fixed") {
      return t("admin.buildings.pricingFixed");
    }
    if (value === "state") {
      return t("admin.buildings.pricingState");
    }
  }

  const group = ENUM_GROUPS[field];
  if (group) {
    return t(group + "." + value, { defaultValue: String(value) });
  }

  return String(value);
}
