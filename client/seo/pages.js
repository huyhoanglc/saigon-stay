// Nội dung "dựng sẵn" của các trang công khai, dùng cho AI crawler / công cụ tìm kiếm không chạy JavaScript.
// - vitePlugin.js: lúc build, chèn nội dung này vào HTML của từng trang (trong <div id="root">).
// - markdown.js: trả bản Markdown khi request có "Accept: text/markdown".
// Chữ lấy từ vi.json (cùng key với trang React) nên sửa bản dịch là HTML tĩnh tự cập nhật theo.
//
// Mỗi trang là danh sách "block":
//   { type: "h1" | "h2" | "p", text }
//   { type: "list", items: [chuỗi] }
//   { type: "links", items: [{ href, label }] }
import vi from "../src/i18n/locales/vi.json" with { type: "json" };
import { AREAS, LAYOUTS } from "../src/utils/constants.js";
import { ABOUT_SECTIONS, CONTACT_SECTIONS, PRIVACY_SECTIONS } from "../src/utils/infoPages.js";
import { ORGANIZATION } from "./site.js";
import { buildDocsBlocks } from "./docs.js";

// Ngày sửa nội dung gần nhất, dùng cho <lastmod> trong sitemap. Sửa nội dung trang nào thì đổi ngày trang đó.
const UPDATED = "2026-12-03";

// Bỏ số thứ tự ở đầu tiêu đề mục: "2. Cách thuê căn hộ" → "Cách thuê căn hộ"
function stripNumber(title) {
  return title.replace(/^\d+\.\s*/, "");
}

// Mô tả ngắn cho thẻ meta description: lấy câu đầu tiên
function firstSentence(text) {
  const end = text.indexOf(". ");
  if (end === -1) {
    return text;
  }
  return text.slice(0, end + 1);
}

// Các mục kiểu { title, items } trong bản dịch → h2 + danh sách
function sectionBlocks(group, keys) {
  const blocks = [];
  for (const key of keys) {
    const section = group.sections[key];
    blocks.push({ type: "h2", text: section.title });
    blocks.push({ type: "list", items: section.items });
  }
  return blocks;
}

// Link cuối mỗi trang, giúp crawler đi tiếp sang các trang khác
const MORE_LINKS = {
  type: "links",
  items: [
    { href: "/", label: "Tất cả căn hộ dịch vụ" },
    { href: "/map", label: vi.map.title },
    { href: "/about", label: vi.footer.about },
    { href: "/contact", label: vi.footer.contact },
    { href: "/privacy", label: vi.footer.privacy },
    { href: "/docs", label: vi.footer.api },
  ],
};

function layoutLabels() {
  const labels = [];
  for (const layout of LAYOUTS) {
    labels.push(vi.layout[layout]);
  }
  return labels;
}

const HOME_PAGE = {
  path: "/",
  file: "index.html",
  title: "SaiGon Stay - Căn hộ dịch vụ tại TP. Hồ Chí Minh",
  description:
    "Căn hộ dịch vụ đầy đủ nội thất tại TP. Hồ Chí Minh: studio, duplex, 1-2 phòng ngủ. Ở đâu cũng như nhà.",
  schemaType: "WebPage",
  keywords: ORGANIZATION.keywords,
  lastmod: UPDATED,
  blocks: [
    { type: "h1", text: "SaiGon Stay – Căn hộ dịch vụ tại TP. Hồ Chí Minh" },
    { type: "p", text: ORGANIZATION.description },
    {
      type: "p",
      text:
        "Mỗi căn hộ dịch vụ trên SaiGon Stay ghi rõ giá thuê theo tháng, tiền cọc, thời hạn hợp đồng tối thiểu, diện tích, " +
        "các khoản phí dịch vụ và tiện ích của tòa nhà. Bạn có thể lọc theo khu vực, loại phòng và khoảng giá, " +
        "xem căn hộ trên bản đồ, lưu căn hộ đang quan tâm và gửi yêu cầu tư vấn để nhân viên liên hệ, hẹn lịch xem phòng.",
    },
    { type: "h2", text: "Loại căn hộ" },
    { type: "list", items: layoutLabels() },
    { type: "h2", text: "Khu vực" },
    { type: "list", items: AREAS },
    { type: "h2", text: stripNumber(vi.about.sections.how.title) },
    { type: "list", items: vi.about.sections.how.items },
    { type: "h2", text: "Tìm hiểu thêm" },
    MORE_LINKS,
  ],
};

const ABOUT_PAGE = {
  path: "/about",
  file: "prerender/about.html",
  title: vi.about.title,
  description: firstSentence(vi.about.intro),
  schemaType: "AboutPage",
  lastmod: UPDATED,
  blocks: [
    { type: "h1", text: vi.about.title },
    { type: "p", text: vi.about.intro },
    ...sectionBlocks(vi.about, ABOUT_SECTIONS),
    { type: "h2", text: "Tìm hiểu thêm" },
    MORE_LINKS,
  ],
};

const CONTACT_PAGE = {
  path: "/contact",
  file: "prerender/contact.html",
  title: vi.contact.title,
  description: firstSentence(vi.contact.intro),
  schemaType: "ContactPage",
  lastmod: UPDATED,
  blocks: [
    { type: "h1", text: vi.contact.title },
    { type: "p", text: vi.contact.intro },
    ...sectionBlocks(vi.contact, CONTACT_SECTIONS),
    { type: "h2", text: "Tìm hiểu thêm" },
    MORE_LINKS,
  ],
};

const PRIVACY_PAGE = {
  path: "/privacy",
  file: "prerender/privacy.html",
  title: vi.privacy.title + " - SaiGon Stay",
  description: firstSentence(vi.privacy.intro),
  schemaType: "WebPage",
  lastmod: UPDATED,
  blocks: [
    { type: "h1", text: vi.privacy.title },
    { type: "p", text: vi.privacy.updated },
    { type: "p", text: vi.privacy.intro },
    ...sectionBlocks(vi.privacy, PRIVACY_SECTIONS),
    { type: "h2", text: "Tìm hiểu thêm" },
    MORE_LINKS,
  ],
};

const DELETE_ACCOUNT_PAGE = {
  path: "/delete-account",
  file: "prerender/delete-account.html",
  title: vi.deleteAccount.title,
  description: vi.deleteAccount.intro,
  schemaType: "WebPage",
  lastmod: UPDATED,
  blocks: [
    { type: "h1", text: vi.deleteAccount.title },
    { type: "p", text: vi.deleteAccount.intro },
    { type: "h2", text: vi.deleteAccount.stepsTitle },
    { type: "list", items: vi.deleteAccount.steps },
    { type: "h2", text: vi.deleteAccount.removedTitle },
    { type: "list", items: vi.deleteAccount.removed },
    { type: "h2", text: vi.deleteAccount.helpTitle },
    { type: "p", text: vi.deleteAccount.help },
    { type: "h2", text: "Tìm hiểu thêm" },
    MORE_LINKS,
  ],
};

// Tài liệu API: nội dung dựng từ đặc tả OpenAPI (docs.js), cùng nguồn với trang React DocsPage
const DOCS_PAGE = {
  path: "/docs",
  file: "prerender/docs.html",
  title: vi.docs.title,
  description: firstSentence(vi.docs.intro),
  schemaType: "TechArticle",
  lastmod: UPDATED,
  blocks: [...buildDocsBlocks(vi.docs), { type: "h2", text: "Tìm hiểu thêm" }, MORE_LINKS],
};

const MAP_PAGE = {
  path: "/map",
  file: "prerender/map.html",
  title: vi.map.title + " - SaiGon Stay",
  description:
    "Bản đồ căn hộ dịch vụ SaiGon Stay tại TP. Hồ Chí Minh, gom theo tuyến đường và phường.",
  schemaType: "WebPage",
  lastmod: UPDATED,
  blocks: [
    { type: "h1", text: vi.map.title },
    {
      type: "p",
      text:
        "Bản đồ hiển thị các căn hộ dịch vụ SaiGon Stay đang cho thuê tại TP. Hồ Chí Minh, gom theo tuyến đường và phường. " +
        vi.map.selectHint +
        " Có thể lọc theo khu vực, phường, tên đường, loại phòng và khoảng giá.",
    },
    { type: "p", text: vi.map.privacyNote },
    { type: "h2", text: "Tìm hiểu thêm" },
    MORE_LINKS,
  ],
};

// Các trang có nội dung dựng sẵn (và có trong sitemap.xml)
export const PAGES = [
  HOME_PAGE,
  ABOUT_PAGE,
  CONTACT_PAGE,
  PRIVACY_PAGE,
  DELETE_ACCOUNT_PAGE,
  MAP_PAGE,
  DOCS_PAGE,
];

// Các trang chỉ dùng được khi chạy JavaScript (form, dữ liệu riêng trên trình duyệt).
// Server trả "vỏ" React (prerender/app.html), Markdown chỉ có 1 dòng giải thích.
// Phải khớp với <Route> trong src/App.jsx và rewrites trong vercel.json (có test kiểm tra).
export const APP_ROUTES = [
  { path: "/favorites", title: vi.favorites.title },
  { path: "/jobs", title: vi.jobs.title },
  { path: "/login", title: vi.auth.loginTitle },
  { path: "/register", title: vi.auth.registerTitle },
  { path: "/forgot-password", title: vi.forgot.title },
  { path: "/reset-password", title: vi.reset.title },
  { path: "/profile", title: vi.profile.title },
];

// Trang chi tiết phòng: id là ObjectId của MongoDB (24 ký tự hex)
export const ROOM_PATH = /^\/rooms\/([0-9a-fA-F]{24})$/;

// /admin/* chỉ để chuyển sang web admin
export const ADMIN_PATH = /^\/admin(\/.*)?$/;

// Trang 404 (dist/404.html): Vercel tự trả trang này kèm status 404 cho đường dẫn không tồn tại
export const NOT_FOUND_PAGE = {
  path: "/404",
  file: "404.html",
  title: vi.notFound.title + " - SaiGon Stay",
  description: "Trang bạn tìm không tồn tại trên SaiGon Stay.",
  noindex: true,
  blocks: [
    { type: "h1", text: vi.notFound.title },
    {
      type: "p",
      text:
        "Đường dẫn này không tồn tại trên SaiGon Stay. Hãy xem danh sách trang trong sitemap, " +
        "hướng dẫn cho AI agent trong llms.txt, hoặc quay về trang chủ để tìm căn hộ dịch vụ.",
    },
    {
      type: "links",
      items: [
        { href: "/", label: vi.notFound.back },
        { href: "/sitemap.xml", label: "Sitemap" },
        { href: "/llms.txt", label: "llms.txt" },
      ],
    },
  ],
};

// Tìm trang dựng sẵn theo đường dẫn, không có thì trả null
export function findPage(path) {
  for (const page of PAGES) {
    if (page.path === path) {
      return page;
    }
  }
  return null;
}

// Tìm trang chỉ chạy bằng JavaScript theo đường dẫn, không có thì trả null
export function findAppRoute(path) {
  for (const route of APP_ROUTES) {
    if (route.path === path) {
      return route;
    }
  }
  return null;
}
