// Test phần dành cho AI agent / công cụ tìm kiếm: HTML dựng sẵn, JSON-LD, sitemap, Markdown, 404.
// Chạy: npm test (dùng node:test có sẵn của Node, không cần cài thư viện).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import middleware from "../middleware.js";
import { PAGES, APP_ROUTES, NOT_FOUND_PAGE } from "../seo/pages.js";
import { buildPageHtml, buildSitemap, blocksToHtml } from "../seo/render.js";
import { buildMarkdownResponse, wantsMarkdown, roomToMarkdown } from "../seo/markdown.js";
import { SITE_URL } from "../seo/site.js";

const TEMPLATE = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ROOM_ID = "64b0000000000000000000aa";

// Lấy chữ thật trong 1 đoạn HTML (bỏ thẻ)
function textOf(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function staticContent(html) {
  const match = html.match(/<div id="static-content">([\s\S]*?)<\/div><\/div>/);
  assert.ok(match, "thiếu #static-content");
  return match[1];
}

function jsonLdOf(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, "thiếu JSON-LD");
  return JSON.parse(match[1]);
}

function request(path, accept) {
  const headers = {};
  if (accept) {
    headers.accept = accept;
  }
  return new Request(SITE_URL + path, { headers: headers });
}

const neverFetch = async () => {
  throw new Error("không được gọi API");
};

// ---------- HTML dựng sẵn ----------

test("mỗi trang công khai có ≥ 500 ký tự nội dung, đúng 1 thẻ h1, heading không nhảy cấp", () => {
  for (const page of PAGES) {
    const content = staticContent(buildPageHtml(TEMPLATE, page));
    const text = textOf(content);
    if (page.path !== "/map" && page.path !== "/delete-account") {
      assert.ok(text.length >= 500, page.path + " chỉ có " + text.length + " ký tự");
    }
    assert.equal(content.match(/<h1>/g).length, 1, page.path);
    assert.ok(!content.includes("<h3>"), page.path);
    assert.ok(content.indexOf("<h1>") < content.indexOf("<h2>"), page.path);
  }
});

test("trang chủ: title, canonical, og:url, keywords và JSON-LD Organization đầy đủ", () => {
  const html = buildPageHtml(TEMPLATE, PAGES[0]);
  assert.ok(html.includes('<link rel="canonical" href="' + SITE_URL + '/" />'));
  assert.ok(html.includes('<meta property="og:url" content="' + SITE_URL + '/" />'));
  assert.ok(html.includes('<meta property="og:image"'));
  assert.ok(html.includes('<meta property="og:type" content="website" />'));
  assert.ok(html.includes('<html lang="vi">'));
  assert.ok(html.includes('<meta name="keywords" content="căn hộ dịch vụ,'));
  assert.ok(html.includes('<link rel="alternate" type="text/markdown"'));
  assert.equal(html.match(/<title>/g).length, 1);
  assert.equal(html.match(/name="description"/g).length, 1);

  const jsonLd = jsonLdOf(html);
  assert.equal(jsonLd["@context"], "https://schema.org");
  const organization = jsonLd["@graph"].find((item) => item["@type"] === "Organization");
  assert.equal(organization.name, "SaiGon Stay");
  assert.equal(organization.url, SITE_URL + "/");
  assert.ok(organization.description.length > 50);
  assert.equal(organization.address["@type"], "PostalAddress");
  assert.equal(organization.address.addressCountry, "VN");
  assert.equal(organization.contactPoint["@type"], "ContactPoint");
  assert.equal(organization.contactPoint.contactType, "customer service");
  // Cụm từ sản phẩm (knowsAbout) phải thật sự có trên trang
  assert.ok(textOf(staticContent(html)).toLowerCase().includes(organization.knowsAbout[0]));
  const website = jsonLd["@graph"].find((item) => item["@type"] === "WebSite");
  assert.equal(website.url, SITE_URL + "/");
});

test("trang con có canonical riêng (không trỏ về trang chủ)", () => {
  for (const page of PAGES) {
    const html = buildPageHtml(TEMPLATE, page);
    assert.ok(html.includes('<link rel="canonical" href="' + SITE_URL + page.path + '" />'), page.path);
    assert.equal(html.match(/rel="canonical"/g).length, 1, page.path);
  }
});

test("trang 404: noindex, không canonical / JSON-LD, chỉ tới sitemap và llms.txt", () => {
  const html = buildPageHtml(TEMPLATE, NOT_FOUND_PAGE);
  assert.ok(html.includes('<meta name="robots" content="noindex" />'));
  assert.ok(!html.includes('rel="canonical"'));
  assert.ok(!html.includes("application/ld+json"));
  assert.ok(html.includes('href="/sitemap.xml"'));
  assert.ok(html.includes('href="/llms.txt"'));
});

test("nội dung được escape, ký tự $ không làm hỏng replace", () => {
  const html = blocksToHtml([{ type: "p", text: '<script>"x" & $& $1' }]);
  assert.equal(html, "<p>&lt;script&gt;&quot;x&quot; &amp; $&amp; $1</p>");

  const page = { ...PAGES[1], title: "Giá $& tốt", description: "a </script> b" };
  const out = buildPageHtml(TEMPLATE, page);
  assert.ok(out.includes("<title>Giá $&amp; tốt</title>"));
  // "</script>" trong JSON-LD bị đổi thành \u003c/script> nên không đóng thẻ script sớm
  assert.ok(out.includes("a \\u003c/script> b"));
  assert.equal(jsonLdOf(out)["@graph"][2].description, "a </script> b");
});

test("index.html bị sửa mất chỗ cần thay thì báo lỗi lúc build", () => {
  const broken = TEMPLATE.replace('<div id="root"></div>', '<div id="app"></div>');
  assert.throws(() => buildPageHtml(broken, PAGES[0]), /Không tìm thấy/);
});

test("index.html ẩn nội dung dựng sẵn khi có JavaScript (giao diện không đổi)", () => {
  // CSS / script để ở public/ (CSP không cho code nhúng trong index.html)
  assert.ok(TEMPLATE.includes('<link rel="stylesheet" href="/static-content.css" />'));
  assert.ok(TEMPLATE.includes('<script src="/boot.js"></script>'));
  const css = fs.readFileSync(new URL("../public/static-content.css", import.meta.url), "utf8");
  const boot = fs.readFileSync(new URL("../public/boot.js", import.meta.url), "utf8");
  assert.ok(css.includes("html.js #static-content { display: none; }"));
  assert.ok(boot.includes('document.documentElement.classList.add("js")'));
});

// ---------- sitemap.xml ----------

test("sitemap.xml đúng chuẩn sitemaps.org, có mọi trang công khai kèm lastmod", () => {
  const xml = buildSitemap(PAGES);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  for (const page of PAGES) {
    assert.ok(xml.includes("<loc>" + SITE_URL + page.path + "</loc>"), page.path);
  }
  assert.equal(xml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g).length, PAGES.length);
});

// ---------- Markdown (Accept: text/markdown) ----------

test("wantsMarkdown: chỉ khi ghi rõ text/markdown và không ưu tiên HTML hơn", () => {
  assert.equal(wantsMarkdown("text/markdown"), true);
  assert.equal(wantsMarkdown("text/markdown, text/html;q=0.9"), true);
  assert.equal(wantsMarkdown("text/html, text/markdown"), true);
  assert.equal(wantsMarkdown("text/html,application/xhtml+xml,*/*;q=0.8"), false);
  assert.equal(wantsMarkdown("text/html, text/markdown;q=0.5"), false);
  assert.equal(wantsMarkdown("text/markdown;q=0"), false);
  assert.equal(wantsMarkdown("*/*"), false);
  assert.equal(wantsMarkdown(null), false);
});

test("trang chủ trả Markdown với Content-Type text/markdown và Vary: Accept", async () => {
  const response = await middleware(request("/", "text/markdown"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
  assert.equal(response.headers.get("vary"), "Accept");
  const body = await response.text();
  assert.ok(body.startsWith("# SaiGon Stay"));
  assert.ok(body.includes(SITE_URL + "/llms.txt"));
  assert.ok(body.length > 500);
});

test("trình duyệt (Accept: text/html) vẫn nhận HTML như cũ", async () => {
  const browserAccept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
  for (const path of ["/", "/about", "/khong-ton-tai", "/rooms/" + ROOM_ID]) {
    const response = await middleware(request(path, browserAccept));
    assert.equal(response.headers.get("x-middleware-next"), "1", path);
    assert.equal(response.body, null, path);
  }
});

test("mọi trang công khai đều có bản Markdown, kể cả có dấu / ở cuối", async () => {
  for (const page of PAGES) {
    const response = await buildMarkdownResponse(request(page.path, "text/markdown"), neverFetch);
    assert.equal(response.status, 200, page.path);
  }
  const response = await buildMarkdownResponse(request("/about/", "text/markdown"), neverFetch);
  assert.equal(response.status, 200);
  assert.ok((await response.text()).startsWith("# Giới thiệu SaiGon Stay"));
});

test("đường dẫn không tồn tại: 404 + Markdown có giải thích và link sitemap / llms.txt", async () => {
  for (const path of ["/some-path-that-does-not-exist", "/rooms/abc", "/rooms"]) {
    const response = await middleware(request(path, "text/markdown"));
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
    assert.equal(response.headers.get("vary"), "Accept");
    const body = await response.text();
    assert.ok(body.includes("404"));
    assert.ok(body.includes(SITE_URL + "/sitemap.xml"));
    assert.ok(body.includes(SITE_URL + "/llms.txt"));
  }
});

test("file tĩnh và /api không bị middleware đụng tới", async () => {
  for (const path of ["/llms.txt", "/sitemap.xml", "/robots.txt", "/api/rooms"]) {
    const response = await buildMarkdownResponse(request(path, "text/markdown"), neverFetch);
    assert.equal(response, null, path);
  }
});

test("trang chỉ chạy bằng JavaScript (login, admin...) trả Markdown 200 ngắn", async () => {
  for (const path of ["/login", "/favorites", "/admin", "/admin/rooms"]) {
    const response = await buildMarkdownResponse(request(path, "text/markdown"), neverFetch);
    assert.equal(response.status, 200, path);
  }
});

test("chi tiết phòng: Markdown từ API công khai, 404 khi không có, 503 khi API lỗi", async () => {
  const room = {
    _id: ROOM_ID,
    title: "Studio ban công Quận 3",
    layout: "studio",
    size: 30,
    price: 8500000,
    status: "available",
    building: { name: "Tòa A", address: { street: "Võ Văn Tần", ward: "Phường Xuân Hòa", area: "Quận 3" } },
  };
  let calledWith = null;
  const found = await buildMarkdownResponse(request("/rooms/" + ROOM_ID, "text/markdown"), async (id) => {
    calledWith = id;
    return { found: true, room: room };
  });
  assert.equal(calledWith, ROOM_ID);
  assert.equal(found.status, 200);
  const body = await found.text();
  assert.ok(body.startsWith("# Studio ban công Quận 3"));
  assert.ok(body.includes("8.500.000 đ / tháng"));
  assert.ok(body.includes("Võ Văn Tần, Phường Xuân Hòa, Quận 3"));

  const missing = await buildMarkdownResponse(request("/rooms/" + ROOM_ID, "text/markdown"), async () => ({ found: false }));
  assert.equal(missing.status, 404);

  const down = await buildMarkdownResponse(request("/rooms/" + ROOM_ID, "text/markdown"), async () => ({ error: true }));
  assert.equal(down.status, 503);
  assert.equal(down.headers.get("retry-after"), "60");
});

test("Markdown phòng không bao giờ in số nhà / liên hệ / hoa hồng, kể cả khi dữ liệu lỡ có", () => {
  const markdown = roomToMarkdown({
    _id: ROOM_ID,
    layout: "1br",
    price: 9000000,
    status: "upcoming",
    availableFrom: "2026-12-20T00:00:00.000Z",
    commission: { sixMonths: "40", twelveMonths: "80" },
    building: {
      name: "Tòa B",
      contact: { phone: "0900000000" },
      address: { houseNumber: "123/4", street: "Lê Lợi", ward: "Phường Bến Thành", area: "Quận 1" },
    },
  });
  assert.ok(!markdown.includes("123/4"));
  assert.ok(!markdown.includes("0900000000"));
  assert.ok(!markdown.includes("commission"));
  assert.ok(markdown.includes("Sắp trống (từ 20/12/2026)"));
});

// ---------- Khớp giữa App.jsx, pages.js và vercel.json ----------

test("mọi <Route> trong App.jsx đều có rewrite trong vercel.json, và không còn rewrite bắt tất cả", () => {
  const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const vercel = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const sources = vercel.rewrites.map((rule) => rule.source);

  // Không còn { "source": "/(.*)" } (lý do mọi đường dẫn đều trả 200)
  assert.ok(!sources.includes("/(.*)"));

  const routePaths = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(routePaths.length > 10);
  for (const path of routePaths) {
    if (path === "*" || path === "/") {
      continue;
    }
    let expected = path;
    if (path === "/rooms/:id") {
      expected = "/rooms/:id([0-9a-fA-F]{24})";
    }
    if (path === "/admin/*") {
      expected = "/admin/:path*";
    }
    assert.ok(sources.includes(expected), "vercel.json thiếu rewrite cho " + path);
  }

  // Trang dựng sẵn rewrite về đúng file plugin tạo ra
  for (const page of PAGES) {
    if (page.path === "/") {
      continue;
    }
    const rule = vercel.rewrites.find((item) => item.source === page.path);
    assert.equal(rule.destination, "/" + page.file, page.path);
  }
  // Trang chỉ chạy JavaScript cũng phải có trong App.jsx
  for (const route of APP_ROUTES) {
    assert.ok(routePaths.includes(route.path), route.path);
  }
});

test("llms.txt đúng định dạng llmstxt.org và có mục When to use", () => {
  const text = fs.readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");
  const lines = text.split("\n");
  assert.ok(lines[0].startsWith("# SaiGon Stay"));
  assert.ok(text.includes("\n> "));
  assert.ok(text.includes("\n## When to use SaiGon Stay\n"));
  // Mỗi link trong danh sách có dạng "- [tên](url): ghi chú"
  for (const line of lines) {
    if (line.startsWith("- [")) {
      assert.match(line, /^- \[[^\]]+\]\(https:\/\/saigonstay\.huyhoanggia\.id\.vn[^)]*\)(: .+)?$/);
    }
  }
});

test("robots.txt khai báo sitemap", () => {
  const text = fs.readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
  assert.ok(text.includes("Sitemap: " + SITE_URL + "/sitemap.xml"));
});
