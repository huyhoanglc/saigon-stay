import { readTextStyles } from "./describePlan.js";

// Gọi Zalo Bot Platform. Tài liệu: https://bot.zaloplatforms.com/docs/
// Biến môi trường:
//   ZALO_BOT_TOKEN        token của bot (Zalo gửi khi tạo bot)
//   ZALO_BOT_SECRET       chuỗi bí mật tự đặt (8-256 ký tự), Zalo gửi kèm mỗi lần gọi webhook
//   ZALO_BOT_ALLOWED_IDS  id Zalo được phép ra lệnh cho bot, cách nhau bằng dấu phẩy
const BASE_URL = "https://bot-api.zaloplatforms.com/bot";
// Zalo giới hạn 2000 ký tự mỗi tin
const MAX_TEXT = 2000;

export async function callZaloBot(method, body, timeoutMs) {
  const response = await fetch(BASE_URL + process.env.ZALO_BOT_TOKEN.trim() + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return response.json();
}

// Gửi tin. Lỗi thì chỉ ghi log (không ghi token): dữ liệu đã lưu không bị ảnh hưởng
export async function sendBotMessage(chatId, text) {
  let content = text;
  if (content.length > MAX_TEXT) {
    // Giữ lại phần cuối (câu hỏi, "trả lời ok"), cắt bớt ở giữa
    content = text.slice(0, MAX_TEXT - 200) + "\n...\n" + text.slice(-150);
  }
  const body = { chat_id: chatId, text: content };
  const styles = readTextStyles(content);
  if (styles.length > 0) {
    body.text_styles = styles;
  }
  try {
    const result = await callZaloBot("sendMessage", body, 15000);
    if (!result.ok) {
      console.error("Zalo bot không gửi được tin: " + result.error_code + " " + result.description);
    }
  } catch (err) {
    console.error("Zalo bot không gửi được tin: " + err.name);
  }
}

export function isAllowedSender(userId) {
  const allowed = (process.env.ZALO_BOT_ALLOWED_IDS || "").split(",").map((id) => id.trim());
  return userId !== "" && allowed.includes(userId);
}
