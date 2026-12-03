// Tạo sitemap.xml (chuẩn sitemaps.org) cho các trang chi tiết căn hộ ở web khách.
// Chỉ dùng _id và updatedAt của phòng, không đụng tới trường nào khác.

function escapeXml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// rooms: [{ _id, updatedAt }], siteUrl: "https://saigonstay.huyhoanggia.id.vn" (không có "/" ở cuối)
export function buildRoomsSitemap(rooms, siteUrl) {
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');

  for (const room of rooms) {
    lines.push("  <url>");
    lines.push("    <loc>" + escapeXml(siteUrl + "/rooms/" + String(room._id)) + "</loc>");
    if (room.updatedAt) {
      // lastmod theo định dạng W3C Datetime, lấy phần ngày cho gọn
      lines.push("    <lastmod>" + new Date(room.updatedAt).toISOString().slice(0, 10) + "</lastmod>");
    }
    lines.push("  </url>");
  }

  lines.push("</urlset>");
  return lines.join("\n") + "\n";
}
