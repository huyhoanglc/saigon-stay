// Thông tin chung của website, dùng cho phần "đọc được bằng máy" (AI agent, công cụ tìm kiếm):
// HTML dựng sẵn lúc build (vitePlugin.js), Markdown (middleware.js), JSON-LD và sitemap.

export const SITE_URL = "https://saigonstay.huyhoanggia.id.vn";

// Backend trên Render. Phải khớp với địa chỉ trong vercel.json (rewrite /api/*).
export const API_URL = "https://saigon-stay-api.onrender.com";

// Thông tin doanh nghiệp cho JSON-LD (schema.org Organization).
// email / telephone để trống thì không đưa vào JSON-LD. Khi có email / số điện thoại công khai
// thật thì điền vào đây (và nhớ ghi cả lên trang Liên hệ), KHÔNG điền số giả.
export const ORGANIZATION = {
  name: "SaiGon Stay",
  slogan: "Ở đâu cũng như nhà",
  description:
    "SaiGon Stay cho thuê căn hộ dịch vụ đầy đủ nội thất tại TP. Hồ Chí Minh: studio, duplex, căn hộ 1 và 2 phòng ngủ. Xem giá, phí dịch vụ, tiện ích và gửi yêu cầu tư vấn miễn phí.",
  email: "",
  telephone: "",
  city: "Thành phố Hồ Chí Minh",
  country: "VN",
  // Cụm từ mô tả sản phẩm chính. Các cụm này cũng phải xuất hiện trên trang chủ.
  keywords: [
    "căn hộ dịch vụ",
    "cho thuê căn hộ dịch vụ TP. Hồ Chí Minh",
    "căn hộ studio",
    "căn hộ duplex",
    "căn hộ 1 phòng ngủ",
    "căn hộ 2 phòng ngủ",
  ],
};

// Đổi đường dẫn "/about" thành link đầy đủ "https://.../about"
export function absoluteUrl(path) {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  return SITE_URL + path;
}

// JSON-LD (schema.org) cho 1 trang: Organization + WebSite + trang hiện tại.
// Dùng @graph để các phần trỏ tới nhau bằng @id.
export function buildJsonLd(page) {
  const organizationId = SITE_URL + "/#organization";
  const websiteId = SITE_URL + "/#website";

  const contactPoint = {
    "@type": "ContactPoint",
    contactType: "customer service",
    url: SITE_URL + "/contact",
    areaServed: ORGANIZATION.country,
    availableLanguage: ["Vietnamese", "English"],
  };
  if (ORGANIZATION.email !== "") {
    contactPoint.email = ORGANIZATION.email;
  }
  if (ORGANIZATION.telephone !== "") {
    contactPoint.telephone = ORGANIZATION.telephone;
  }

  const organization = {
    "@type": "Organization",
    "@id": organizationId,
    name: ORGANIZATION.name,
    url: SITE_URL + "/",
    logo: SITE_URL + "/icon-512.png",
    image: SITE_URL + "/og-image.png",
    description: ORGANIZATION.description,
    slogan: ORGANIZATION.slogan,
    knowsAbout: ORGANIZATION.keywords,
    areaServed: { "@type": "City", name: ORGANIZATION.city },
    address: {
      "@type": "PostalAddress",
      addressLocality: ORGANIZATION.city,
      addressCountry: ORGANIZATION.country,
    },
    contactPoint: contactPoint,
  };

  const website = {
    "@type": "WebSite",
    "@id": websiteId,
    url: SITE_URL + "/",
    name: ORGANIZATION.name,
    inLanguage: "vi",
    publisher: { "@id": organizationId },
  };

  const pageUrl = absoluteUrl(page.path);
  const webPage = {
    "@type": page.schemaType,
    "@id": pageUrl + "#webpage",
    url: pageUrl,
    name: page.title,
    description: page.description,
    inLanguage: "vi",
    isPartOf: { "@id": websiteId },
    about: { "@id": organizationId },
  };

  return {
    "@context": "https://schema.org",
    "@graph": [organization, website, webPage],
  };
}
