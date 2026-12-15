// Chạy bot Zalo trên máy mình, không cần webhook: npm run zalo-bot:dev
// CHÚ Ý: "ok" trong chat sẽ ghi thật vào DB trong .env (MONGODB_URI).
// Zalo không cho dùng getUpdates khi bot đang đặt webhook.
import mongoose from "mongoose";
import { callZaloBot } from "./zaloBot/api.js";
import { handleZaloEvent } from "./zaloBot/handleMessage.js";

for (const name of ["ZALO_BOT_TOKEN", "ZALO_BOT_ALLOWED_IDS", "MONGODB_URI"]) {
  if (!process.env[name]) {
    console.error("❌ Thiếu " + name + " trong .env");
    process.exit(1);
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

await mongoose.connect(process.env.MONGODB_URI);
console.log("🤖 Bot đang chạy trên máy, Ctrl+C để dừng");

while (true) {
  try {
    const result = await callZaloBot("getUpdates", { timeout: "20" }, 40000);
    if (result.ok) {
      console.log("📩 " + result.result?.event_name);
      await handleZaloEvent(result.result);
    } else if (result.error_code !== 408) {
      // 408 = hết giờ chờ mà không có tin, bình thường
      console.error("Zalo báo lỗi " + result.error_code + ": " + result.description);
      await wait(5000);
    }
  } catch (err) {
    console.error("Không nhận được tin: " + err.name);
    await wait(5000);
  }
}
