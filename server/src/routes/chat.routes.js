import { Router } from "express";
import { chat } from "../controllers/chat.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { createRateLimiter } from "../utils/rateLimit.js";

const router = Router();

// Trợ lý AI CHỈ DÀNH CHO NHÂN VIÊN (sale, editor, admin): mở cho khách thì dễ bị spam làm cạn
// hạn mức Gemini miễn phí. Khách vẫn có ô tìm kiếm (AI chỉ chạy khi quy tắc không hiểu câu).
// Đếm theo tài khoản (không theo IP): nhiều sale dùng chung IP văn phòng không chặn lẫn nhau.
const chatRateLimit = createRateLimiter({
  name: "chat",
  limit: 60,
  windowSeconds: 3600,
  keyOf: (req) => "user:" + String(req.user._id),
});

router.post("/", requireAuth, requireRole("sale", "editor", "admin"), chatRateLimit, chat);

export default router;
