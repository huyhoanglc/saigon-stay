// Danh sách mã dùng chung cho bộ lọc và form admin.
// Phải khớp với enum trong các model ở server.

// Thành phố. Hiện dữ liệu chỉ có TP.HCM (ranh giới cũ, trước sáp nhập 2025) nên bộ lọc chỉ hiện nhãn cố định.
// Khi có tòa nhà ở thành phố khác thì thêm vào đây (và thêm trường city cho Building), ô Thành phố
// sẽ tự đổi thành ô chọn. Tên hiển thị lấy từ i18n: cities.<mã>.
export const CITIES = ["hcm"];
export const DEFAULT_CITY = "hcm";

export const AREAS = [
  "Quận 1",
  "Quận 3",
  "Quận 5",
  "Quận 7",
  "Quận 10",
  "Quận 11",
  "Bình Thạnh",
  "Phú Nhuận",
  "Tân Bình",
  "Thủ Đức",
];

export const LAYOUTS = ["studio", "duplex", "1br", "2br", "3br"];
export const WINDOWS = ["balcony", "outside", "hallway", "none"];
export const FURNITURES = ["full", "basic", "empty"];
export const ROOM_STATUSES = ["available", "upcoming", "rented", "hidden"];

export const ROAD_TYPES = ["street_front", "car_alley", "motorbike_alley"];
export const PARKING_TYPES = ["basement", "garage", "none"];
export const FEE_KEYS = [
  "electricity",
  "water",
  "wifi",
  "trash",
  "parking",
  "management",
];
export const FEE_UNITS = ["kwh", "m3", "person", "room", "vehicle", "month"];

export const INQUIRY_STATUSES = ["new", "contacted", "viewed", "closed"];

export const USER_ROLES = ["guest", "sale", "editor", "admin"];
