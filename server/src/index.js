import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";
import roomRoutes from "./routes/room.routes.js";
import inquiryRoutes from "./routes/inquiry.routes.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import geoRoutes from "./routes/geo.routes.js";
import sitemapRoutes from "./routes/sitemap.routes.js";
import searchRoutes from "./routes/search.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import staffRoutes from "./routes/staff.routes.js";
import zaloBotRoutes from "./routes/zaloBot.routes.js";
import User from "./models/User.js";
import { getAllowedOrigins } from "./utils/origins.js";
import { syncStreets } from "./utils/geocode.js";
import { createRateLimiter } from "./utils/rateLimit.js";
import { securityHeaders } from "./utils/securityHeaders.js";

// Thiếu khoá ký JWT thì dừng luôn, tránh chạy với cấu hình sai
if (!process.env.JWT_ACCESS_SECRET || !process.env.JWT_REFRESH_SECRET) {
  console.error("❌ Thiếu JWT_ACCESS_SECRET hoặc JWT_REFRESH_SECRET trong .env");
  process.exit(1);
}

const app = express();
// Không báo cho người ngoài biết server chạy Express (header X-Powered-By)
app.disable("x-powered-by");
const PORT = process.env.PORT || 5000;

// credentials: true để trình duyệt được gửi cookie đăng nhập kèm request
app.use(securityHeaders);
app.use(cors({ origin: getAllowedOrigins(), credentials: true }));
app.use(express.json());
app.use(cookieParser());

function sendHealth(req, res) {
  res.json({ status: "ok" });
}

// Giới hạn tần suất cho API công khai chỉ đọc (danh sách phòng, bản đồ). Mức 300 request / phút / IP
// đủ rộng cho khách lướt web (mỗi lần mở trang chủ chỉ vài request), chỉ chặn bot gọi dồn dập.
// Không áp cho /api/health (Render gọi để kiểm tra server sống).
const publicRateLimit = createRateLimiter({ name: "public", limit: 300, windowSeconds: 60 });

// API công khai có phiên bản: /api/v1/* là bản ỔN ĐỊNH cho lập trình viên / AI agent (đặc tả ở
// client/seo/openapi.js). Thay đổi phá vỡ tương thích sẽ ra /api/v2, bản cũ được báo trước bằng header
// Deprecation + Sunset. /api/* không có số phiên bản là đường dẫn nội bộ của web và app, trỏ cùng code.
app.use("/api/v1", (req, res, next) => {
  res.set("API-Version", "1");
  next();
});
app.get("/api/health", sendHealth);
app.get("/api/v1/health", sendHealth);
app.use(["/api/rooms", "/api/geo", "/api/v1/rooms", "/api/v1/geo"], publicRateLimit);
app.use("/api/v1/rooms", roomRoutes);
app.use("/api/v1/geo", geoRoutes);

app.use("/api/rooms", roomRoutes);
app.use("/api/inquiries", inquiryRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/geo", geoRoutes);
app.use("/api/sitemap", sitemapRoutes);
// Ô tìm nhanh ở trang chủ nhờ AI đọc câu (nội bộ của web, không nằm trong API v1 công khai)
app.use("/api/search", searchRoutes);
// Trợ lý AI trong khung chat (nội bộ của web, không nằm trong API v1 công khai)
app.use("/api/chat", chatRoutes);
// Thông tin ẩn cho nhân viên (số nhà, tọa độ thật, liên hệ, hoa hồng). Nội bộ, không có trong API v1
app.use("/api/staff", staffRoutes);
// Bot Zalo nhận tin cập nhật hàng (Zalo gọi vào, có chuỗi bí mật)
app.use("/api/zalo-bot", zaloBotRoutes);

// Không có route nào khớp
app.use((req, res) => {
  res.status(404).json({ code: "NOT_FOUND", message: "Không tìm thấy API" });
});

// Bắt mọi lỗi chưa được xử lý
app.use((err, req, res, next) => {
  console.error(err);

  if (err.type === "entity.parse.failed") {
    return res
      .status(400)
      .json({ code: "INVALID_JSON", message: "Dữ liệu gửi lên sai định dạng" });
  }

  if (err.type === "entity.too.large") {
    return res
      .status(413)
      .json({ code: "FILE_TOO_LARGE", message: "Dữ liệu gửi lên quá lớn" });
  }

  if (err.name === "ValidationError") {
    return res
      .status(400)
      .json({ code: "VALIDATION_ERROR", message: err.message });
  }

  // Trùng giá trị unique (ví dụ 2 request tạo cùng lúc)
  if (err.code === 11000) {
    return res
      .status(409)
      .json({ code: "DUPLICATE_KEY", message: "Dữ liệu đã tồn tại" });
  }

  res.status(500).json({ code: "UNKNOWN", message: "Lỗi server" });
});

try {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("✅ Đã kết nối MongoDB");

  // Cập nhật index của User cho khớp với schema
  // (index email cũ là unique thường, nay đổi sang chỉ unique khi có email vì tài khoản Zalo không có email)
  try {
    await User.syncIndexes();
  } catch (err) {
    console.error("⚠️ Không đồng bộ được index User:", err.message);
  }

  // Tra tọa độ các tuyến đường chưa có (cho bản đồ), chạy nền không chặn server
  syncStreets();

  app.listen(PORT, () => {
    console.log(`🚀 Server: http://localhost:${PORT}`);
  });
} catch (err) {
  console.error("❌ Lỗi kết nối MongoDB:", err.message);
  process.exit(1);
}
export default app;
