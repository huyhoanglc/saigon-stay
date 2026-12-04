// Gọi Google Gemini qua REST (Interactions API), không dùng thư viện.
// Tài liệu: https://ai.google.dev/gemini-api/docs/structured-output và .../api-reference/interactions-api
// Biến môi trường:
//   GEMINI_API_KEY  (bắt buộc để bật) key tạo ở Google AI Studio. Không có thì tính năng AI tự tắt.
//   GEMINI_MODEL    (không bắt buộc) mặc định "gemini-3.5-flash-lite": rẻ, nhanh, có free tier.
//   GEMINI_PROXY_URL + GEMINI_PROXY_SECRET (không bắt buộc) gọi Gemini qua trạm trung chuyển trên Vercel
//                   (client/api/gemini-proxy.js, chạy ở Mỹ). Cần trên Render: Gemini từ chối request từ
//                   Singapore ("User location is not supported"). Không đặt thì gọi thẳng Google (chạy ở máy VN).
// Hạn mức free tính THEO PROJECT (không theo key), reset lúc 0 giờ giờ Thái Bình Dương (≈ 14-15 giờ VN).

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
// Phiên bản API cố định: Google đổi phiên bản thì code này vẫn chạy như lúc viết
const API_REVISION = "2026-05-20";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const TIMEOUT_MS = 10000;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 700;

// Lỗi tạm thời phía Google (500 lỗi nội bộ, 503 quá tải): đáng thử lại. 429 hết hạn mức thì không (thử lại vô ích)
export function isRetryableStatus(status) {
  return status === 500 || status === 503;
}

export class GeminiError extends Error {
  // kind: "quota" (hết hạn mức) | "auth" (key sai / bị thu hồi)
  //     | "location" (Google không cho dùng từ nơi đặt server, cần proxy) | "other"
  constructor(kind, message, status) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export function isGeminiConfigured() {
  if (process.env.GEMINI_API_KEY) {
    return true;
  }
  return false;
}

export function getGeminiModel() {
  if (process.env.GEMINI_MODEL) {
    return process.env.GEMINI_MODEL;
  }
  return DEFAULT_MODEL;
}

// Mã HTTP + nội dung lỗi → loại lỗi.
// 429 = hết hạn mức (RESOURCE_EXHAUSTED). Key sai thì Google trả 400 kèm reason "API_KEY_INVALID"
// (đã thử thật), key bị thu hồi / không có quyền thì 401 / 403.
export function classifyGeminiStatus(status, detail) {
  let text = "";
  if (typeof detail === "string") {
    text = detail;
  }
  if (status === 429 || text.includes("RESOURCE_EXHAUSTED")) {
    return "quota";
  }
  if (status === 401 || status === 403 || text.includes("API_KEY_INVALID") || text.includes("API_KEY_EXPIRED")) {
    return "auth";
  }
  // Gọi thẳng từ Render (Singapore) Google trả 400 + câu này (đã gặp thật 04/12/2026)
  if (text.includes("User location is not supported")) {
    return "location";
  }
  return "other";
}

// Gọi thẳng Google, hay qua proxy trên Vercel (khi có GEMINI_PROXY_URL). Trả { url, headers }
export function getGeminiTarget() {
  const headers = {
    "Content-Type": "application/json",
    "x-goog-api-key": process.env.GEMINI_API_KEY,
    "Api-Revision": API_REVISION,
  };
  if (process.env.GEMINI_PROXY_URL) {
    headers["x-proxy-secret"] = process.env.GEMINI_PROXY_SECRET || "";
    return { url: process.env.GEMINI_PROXY_URL, headers: headers };
  }
  return { url: ENDPOINT, headers: headers };
}

// Lấy chữ AI trả lời trong response của Interactions API:
// steps[] (type "model_output") → content[] (type "text") → text. Lấy khối chữ cuối cùng.
// Không có thì trả null.
export function extractInteractionText(body) {
  if (!body || !Array.isArray(body.steps)) {
    return null;
  }
  let text = null;
  for (const step of body.steps) {
    if (step.type !== "model_output" || !Array.isArray(step.content)) {
      continue;
    }
    for (const part of step.content) {
      if (part.type === "text" && typeof part.text === "string") {
        text = part.text;
      }
    }
  }
  return text;
}

// Gửi câu hỏi, bắt AI trả về JSON đúng schema (JSON Schema). Trả object đã parse.
// Lỗi thì ném GeminiError để nơi gọi biết là hết hạn mức, key hỏng hay lỗi khác.
export async function generateJson(prompt, schema) {
  if (!isGeminiConfigured()) {
    throw new GeminiError("auth", "Chưa có GEMINI_API_KEY", 0);
  }

  const target = getGeminiTarget();
  const requestBody = JSON.stringify({
    model: getGeminiModel(),
    input: prompt,
    response_format: { type: "text", mime_type: "application/json", schema: schema },
  });

  // Google hay trả 503 "high demand" (model quá tải tạm thời, gói miễn phí gặp nhiều): thử lại 1 lần sau 0,7 giây
  let response;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      response = await fetch(target.url, {
        method: "POST",
        headers: target.headers,
        body: requestBody,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new GeminiError("other", "Không gọi được Gemini: " + err.message, 0);
    }
    if (!isRetryableStatus(response.status) || attempt === MAX_ATTEMPTS) {
      break;
    }
    console.warn("Gemini bận (" + response.status + "), thử lại lần " + (attempt + 1));
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }

  if (!response.ok) {
    // Ghi log lời nhắn của Google để dò lỗi trên Render (không chứa key)
    let detail = "";
    try {
      detail = (await response.text()).slice(0, 500);
    } catch {
      detail = "";
    }
    console.error("Gemini lỗi " + response.status + ": " + detail);
    throw new GeminiError(classifyGeminiStatus(response.status, detail), "Gemini trả lỗi " + response.status, response.status);
  }

  const body = await response.json();
  if (body.status && body.status !== "completed") {
    throw new GeminiError("other", "Gemini chưa trả lời xong (status " + body.status + ")", 200);
  }

  const text = extractInteractionText(body);
  if (text === null) {
    throw new GeminiError("other", "Không đọc được câu trả lời của Gemini", 200);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new GeminiError("other", "Gemini trả về không phải JSON", 200);
  }
}
