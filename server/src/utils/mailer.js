import { isGmailConfigured, sendGmail } from "./gmail.js";

// Gửi email, không cần thư viện. Có 2 cách, tự chọn theo biến môi trường:
//   1. Gmail API (xem utils/gmail.js): ưu tiên nếu có đủ biến GMAIL_*. Mail đi từ Gmail của chủ web,
//      ít vào Spam hơn domain mới.
//   2. Resend (https://resend.com): dùng khi chưa cấu hình Gmail.
// Biến môi trường của Resend:
//   RESEND_API_KEY  khoá API của Resend (bắt đầu bằng "re_")
//   MAIL_FROM       người gửi, vd "SaiGon Stay <no-reply@huyhoanggia.id.vn>"
//                   (domain phải được xác thực trên Resend, nếu không mail bị từ chối)
//   MAIL_REPLY_TO   (không bắt buộc) hộp thư thật nhận phản hồi, vd Gmail của chủ web.
//                   Mail cho phép trả lời, và người nhận có trả lời, giúp Gmail tin tưởng domain hơn,
//                   ít bị vào Spam hơn kiểu "no-reply".

const RESEND_API = "https://api.resend.com/emails";

export class MailError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function isResendConfigured() {
  if (process.env.RESEND_API_KEY && process.env.MAIL_FROM) {
    return true;
  }
  return false;
}

export function isMailConfigured() {
  if (isGmailConfigured() || isResendConfigured()) {
    return true;
  }
  return false;
}

// Gửi 1 email. html: bản đẹp, text: bản chữ thường (cho ứng dụng mail không hiện HTML, và giảm bị coi là spam)
export async function sendMail(to, subject, html, text) {
  if (!isMailConfigured()) {
    throw new MailError("MAIL_NOT_CONFIGURED", "Chưa cấu hình gửi email (GMAIL_* hoặc RESEND_API_KEY / MAIL_FROM)");
  }

  if (isGmailConfigured()) {
    try {
      await sendGmail(to, subject, html, text, process.env.MAIL_REPLY_TO);
    } catch (err) {
      // Ghi log để dò lỗi trên Render (detail là lời nhắn của Google, không chứa token)
      console.error("Gửi Gmail lỗi: " + err.message + " " + (err.detail || ""));
      throw new MailError("MAIL_FAILED", "Gửi email thất bại");
    }
    return;
  }

  const payload = {
    from: process.env.MAIL_FROM,
    to: [to],
    subject: subject,
    html: html,
    text: text,
  };
  if (process.env.MAIL_REPLY_TO) {
    payload.reply_to = process.env.MAIL_REPLY_TO;
  }

  let response;
  try {
    response = await fetch(RESEND_API, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw new MailError("MAIL_FAILED", "Không kết nối được Resend: " + err.message);
  }

  if (!response.ok) {
    let detail = "";
    try {
      const data = await response.json();
      detail = data.message || JSON.stringify(data);
    } catch {
      detail = "";
    }
    // Ghi log để dò lỗi trên Render (lời nhắn của Resend không chứa API key)
    console.error("Resend lỗi " + response.status + ": " + detail);
    throw new MailError("MAIL_FAILED", "Gửi email thất bại (" + response.status + ")");
  }
}
