// Quyền theo vai trò (dùng chung ý nghĩa với server, có 2 bản ở client và admin).
//   admin : toàn quyền, kể cả quản lý user và xem nhật ký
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
