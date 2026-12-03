import Room from "../models/Room.js";
import { buildRoomsSitemap } from "../utils/sitemap.js";
import { getPublicSiteUrl } from "../utils/origins.js";

// Sitemap tiêu chuẩn tối đa 50.000 link mỗi file
const MAX_URLS = 50000;

// GET /api/sitemap/rooms.xml (web khách rewrite /sitemap-rooms.xml về đây)
// Giống danh sách công khai: chỉ phòng còn trống và sắp trống.
export async function getRoomsSitemap(req, res) {
  const rooms = await Room.find({ status: { $in: ["available", "upcoming"] } })
    .select("_id updatedAt")
    .sort({ updatedAt: -1 })
    .limit(MAX_URLS)
    .lean();

  res.set("Content-Type", "application/xml; charset=utf-8");
  // Cho CDN của Vercel giữ 1 giờ: Render gói free hay "ngủ", crawler không phải chờ máy chủ thức dậy
  res.set("Cache-Control", "public, max-age=3600");
  res.send(buildRoomsSitemap(rooms, getPublicSiteUrl()));
}
