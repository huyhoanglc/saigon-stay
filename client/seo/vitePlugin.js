// Plugin Vite tự viết: sau khi build xong, tạo thêm các file cho AI crawler / công cụ tìm kiếm:
// - dist/index.html            trang chủ có nội dung dựng sẵn + canonical + JSON-LD
// - dist/prerender/<trang>.html các trang công khai khác (vercel.json rewrite /about → prerender/about.html...)
// - dist/prerender/app.html     "vỏ" React gốc cho các trang cần JavaScript (/rooms/:id, /login...)
// - dist/404.html               Vercel trả kèm status 404 cho đường dẫn không tồn tại
// - dist/sitemap.xml
// - dist/openapi.json           đặc tả OpenAPI của API công khai (seo/openapi.js)
import fs from "node:fs";
import path from "node:path";
import { NOT_FOUND_PAGE, PAGES } from "./pages.js";
import { buildPageHtml, buildSitemap } from "./render.js";
import { OPENAPI } from "./openapi.js";

function writeFile(outDir, fileName, content) {
  const filePath = path.join(outDir, fileName);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

export default function seoPages() {
  let outDir = "";

  return {
    name: "saigon-stay-seo-pages",
    // Chỉ chạy khi build, lúc dev không cần
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      // Đọc index.html Vite vừa build (đã có link tới file JS / CSS) làm khuôn cho mọi trang
      const template = fs.readFileSync(path.join(outDir, "index.html"), "utf8");

      writeFile(outDir, "prerender/app.html", template);
      for (const page of PAGES) {
        writeFile(outDir, page.file, buildPageHtml(template, page));
      }
      writeFile(outDir, NOT_FOUND_PAGE.file, buildPageHtml(template, NOT_FOUND_PAGE));
      writeFile(outDir, "sitemap.xml", buildSitemap(PAGES));
      writeFile(outDir, "openapi.json", JSON.stringify(OPENAPI, null, 2) + "\n");
    },
  };
}
