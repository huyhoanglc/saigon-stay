// Chuyển nội dung trang (danh sách block trong pages.js) thành HTML, Markdown và sitemap.xml.
import { absoluteUrl, buildJsonLd } from "./site.js";

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function blocksToHtml(blocks) {
  const parts = [];

  for (const block of blocks) {
    if (block.type === "h1" || block.type === "h2" || block.type === "p") {
      parts.push("<" + block.type + ">" + escapeHtml(block.text) + "</" + block.type + ">");
    } else if (block.type === "list") {
      const items = [];
      for (const item of block.items) {
        items.push("<li>" + escapeHtml(item) + "</li>");
      }
      parts.push("<ul>" + items.join("") + "</ul>");
    } else if (block.type === "links") {
      const items = [];
      for (const link of block.items) {
        items.push('<li><a href="' + escapeHtml(link.href) + '">' + escapeHtml(link.label) + "</a></li>");
      }
      parts.push("<ul>" + items.join("") + "</ul>");
    } else if (block.type === "code") {
      parts.push("<pre><code>" + escapeHtml(block.text) + "</code></pre>");
    } else {
      throw new Error("Không biết block loại: " + block.type);
    }
  }

  return parts.join("\n");
}

// Markdown dùng link đầy đủ (có domain) vì agent hay lưu nội dung tách khỏi trang gốc
export function blocksToMarkdown(blocks) {
  const parts = [];

  for (const block of blocks) {
    if (block.type === "h1") {
      parts.push("# " + block.text);
    } else if (block.type === "h2") {
      parts.push("## " + block.text);
    } else if (block.type === "p") {
      parts.push(block.text);
    } else if (block.type === "list") {
      const lines = [];
      for (const item of block.items) {
        lines.push("- " + item);
      }
      parts.push(lines.join("\n"));
    } else if (block.type === "links") {
      const lines = [];
      for (const link of block.items) {
        lines.push("- [" + link.label + "](" + absoluteUrl(link.href) + ")");
      }
      parts.push(lines.join("\n"));
    } else if (block.type === "code") {
      parts.push("```bash\n" + block.text + "\n```");
    } else {
      throw new Error("Không biết block loại: " + block.type);
    }
  }

  return parts.join("\n\n") + "\n";
}

// Thay đúng 1 chỗ trong HTML. Không tìm thấy thì báo lỗi luôn, để lúc build biết ngay
// khi ai đó sửa index.html làm mất chỗ cần thay (thay vì lặng lẽ tạo ra trang sai).
function replaceOnce(html, pattern, replacement) {
  let found = false;
  // Dùng hàm để ký tự "$" trong nội dung không bị hiểu là cú pháp đặc biệt của replace
  const result = html.replace(pattern, () => {
    found = true;
    return replacement;
  });
  if (!found) {
    throw new Error("Không tìm thấy trong index.html: " + pattern);
  }
  return result;
}

function metaPattern(attribute, name) {
  return new RegExp("<meta\\s+" + attribute + '="' + name + '"\\s+content="[^"]*"\\s*/?>');
}

// Tạo HTML của 1 trang từ index.html đã build: đổi title / mô tả / Open Graph,
// thêm canonical + JSON-LD, và chèn nội dung dựng sẵn vào <div id="root">.
// React (createRoot) sẽ thay nội dung này khi chạy, nên khách dùng trình duyệt vẫn thấy giao diện cũ.
export function buildPageHtml(template, page) {
  const url = absoluteUrl(page.path);
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);

  let html = template;
  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, "<title>" + title + "</title>");
  html = replaceOnce(
    html,
    metaPattern("name", "description"),
    '<meta name="description" content="' + description + '" />',
  );
  html = replaceOnce(html, metaPattern("property", "og:title"), '<meta property="og:title" content="' + title + '" />');
  html = replaceOnce(
    html,
    metaPattern("property", "og:description"),
    '<meta property="og:description" content="' + description + '" />',
  );

  const head = [];
  if (page.noindex) {
    // Trang 404: không có canonical / og:url / JSON-LD, và báo công cụ tìm kiếm đừng lưu
    head.push('<meta name="robots" content="noindex" />');
  } else {
    html = replaceOnce(html, metaPattern("property", "og:url"), '<meta property="og:url" content="' + url + '" />');
    head.push('<link rel="canonical" href="' + url + '" />');
    head.push('<link rel="alternate" type="text/markdown" href="' + url + '" />');
    if (page.keywords) {
      head.push('<meta name="keywords" content="' + escapeHtml(page.keywords.join(", ")) + '" />');
    }
    // Đổi "<" thành \u003c để chuỗi "</script>" trong nội dung không thể đóng thẻ script sớm
    const jsonLd = JSON.stringify(buildJsonLd(page)).replace(/</g, "\\u003c");
    head.push('<script type="application/ld+json">' + jsonLd + "</script>");
  }
  html = replaceOnce(html, "</head>", "  " + head.join("\n    ") + "\n  </head>");

  html = replaceOnce(
    html,
    '<div id="root"></div>',
    '<div id="root"><div id="static-content">\n' + blocksToHtml(page.blocks) + "\n</div></div>",
  );

  return html;
}

// sitemap.xml theo chuẩn sitemaps.org
export function buildSitemap(pages) {
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  for (const page of pages) {
    lines.push("  <url>");
    lines.push("    <loc>" + escapeHtml(absoluteUrl(page.path)) + "</loc>");
    lines.push("    <lastmod>" + page.lastmod + "</lastmod>");
    lines.push("  </url>");
  }
  lines.push("</urlset>");
  return lines.join("\n") + "\n";
}

