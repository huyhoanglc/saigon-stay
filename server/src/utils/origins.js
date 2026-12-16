// Danh sách domain frontend được phép gọi API và được dùng làm địa chỉ quay về sau khi đăng nhập Google/Zalo.
// localhost:5173 = web khách, localhost:5174 = web admin (lúc dev).
// Production khai báo trong CLIENT_URL, nhiều domain cách nhau bằng dấu phẩy.
export function getAllowedOrigins() {
  const origins = ["http://localhost:5173", "http://localhost:5174"];

  if (process.env.CLIENT_URL) {
    const urls = process.env.CLIENT_URL.split(",");
    for (const url of urls) {
      const trimmed = url.trim();
      if (trimmed !== "") {
        origins.push(trimmed);
      }
    }
  }

  return origins;
}

export function isAllowedOrigin(origin) {
  return getAllowedOrigins().includes(origin);
}

// Domain mặc định khi không biết quay về đâu: domain đầu tiên trong CLIENT_URL
export function getDefaultOrigin() {
  const origins = getAllowedOrigins();
  if (origins.length > 2) {
    return origins[2];
  }
  return origins[0];
}

// Domain web khách dùng cho link gửi ra ngoài (email, sitemap).
// PUBLIC_SITE_URL không đặt thì lấy domain đầu tiên trong CLIENT_URL. Bỏ dấu "/" ở cuối.
export function getPublicSiteUrl() {
  let base = process.env.PUBLIC_SITE_URL;
  if (!base) {
    base = getDefaultOrigin();
  }
  return base.replace(/\/+$/, "");
}

// Domain web admin: domain bắt đầu bằng "admin." trong CLIENT_URL, không có thì lấy web admin lúc dev
export function getAdminSiteUrl() {
  const admin = getAllowedOrigins().find((origin) => /^https?:\/\/admin\./.test(origin));
  return (admin || "http://localhost:5174").replace(/\/+$/, "");
}
