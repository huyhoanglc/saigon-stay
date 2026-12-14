// Test header bảo mật (vercel.json của web khách + web admin) và việc không còn code nhúng trong HTML
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PAGES, NOT_FOUND_PAGE } from "../seo/pages.js";
import { buildPageHtml } from "../seo/render.js";

const TEMPLATE = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

function readHeaders(path) {
  const config = JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
  const rule = config.headers.find((item) => item.source === "/(.*)");
  const result = {};
  for (const header of rule.headers) {
    result[header.key] = header.value;
  }
  return result;
}

// "img-src 'self' data:" → { "img-src": ["'self'", "data:"] }
function parseCsp(value) {
  const result = {};
  for (const part of value.split(";")) {
    const words = part.trim().split(/\s+/);
    if (words[0]) {
      result[words[0]] = words.slice(1);
    }
  }
  return result;
}

for (const app of [
  { name: "web khách", path: "../vercel.json", extraImg: "https://*.tile.openstreetmap.org", extraImg2: "https://*.basemaps.cartocdn.com" },
  { name: "web admin", path: "../../admin/vercel.json", extraImg: "https://drive.google.com" },
]) {
  test(app.name + ": đủ header bảo mật", () => {
    const headers = readHeaders(app.path);
    assert.equal(headers["X-Content-Type-Options"], "nosniff");
    assert.equal(headers["X-Frame-Options"], "DENY");
    assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.ok(headers["Permissions-Policy"].includes("camera=()"));
    assert.equal(headers["Cross-Origin-Opener-Policy"], "same-origin");
  });

  test(app.name + ": CSP chặt (không unsafe-inline / unsafe-eval) nhưng đủ nguồn web cần", () => {
    const csp = parseCsp(readHeaders(app.path)["Content-Security-Policy"]);
    assert.deepEqual(csp["default-src"], ["'self'"]);
    assert.deepEqual(csp["script-src"], ["'self'"]);
    assert.deepEqual(csp["style-src"], ["'self'"]);
    assert.deepEqual(csp["object-src"], ["'none'"]);
    assert.deepEqual(csp["frame-ancestors"], ["'none'"]);
    // Ảnh phòng / avatar (Cloudinary), avatar Google, avatar Zalo, xem trước ảnh vừa chọn (blob:)
    for (const source of ["https://res.cloudinary.com", "https://*.googleusercontent.com", "https://*.zadn.vn", "blob:", app.extraImg, app.extraImg2 || app.extraImg]) {
      assert.ok(csp["img-src"].includes(source), "img-src thiếu " + source);
    }
    // Upload ảnh thẳng lên Cloudinary
    assert.ok(csp["connect-src"].includes("https://api.cloudinary.com"));
    const all = JSON.stringify(csp);
    assert.ok(!all.includes("unsafe-inline") && !all.includes("unsafe-eval"));
  });
}

// Vercel mặc định trả "Access-Control-Allow-Origin: *" cho mọi file tĩnh (ZAP báo mức Medium).
// Trang HTML, robots.txt, sitemap: chỉ cho chính domain (crawler đọc từ server, không cần CORS).
// File cho AI agent / công cụ API đọc (openapi.json, api-catalog, llms.txt) vẫn để * cho trang ở domain
// khác đọc được (đã đánh dấu chấp nhận trong .zap/rules.tsv). /api do server (CORS riêng) quyết định.
function findCorsRule(path) {
  const config = JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
  for (const rule of config.headers) {
    for (const header of rule.headers) {
      if (header.key === "Access-Control-Allow-Origin" && header.value !== "*") {
        return { pattern: new RegExp("^" + rule.source + "$"), value: header.value };
      }
    }
  }
  return null;
}

test("CORS: trang HTML chỉ cho chính domain, file cho máy đọc và /api không bị đụng tới", () => {
  const client = findCorsRule("../vercel.json");
  assert.equal(client.value, "https://saigonstay.huyhoanggia.id.vn");
  for (const path of ["/", "/map", "/rooms/6b090d0cf97f156e302aec4b", "/prerender/app.html", "/assets/index.js", "/robots.txt", "/sitemap.xml"]) {
    assert.ok(client.pattern.test(path), "thiếu " + path);
  }
  for (const path of ["/api/rooms", "/openapi.json", "/.well-known/api-catalog", "/llms.txt"]) {
    assert.ok(!client.pattern.test(path), "không được áp lên " + path);
  }

  const admin = findCorsRule("../../admin/vercel.json");
  assert.equal(admin.value, "https://admin.saigonstay.huyhoanggia.id.vn");
  assert.ok(admin.pattern.test("/rooms"));
  assert.ok(!admin.pattern.test("/api/auth/me"));
});

// Script được chạy: thẻ <script> không phải JSON-LD. Phải đều có src (không nhúng code) để CSP 'self' cho chạy
function inlineScripts(html) {
  const found = [];
  for (const match of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const attributes = match[1];
    if (attributes.includes("application/ld+json")) {
      continue;
    }
    if (!attributes.includes("src=") || match[2].trim() !== "") {
      found.push(match[0].slice(0, 80));
    }
  }
  return found;
}

test("index.html và mọi trang dựng sẵn không có script / style nhúng (CSP sẽ chặn)", () => {
  assert.deepEqual(inlineScripts(TEMPLATE), []);
  assert.ok(!/<style[\s>]/.test(TEMPLATE));
  for (const page of [...PAGES, NOT_FOUND_PAGE]) {
    const html = buildPageHtml(TEMPLATE, page);
    assert.deepEqual(inlineScripts(html), [], page.path);
    assert.ok(!/<style[\s>]/.test(html), page.path);
    assert.ok(!/\sstyle="/.test(html), page.path);
  }
  const admin = fs.readFileSync(new URL("../../admin/index.html", import.meta.url), "utf8");
  assert.deepEqual(inlineScripts(admin), []);
});
