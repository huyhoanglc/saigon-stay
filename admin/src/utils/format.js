export function formatPrice(value, lng) {
  return new Intl.NumberFormat(lng === "en" ? "en-US" : "vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDate(value, lng) {
  return new Date(value).toLocaleDateString(lng === "en" ? "en-US" : "vi-VN");
}
export function formatShort(value) {
  if (value >= 1000000) return `${+(value / 1000000).toFixed(1)}tr`;
  if (value >= 1000) return `${+(value / 1000).toFixed(1)}k`;
  return String(value);
}

// Nhãn tòa nhà cho admin: số nhà + tên đường + khu vực, vd "159/30 Hòa Hưng, Quận 10".
// Tên tòa thường chỉ là "tên đường, quận" nên nhiều tòa trùng tên, phải có số nhà mới phân biệt được.
export function formatBuildingLabel(building) {
  if (!building) {
    return "-";
  }
  const address = building.address;
  if (!address || !address.street) {
    return building.name;
  }

  let label = address.street;
  if (address.houseNumber) {
    label = address.houseNumber + " " + address.street;
  }
  if (address.area) {
    label = label + ", " + address.area;
  }
  return label;
}

// Chữ hiển thị của dạng phòng. Phòng nhập từ Excel có thể chưa có dạng phòng → "Chưa có dạng phòng"
export function layoutLabel(t, layout) {
  if (!layout) {
    return t("admin.rooms.noLayout");
  }
  return t("layout." + layout);
}
