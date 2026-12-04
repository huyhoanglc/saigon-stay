// Giới hạn số request cho API công khai (đọc danh sách phòng, bản đồ...), tự viết, không dùng thư viện.
// Đếm theo IP trong từng "cửa sổ" cố định (vd 60 giây), lưu trong RAM: server khởi động lại là đếm lại từ đầu.
//
// Mỗi response có header để agent tự giảm tốc độ trước khi bị chặn:
// - RateLimit-Policy / RateLimit: dạng mới của bản nháp IETF "RateLimit header fields for HTTP"
//   (draft-ietf-httpapi-ratelimit-headers): q = số request cho phép, w = độ dài cửa sổ (giây),
//   r = số request còn lại, t = số giây tới khi đếm lại.
// - RateLimit-Limit / RateLimit-Remaining / RateLimit-Reset: dạng cũ, nhiều công cụ vẫn đọc.
// Vượt giới hạn: 429 + Retry-After (RFC 9110) + { code: "RATE_LIMITED" }.

// IP thật của khách. Web khách gọi API qua rewrite của Vercel: Vercel ghi IP của khách vào
// x-forwarded-for, Render nối thêm IP của Vercel phía sau → lấy IP ĐẦU TIÊN.
// (Người gọi thẳng Render có thể tự ghi header này để né giới hạn, chấp nhận được vì đây chỉ là
// chống gọi quá nhiều, không phải bảo mật.)
export function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim() !== "") {
    const first = forwarded.split(",")[0].trim();
    if (first !== "") {
      return first;
    }
  }
  if (req.socket && req.socket.remoteAddress) {
    return req.socket.remoteAddress;
  }
  return "unknown";
}

// limit: số request tối đa mỗi cửa sổ, windowSeconds: độ dài cửa sổ.
// now: hàm trả thời gian hiện tại (ms), truyền vào để test không phải chờ thật.
// keyOf(req): đếm theo khoá nào (mặc định IP). Vd trợ lý AI đếm theo tài khoản: nhiều sale chung 1 IP văn phòng
export function createRateLimiter({ name, limit, windowSeconds, now, keyOf }) {
  const windowMs = windowSeconds * 1000;
  let getNow = now;
  if (!getNow) {
    getNow = Date.now;
  }
  // ip → { count, resetAt }
  const counters = new Map();
  let lastCleanup = getNow();

  // Thỉnh thoảng xoá các IP đã hết cửa sổ để Map không phình mãi
  function cleanup(current) {
    if (current - lastCleanup < windowMs) {
      return;
    }
    lastCleanup = current;
    for (const [ip, entry] of counters) {
      if (entry.resetAt <= current) {
        counters.delete(ip);
      }
    }
  }

  return function rateLimit(req, res, next) {
    const current = getNow();
    cleanup(current);

    let key;
    if (keyOf) {
      key = keyOf(req);
    } else {
      key = getClientIp(req);
    }
    let entry = counters.get(key);
    if (!entry || entry.resetAt <= current) {
      entry = { count: 0, resetAt: current + windowMs };
      counters.set(key, entry);
    }
    entry.count = entry.count + 1;

    let remaining = limit - entry.count;
    if (remaining < 0) {
      remaining = 0;
    }
    const resetSeconds = Math.max(Math.ceil((entry.resetAt - current) / 1000), 1);

    res.set("RateLimit-Policy", '"' + name + '";q=' + limit + ";w=" + windowSeconds);
    res.set("RateLimit", '"' + name + '";r=' + remaining + ";t=" + resetSeconds);
    res.set("RateLimit-Limit", String(limit));
    res.set("RateLimit-Remaining", String(remaining));
    res.set("RateLimit-Reset", String(resetSeconds));

    if (entry.count > limit) {
      res.set("Retry-After", String(resetSeconds));
      return res.status(429).json({
        code: "RATE_LIMITED",
        message: "Gửi quá nhiều yêu cầu, vui lòng thử lại sau " + resetSeconds + " giây",
      });
    }

    next();
  };
}
