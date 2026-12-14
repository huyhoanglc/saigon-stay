import jwt from "jsonwebtoken";

const ACCESS_TOKEN_MINUTES = 15;
const REFRESH_TOKEN_DAYS = 7;
// App điện thoại: refresh token sống lâu hơn để người dùng không bị đăng xuất mỗi tuần
// (token lưu trong Keychain / Keystore của máy, an toàn hơn cookie trình duyệt)
const MOBILE_REFRESH_TOKEN_DAYS = 30;

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

// Refresh token chỉ cần gửi tới /api/auth, không cần đi kèm mọi request
const REFRESH_COOKIE_PATH = "/api/auth";

export function getCookieOptions() {
  let secure = false;
  if (process.env.NODE_ENV === "production") {
    secure = true;
  }

  return {
    httpOnly: true, // JavaScript trên trình duyệt không đọc được → khó bị lấy cắp qua XSS
    secure: secure, // production chạy HTTPS thì chỉ gửi cookie qua HTTPS
    sameSite: "lax",
  };
}

export function createAccessToken(user) {
  const payload = {
    sub: String(user._id),
    role: user.role,
    version: user.tokenVersion,
  };
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_MINUTES * 60,
  });
}

// days: số ngày sống của refresh token, không truyền thì dùng mức của web (7 ngày)
export function createRefreshToken(user, days) {
  let lifetimeDays = REFRESH_TOKEN_DAYS;
  if (days) {
    lifetimeDays = days;
  }
  const payload = {
    sub: String(user._id),
    version: user.tokenVersion,
  };
  return jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
    expiresIn: lifetimeDays * 24 * 60 * 60,
  });
}

// ===== App điện thoại =====
// App gửi header "X-Client: mobile". Web không gửi header này nên vẫn dùng cookie như cũ.
export function isMobileClient(req) {
  return req.get("X-Client") === "mobile";
}

// Token trong header "Authorization: Bearer <token>" (app gửi kèm mọi request). Không có thì null.
export function readBearerToken(req) {
  const header = req.get("Authorization");
  if (header && header.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    if (token !== "") {
      return token;
    }
  }
  return null;
}

// Cấp phiên đăng nhập sau khi đăng nhập / đăng ký / đổi mật khẩu...
//   web: đặt cookie httpOnly, body giữ nguyên
//   app: không đặt cookie, gắn accessToken + refreshToken vào body để app tự lưu
// Trả về chính body (đã thêm token nếu là app) để controller gửi đi.
export function issueSession(req, res, user, body) {
  if (isMobileClient(req)) {
    body.accessToken = createAccessToken(user);
    body.refreshToken = createRefreshToken(user, MOBILE_REFRESH_TOKEN_DAYS);
    body.accessTokenExpiresIn = ACCESS_TOKEN_MINUTES * 60;
    return body;
  }
  setAuthCookies(res, user);
  return body;
}

// Domain chung cho cookie đăng nhập, vd ".saigonstay.huyhoanggia.id.vn".
// Có giá trị này thì web khách (saigonstay.huyhoanggia.id.vn) và web admin (admin.saigonstay.huyhoanggia.id.vn)
// dùng chung 1 phiên: đăng nhập bên này, sang bên kia không phải đăng nhập lại.
// Để trống (lúc dev) thì cookie chỉ thuộc về host hiện tại, localhost khác cổng vẫn dùng chung.
//
// Request tới từ localhost thì BỎ QUA COOKIE_DOMAIN: trình duyệt từ chối cookie có domain
// ".saigonstay..." khi đang ở localhost, đăng nhập (mật khẩu hay Google) xong vẫn như chưa đăng nhập.
// Nhờ vậy chép nguyên .env của production về máy vẫn đăng nhập được.
function getCookieDomain(res) {
  const domain = process.env.COOKIE_DOMAIN;
  if (!domain) {
    return "";
  }
  const hostname = res.req.hostname;
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return "";
  }
  return domain;
}

function getAuthCookieOptions(res) {
  const options = getCookieOptions();
  const domain = getCookieDomain(res);
  if (domain !== "") {
    options.domain = domain;
  }
  return options;
}

// Xoá cookie cũ kiểu chỉ thuộc 1 host (đặt trước khi có COOKIE_DOMAIN),
// nếu không trình duyệt sẽ gửi kèm cả 2 bản và server có thể đọc nhầm bản cũ.
function clearHostOnlyCookies(res) {
  if (getCookieDomain(res) === "") {
    return;
  }
  const options = getCookieOptions();
  res.clearCookie(ACCESS_COOKIE, { ...options, path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...options, path: REFRESH_COOKIE_PATH });
}

export function setAuthCookies(res, user) {
  clearHostOnlyCookies(res);
  const options = getAuthCookieOptions(res);

  res.cookie(ACCESS_COOKIE, createAccessToken(user), {
    ...options,
    path: "/",
    maxAge: ACCESS_TOKEN_MINUTES * 60 * 1000,
  });

  res.cookie(REFRESH_COOKIE, createRefreshToken(user), {
    ...options,
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res) {
  clearHostOnlyCookies(res);
  const options = getAuthCookieOptions(res);

  res.clearCookie(ACCESS_COOKIE, { ...options, path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...options, path: REFRESH_COOKIE_PATH });
}

// Trả về payload nếu token hợp lệ, trả về null nếu sai hoặc hết hạn
export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_ACCESS_SECRET);
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  } catch {
    return null;
  }
}
