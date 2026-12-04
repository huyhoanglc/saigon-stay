import AlertState from "../models/AlertState.js";
import { isMailConfigured, sendMail } from "./mailer.js";
import { getGeminiModel } from "./gemini.js";

// Gửi email cho admin khi AI của ô tìm nhanh gặp sự cố, để biết mà xử lý.
// Biến môi trường: AI_ALERT_EMAIL (email nhận cảnh báo). Không đặt thì chỉ ghi log.
// Mỗi loại sự cố tối đa 1 email / 24 giờ. Trong lúc AI lỗi, ô tìm nhanh vẫn chạy bằng quy tắc.

const ALERT_HOURS = 24;

// Nội dung email theo loại sự cố. kind: "quota" | "auth" | "location". Trả { subject, html, text }
export function buildAiAlertEmail(kind, model, time) {
  const when = time.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

  let subject;
  let lines;
  if (kind === "quota") {
    subject = "[SaiGon Stay] Gemini đã hết hạn mức miễn phí";
    lines = [
      "Lúc " + when + ", Gemini (model " + model + ") báo hết hạn mức (lỗi 429).",
      "Ô tìm nhanh vẫn chạy bằng quy tắc, khách không thấy lỗi.",
      "Hạn mức miễn phí tính theo project Google Cloud (không theo key) và tự hồi lại lúc 0 giờ giờ Thái Bình Dương, khoảng 14-15 giờ chiều giờ Việt Nam. Tạo key mới trong cùng project không giúp gì.",
      "Nếu bị thường xuyên: bật credit Google Cloud của gói Google AI Pro cho project, và đặt cảnh báo ngân sách (budget alert). Không tạo thêm tài khoản / project để lách hạn mức (vi phạm điều khoản Gemini API).",
    ];
  } else if (kind === "location") {
    subject = "[SaiGon Stay] Gemini không cho dùng từ nơi đặt server";
    lines = [
      "Lúc " + when + ", Gemini (model " + model + ") báo \"User location is not supported\": Google không cho gọi API từ khu vực của server (Render Singapore).",
      "Ô tìm nhanh vẫn chạy bằng quy tắc, khách không thấy lỗi.",
      "Cách sửa: gọi qua trạm trung chuyển trên Vercel (client/api/gemini-proxy.js, chạy ở Mỹ). Đặt cùng 1 chuỗi bí mật vào GEMINI_PROXY_SECRET trên cả Vercel (project web khách) và Render, rồi đặt GEMINI_PROXY_URL=https://saigonstay.huyhoanggia.id.vn/api/gemini-proxy trên Render.",
    ];
  } else {
    subject = "[SaiGon Stay] Key Gemini không dùng được";
    lines = [
      "Lúc " + when + ", Gemini (model " + model + ") từ chối key (lỗi 401 / 403): key sai, bị xoá hoặc bị thu hồi.",
      "Ô tìm nhanh vẫn chạy bằng quy tắc, khách không thấy lỗi.",
      "Cách sửa: vào Google AI Studio, tạo key mới trong đúng project đang dùng, rồi cập nhật biến GEMINI_API_KEY trên Render (Environment). Render tự khởi động lại.",
    ];
  }
  lines.push("Email này gửi tối đa 1 lần mỗi 24 giờ cho mỗi loại sự cố.");

  let html = "";
  for (const line of lines) {
    // Nội dung do code tự viết (không có dữ liệu người dùng) nên không cần escape
    html = html + '<p style="margin:0 0 12px 0;font-family:Arial,sans-serif;font-size:15px;line-height:22px;">' + line + "</p>";
  }

  return { subject: subject, html: html, text: lines.join("\n\n") };
}

// Đã gửi trong ALERT_HOURS giờ qua chưa? Ghi lại thời điểm gửi trong cùng 1 lệnh (nguyên tử):
// 2 request lỗi cùng lúc thì chỉ 1 request "giành" được quyền gửi.
async function claimAlert(key, now) {
  const cutoff = new Date(now.getTime() - ALERT_HOURS * 60 * 60 * 1000);
  try {
    await AlertState.findOneAndUpdate(
      { key: key, lastSentAt: { $lt: cutoff } },
      { $set: { lastSentAt: now } },
      { upsert: true },
    );
    return true;
  } catch (err) {
    // Đã có bản ghi mới gửi gần đây → upsert đụng unique key (E11000) → không gửi nữa
    if (err.code === 11000) {
      return false;
    }
    throw err;
  }
}

// Gọi khi AI lỗi. Không bao giờ ném lỗi ra ngoài: cảnh báo hỏng cũng không được làm hỏng tìm kiếm.
export async function notifyAiProblem(kind) {
  const to = process.env.AI_ALERT_EMAIL;
  if (!to || !isMailConfigured()) {
    console.warn("Gemini gặp sự cố (" + kind + ") nhưng chưa cấu hình AI_ALERT_EMAIL / Gmail nên không gửi email");
    return;
  }

  try {
    const now = new Date();
    const claimed = await claimAlert("gemini_" + kind, now);
    if (!claimed) {
      return;
    }
    const email = buildAiAlertEmail(kind, getGeminiModel(), now);
    await sendMail(to, email.subject, email.html, email.text);
  } catch (err) {
    console.error("Gửi email cảnh báo AI lỗi: " + err.message);
  }
}
