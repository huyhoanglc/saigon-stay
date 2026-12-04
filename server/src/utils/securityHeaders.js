// Header bảo mật cho mọi phản hồi của API. API chỉ trả JSON / XML (không có trang web, không chạy script),
// nên đặt chặt nhất: không cho tải gì (default-src 'none'), không cho nhúng vào iframe, không đoán kiểu file.
// Header cho 2 trang web (khách + admin) đặt trong vercel.json của từng app.
export const API_SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};

export function securityHeaders(req, res, next) {
  for (const name of Object.keys(API_SECURITY_HEADERS)) {
    res.set(name, API_SECURITY_HEADERS[name]);
  }
  next();
}
