// Cấu hình chung của app.

// Địa chỉ server API. App gọi thẳng server trên Render
// (web thì đi qua Vercel rewrite, app di động không cần vì không bị CORS chặn).
const String apiBaseUrl = "https://saigon-stay-api.onrender.com/api";

// Web khách: dùng cho link chia sẻ phòng, chính sách bảo mật, hướng dẫn xoá tài khoản
const String publicSiteUrl = "https://saigonstay.huyhoanggia.id.vn";

// Số phòng mỗi lần tải, giống các danh sách trên web
const int roomsPerPage = 10;

// Phiên bản hiển thị ở trang Cài đặt (khớp với version trong pubspec.yaml)
const String appVersion = "1.0.0";

// Mật khẩu tối thiểu 8 ký tự, giống server
const int passwordMinLength = 8;

// Khu vực để lọc, khớp với client/src/utils/constants.js của web
const List<String> areas = [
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

const List<String> layouts = ["studio", "duplex", "1br", "2br", "3br"];

// Thứ tự các loại phí khi hiển thị và khi ước tính chi phí
const List<String> feeKeys = ["electricity", "water", "wifi", "trash", "parking", "management"];

// Khoảng giá của thanh kéo lọc giá (VNĐ/tháng)
const int priceSliderMax = 30000000;
const int priceSliderStep = 500000;
