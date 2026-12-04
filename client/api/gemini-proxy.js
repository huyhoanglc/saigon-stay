// Vercel Function: trạm trung chuyển (proxy) từ server Render tới Google Gemini.
// Vì sao cần: Render đặt ở Singapore, Gemini từ chối request từ đó
// ("User location is not supported for the API use"). Function này chạy ở Mỹ (regions trong vercel.json),
// nơi Gemini hỗ trợ. Server Render (utils/gemini.js) gọi tới đây thay vì gọi thẳng Google.
//
// An toàn:
// - Bắt buộc header x-proxy-secret đúng với biến GEMINI_PROXY_SECRET (đặt giống nhau trên Vercel và Render).
//   Sai / thiếu → 401, người ngoài không mượn được.
// - Chỉ chuyển tới ĐÚNG 1 địa chỉ của Gemini (không nhận địa chỉ tuỳ ý), chỉ nhận POST JSON ≤ 20 KB.
// - Key Gemini do Render gửi kèm (header x-goog-api-key), proxy không lưu, không ghi log.

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const MAX_BODY_BYTES = 20000;
const TIMEOUT_MS = 10000;

function jsonResponse(status, code, message) {
  return new Response(JSON.stringify({ code: code, message: message }), {
    status: status,
    headers: { "Content-Type": "application/json" },
  });
}

// So 2 chuỗi mất cùng thời gian dù sai ở ký tự nào (khó dò mật khẩu bằng cách đo thời gian)
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff = diff | (a.charCodeAt(i) ^ b.charCodeAt(i));
  }
  return diff === 0;
}

// Xử lý 1 request. secret: mật khẩu chung; fetchFn: hàm fetch (test truyền hàm giả)
export async function handleProxyRequest(request, secret, fetchFn) {
  if (!secret) {
    return jsonResponse(503, "PROXY_NOT_CONFIGURED", "Chưa đặt GEMINI_PROXY_SECRET");
  }
  if (!safeEqual(request.headers.get("x-proxy-secret"), secret)) {
    return jsonResponse(401, "PROXY_UNAUTHORIZED", "Sai mật khẩu proxy");
  }

  const apiKey = request.headers.get("x-goog-api-key");
  if (!apiKey) {
    return jsonResponse(400, "PROXY_MISSING_KEY", "Thiếu key Gemini");
  }

  const body = await request.text();
  if (body.length === 0 || body.length > MAX_BODY_BYTES) {
    return jsonResponse(400, "PROXY_BODY_INVALID", "Nội dung gửi lên không hợp lệ");
  }

  const headers = { "Content-Type": "application/json", "x-goog-api-key": apiKey };
  const revision = request.headers.get("api-revision");
  if (revision) {
    headers["Api-Revision"] = revision;
  }

  let upstream;
  try {
    upstream = await fetchFn(GEMINI_URL, {
      method: "POST",
      headers: headers,
      body: body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return jsonResponse(502, "PROXY_UPSTREAM_FAILED", "Không gọi được Gemini");
  }

  // Trả nguyên mã + nội dung của Google để server Render phân loại lỗi như khi gọi thẳng
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(request) {
  return handleProxyRequest(request, process.env.GEMINI_PROXY_SECRET, fetch);
}

export async function GET() {
  return jsonResponse(405, "METHOD_NOT_ALLOWED", "Chỉ nhận POST");
}
