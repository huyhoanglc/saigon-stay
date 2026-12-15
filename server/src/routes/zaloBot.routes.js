import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { handleZaloEvent } from "../zaloBot/handleMessage.js";

const router = Router();

function hash(text) {
  return createHash("sha256").update(text).digest();
}

// So chuỗi bí mật bằng timingSafeEqual (băm trước để 2 bên luôn dài bằng nhau).
// Chưa đặt ZALO_BOT_SECRET thì từ chối hết, không để webhook mở cho người ngoài.
export function isValidSecret(received) {
  const secret = process.env.ZALO_BOT_SECRET;
  if (!secret || typeof received !== "string") {
    return false;
  }
  return timingSafeEqual(hash(received), hash(secret));
}

// POST /api/zalo-bot/webhook: Zalo gọi mỗi khi có tin nhắn cho bot
router.post("/webhook", (req, res) => {
  if (!isValidSecret(req.headers["x-bot-api-secret-token"])) {
    return res.status(403).json({ code: "FORBIDDEN", message: "Sai chuỗi bí mật" });
  }
  // Trả lời ngay rồi mới xử lý, Zalo không phải chờ DB
  res.json({ ok: true });
  handleZaloEvent(req.body).catch((err) => console.error("Zalo bot lỗi:", err));
});

export default router;
