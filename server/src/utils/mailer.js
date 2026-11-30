import { isGmailConfigured, sendGmail } from "./gmail.js";

// Gửi email qua Gmail API (xem utils/gmail.js), không cần thư viện.
// Mail đi từ chính hộp Gmail của chủ web nên được hưởng uy tín của Google, ít bị vào Spam.
// Biến môi trường: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER
//   MAIL_FROM_NAME  (không bắt buộc) tên người gửi hiển thị, mặc định "SaiGon Stay"
//   MAIL_REPLY_TO   (không bắt buộc) hộp thư nhận phản hồi, không đặt thì phản hồi về GMAIL_SENDER
// Thiếu biến thì không gửi được mail, nhưng tạo nhân viên vẫn được: admin nhận link để tự gửi.

export class MailError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function isMailConfigured() {
  return isGmailConfigured();
}

// Gửi 1 email. html: bản đẹp, text: bản chữ thường (cho ứng dụng mail không hiện HTML, và giảm bị coi là spam)
export async function sendMail(to, subject, html, text) {
  if (!isMailConfigured()) {
    throw new MailError(
      "MAIL_NOT_CONFIGURED",
      "Chưa cấu hình gửi email (GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN / GMAIL_SENDER)",
    );
  }

  try {
    await sendGmail(to, subject, html, text, process.env.MAIL_REPLY_TO);
  } catch (err) {
    // Ghi log để dò lỗi trên Render (detail là lời nhắn của Google, không chứa token)
    let detail = "";
    if (err.detail) {
      detail = err.detail;
    }
    console.error("Gửi Gmail lỗi: " + err.message + " " + detail);
    throw new MailError("MAIL_FAILED", "Gửi email thất bại");
  }
}
