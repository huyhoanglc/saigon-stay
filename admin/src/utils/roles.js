// Quyền theo vai trò (dùng chung ý nghĩa với server, có 2 bản ở client và admin).
//   admin : toàn quyền, kể cả quản lý user và xem nhật ký
//   sale  : nhân viên bán hàng, dùng web khách với công cụ chia sẻ tin đăng đầy đủ
//   editor: vào web admin để cập nhật tòa / phòng / ảnh / Excel / yêu cầu tư vấn,
//           KHÔNG quản lý user (không khoá / đổi quyền được ai)
// Chặn ở giao diện chỉ cho tiện, bảo vệ thật sự là requireRole ở server.

// Được vào web admin không
export function canUseAdminSite(role) {
  if (role === "admin" || role === "editor") {
    return true;
  }
  return false;
}

// Có toàn quyền quản trị không (quản lý user, nhật ký)
export function isFullAdmin(role) {
  return role === "admin";
}

// Có phải nhân viên không (sale, editor, admin). Nhân viên thấy thêm công cụ làm việc,
// vd khung chia sẻ tin đăng đầy đủ (gửi ảnh, Zalo, Facebook...) ở trang chi tiết phòng.
export function isStaff(role) {
  if (role === "sale" || role === "editor" || role === "admin") {
    return true;
  }
  return false;
}
