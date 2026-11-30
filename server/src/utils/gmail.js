import crypto from "node:crypto";

// Gửi email bằng Gmail API qua HTTPS (cổng 443), dùng fetch có sẵn, không cần thư viện.
// Không dùng SMTP vì Render gói Free chặn các cổng SMTP 25 / 465 / 587.
// Mail đi từ chính hộp Gmail của chủ web → được hưởng uy tín của Google, ít bị vào Spam.
//
// Biến môi trường (lấy 1 lần trên Google Cloud + OAuth Playground):
//   GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET  OAuth client riêng cho việc gửi mail
//   GMAIL_REFRESH_TOKEN                   token lâu dài, có quyền https://www.googleapis.com/auth/gmail.send
//   GMAIL_SENDER                          địa chỉ Gmail gửi đi (đúng tài khoản đã cấp quyền)
//   MAIL_FROM_NAME                        (không bắt buộc) tên hiển thị, mặc định "SaiGon Stay"

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

// Access token chỉ sống khoảng 1 giờ: nhớ lại để không phải xin mới mỗi lần gửi
let cachedToken = null;
let cachedTokenExpiresAt = 0;

export function isGmailConfigured() {
  if (
    process.env.GMAIL_CLIENT_ID &&
    process.env.GMAIL_CLIENT_SECRET &&
    process.env.GMAIL_REFRESH_TOKEN &&
    process.env.GMAIL_SENDER
  ) {
    return true;
  }
  return false;
}

// Đổi refresh token lấy access token. Lỗi thì ném Error có thêm .detail để ghi log.
async function getAccessToken() {
  if (cachedToken && Date.now() < cachedTokenExpiresAt) {
    return cachedToken;
  }

  const body = new URLSearchParams({
    client_id: process.env.GMAIL_CLIENT_ID,
    client_secret: process.env.GMAIL_CLIENT_SECRET,
    refresh_token: process.env.GMAIL_REFRESH_TOKEN,
    grant_type: "refresh_token",
  });
  const response = await fetch(TOKEN_URL, { method: "POST", body: body });
  const data = await response.json();
  if (!response.ok) {
    // "invalid_grant" thường là refresh token đã bị thu hồi / hết hạn → phải lấy token mới
    const error = new Error("Không lấy được access token Gmail");
    error.detail = data.error + " " + (data.error_description || "");
    throw error;
  }

  cachedToken = data.access_token;
  // Trừ hao 1 phút để không dùng token sắp hết hạn
  cachedTokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000;
  return cachedToken;
}

// Tiêu đề / tên có dấu tiếng Việt phải mã hoá theo chuẩn email: =?UTF-8?B?...?=
function encodeHeader(text) {
  return "=?UTF-8?B?" + Buffer.from(text, "utf8").toString("base64") + "?=";
}

// Bỏ ký tự xuống dòng trong giá trị header, chống chèn thêm header lạ vào email
function cleanHeaderValue(text) {
  return String(text).replace(/[\r\n]+/g, " ").trim();
}

// Nội dung dài → base64, cắt mỗi dòng 76 ký tự theo chuẩn MIME
function toBase64Lines(text) {
  const base64 = Buffer.from(text, "utf8").toString("base64");
  const lines = [];
  for (let i = 0; i < base64.length; i = i + 76) {
    lines.push(base64.slice(i, i + 76));
  }
  return lines.join("\r\n");
}

// Dựng email dạng MIME: 1 bản chữ thường + 1 bản HTML (ứng dụng mail tự chọn bản hiện được).
// Bản HTML chính là mẫu đẹp trong emailTemplates.js, gửi nguyên vẹn.
function buildMimeMessage(to, subject, html, text, replyTo) {
  let fromName = "SaiGon Stay";
  if (process.env.MAIL_FROM_NAME) {
    fromName = process.env.MAIL_FROM_NAME;
  }
  const boundary = "saigonstay_" + crypto.randomBytes(12).toString("hex");

  const headers = [
    "From: " + encodeHeader(cleanHeaderValue(fromName)) + " <" + cleanHeaderValue(process.env.GMAIL_SENDER) + ">",
    "To: " + cleanHeaderValue(to),
    "Subject: " + encodeHeader(cleanHeaderValue(subject)),
    "MIME-Version: 1.0",
    "Content-Type: multipart/alternative; boundary=\"" + boundary + "\"",
  ];
  if (replyTo) {
    headers.push("Reply-To: " + cleanHeaderValue(replyTo));
  }

  const parts = [
    "--" + boundary,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    toBase64Lines(text),
    "--" + boundary,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    toBase64Lines(html),
    "--" + boundary + "--",
    "",
  ];

  return headers.join("\r\n") + "\r\n\r\n" + parts.join("\r\n");
}

// Gửi 1 email qua Gmail API. Lỗi thì ném Error (có .detail để ghi log, không chứa token).
export async function sendGmail(to, subject, html, text, replyTo) {
  const token = await getAccessToken();
  const mime = buildMimeMessage(to, subject, html, text, replyTo);

  const response = await fetch(SEND_URL, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    // Gmail API nhận cả email dạng base64url trong trường "raw"
    body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") }),
  });

  if (!response.ok) {
    let detail = "";
    try {
      const data = await response.json();
      detail = JSON.stringify(data.error);
    } catch {
      detail = "";
    }
    // Token bị từ chối thì lần sau xin token mới
    if (response.status === 401) {
      cachedToken = null;
    }
    const error = new Error("Gmail API lỗi " + response.status);
    error.detail = detail;
    throw error;
  }
}
