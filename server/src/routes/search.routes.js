import { Router } from "express";
import { parseSearch } from "../controllers/search.controller.js";
import { createRateLimiter } from "../utils/rateLimit.js";

const router = Router();

// Mỗi lần gọi tốn hạn mức AI miễn phí: giới hạn chặt hơn API thường (30 lần / giờ / IP).
// Web chỉ gọi khi quy tắc không hiểu câu, khách bình thường không chạm tới mức này.
const aiRateLimit = createRateLimiter({ name: "ai", limit: 30, windowSeconds: 3600 });

router.post("/parse", aiRateLimit, parseSearch);

export default router;
