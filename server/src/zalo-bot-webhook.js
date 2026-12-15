// Báo cho Zalo địa chỉ webhook của server: npm run zalo-bot:webhook -- https://ten-mien-api
// Chạy 1 lần sau khi deploy, và chạy lại khi đổi ZALO_BOT_TOKEN hoặc ZALO_BOT_SECRET.
import { callZaloBot } from "./zaloBot/api.js";

const baseUrl = process.argv[2];
if (!baseUrl || !baseUrl.startsWith("https://")) {
  console.error("❌ Thiếu địa chỉ https của API");
  process.exit(1);
}
if (!process.env.ZALO_BOT_TOKEN || !process.env.ZALO_BOT_SECRET) {
  console.error("❌ Thiếu ZALO_BOT_TOKEN hoặc ZALO_BOT_SECRET trong .env");
  process.exit(1);
}

const url = baseUrl.replace(/\/+$/, "") + "/api/zalo-bot/webhook";
// Zalo gọi thử webhook ngay lúc đặt, server đang ngủ có thể mất gần 1 phút để dậy
const result = await callZaloBot("setWebhook", { url: url, secret_token: process.env.ZALO_BOT_SECRET }, 90000);
console.log(JSON.stringify(result, null, 2));
