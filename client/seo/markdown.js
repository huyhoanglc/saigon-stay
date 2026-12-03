// Trả bản Markdown của trang khi request có "Accept: text/markdown" (chuẩn acceptmarkdown.com).
// AI agent đọc Markdown dễ và rẻ hơn nhiều so với HTML của app React.
// Được gọi từ middleware.js (Vercel). Lúc dev (Vite) không chạy middleware.
import vi from "../src/i18n/locales/vi.json" with { type: "json" };
import { API_URL, SITE_URL, absoluteUrl } from "./site.js";
import { blocksToMarkdown } from "./render.js";
import { ADMIN_PATH, ROOM_PATH, findAppRoute, findPage } from "./pages.js";

// Đọc header Accept, ví dụ "text/markdown;q=0.9, text/html" → [{ type, q }]
export function parseAccept(header) {
  const result = [];
  if (!header) {
    return result;
  }

  for (const part of header.split(",")) {
    const pieces = part.split(";");
    const type = pieces[0].trim().toLowerCase();
    if (type === "") {
      continue;
    }

    let q = 1;
    for (let i = 1; i < pieces.length; i++) {
      const param = pieces[i].trim().toLowerCase();
      if (param.startsWith("q=")) {
        const value = Number(param.slice(2));
        if (!Number.isNaN(value)) {
          q = value;
        }
      }
    }
    result.push({ type: type, q: q });
  }

  return result;
}

// Có muốn Markdown không: phải ghi rõ text/markdown (không tính */*),
// và không được ưu tiên text/html hơn.
export function wantsMarkdown(header) {
  let markdownQ = 0;
  let htmlQ = 0;

  for (const entry of parseAccept(header)) {
    if (entry.type === "text/markdown" || entry.type === "text/x-markdown") {
      if (entry.q > markdownQ) {
        markdownQ = entry.q;
      }
    } else if (entry.type === "text/html") {
      if (entry.q > htmlQ) {
        htmlQ = entry.q;
      }
    }
  }

  return markdownQ > 0 && markdownQ >= htmlQ;
}

// "/about/" → "/about" (riêng "/" giữ nguyên)
export function normalizePath(pathname) {
  let path = pathname;
  while (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  return path;
}

// Đường dẫn tới file (có đuôi: /llms.txt, /favicon.svg...) thì để Vercel trả file như bình thường
function isFilePath(path) {
  const lastSegment = path.slice(path.lastIndexOf("/") + 1);
  return lastSegment.includes(".");
}

// Dòng cuối mọi bản Markdown: chỉ agent tới các tài liệu máy đọc được
const AGENT_FOOTER =
  "---\n\n" +
  "Dành cho AI agent: [llms.txt](" + SITE_URL + "/llms.txt) · [Sitemap](" + SITE_URL + "/sitemap.xml)" +
  " · API JSON danh sách căn hộ: " + SITE_URL + "/api/v1/rooms (tài liệu: " + SITE_URL + "/docs)\n";

function markdownResponse(body, status) {
  return new Response(body + "\n" + AGENT_FOOTER, {
    status: status,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      // Cùng 1 URL trả HTML hoặc Markdown tuỳ header Accept → bộ nhớ đệm phải tách theo Accept
      Vary: "Accept",
      "Cache-Control": "public, max-age=300",
    },
  });
}

function notFoundMarkdown(path) {
  const body =
    "# 404 – Không tìm thấy trang\n\n" +
    "Đường dẫn `" + path + "` không tồn tại trên SaiGon Stay (" + SITE_URL + ").\n" +
    "The path `" + path + "` does not exist on SaiGon Stay.\n\n" +
    "- [Trang chủ / Home](" + SITE_URL + "/)\n" +
    "- [Sitemap](" + SITE_URL + "/sitemap.xml)\n" +
    "- [llms.txt](" + SITE_URL + "/llms.txt)\n";
  return markdownResponse(body, 404);
}

function formatVnd(value) {
  return new Intl.NumberFormat("vi-VN").format(value) + " đ";
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

// Markdown cho 1 phòng. Chỉ đọc các trường công khai được liệt kê ở đây
// (API công khai vốn đã không trả số nhà / liên hệ / hoa hồng, nhưng vẫn không dùng nguyên object).
export function roomToMarkdown(room) {
  let layoutLabel = "";
  if (room.layout && vi.layout[room.layout]) {
    layoutLabel = vi.layout[room.layout];
  }

  let street = "";
  let ward = "";
  let area = "";
  let buildingName = "";
  if (room.building && typeof room.building === "object") {
    buildingName = room.building.name || "";
    if (room.building.address) {
      street = room.building.address.street || "";
      ward = room.building.address.ward || "";
      area = room.building.address.area || "";
    }
  }

  let title = room.title;
  if (!title) {
    title = "Căn hộ " + layoutLabel;
    if (street !== "") {
      title = title + " đường " + street;
    }
  }

  const lines = [];
  lines.push("# " + title);
  lines.push("");

  if (typeof room.price === "number") {
    lines.push("- Giá thuê: " + formatVnd(room.price) + " / tháng");
  }
  if (layoutLabel !== "") {
    lines.push("- Loại phòng: " + layoutLabel);
  }
  if (typeof room.size === "number") {
    lines.push("- Diện tích: " + room.size + " m²");
  }
  if (typeof room.floor === "number") {
    lines.push("- Tầng: " + room.floor);
  }
  if (typeof room.maxOccupants === "number") {
    lines.push("- Số người ở tối đa: " + room.maxOccupants);
  }
  if (typeof room.depositMonths === "number") {
    lines.push("- Tiền cọc: " + room.depositMonths + " tháng tiền thuê");
  }
  if (typeof room.minLeaseMonths === "number") {
    lines.push("- Hợp đồng tối thiểu: " + room.minLeaseMonths + " tháng");
  }

  const place = [];
  for (const part of [street, ward, area]) {
    if (part !== "") {
      place.push(part);
    }
  }
  if (place.length > 0) {
    lines.push("- Khu vực: " + place.join(", ") + ", TP. Hồ Chí Minh (không công khai số nhà)");
  }
  if (buildingName !== "") {
    lines.push("- Tòa nhà: " + buildingName);
  }

  let status = "Đã cho thuê";
  if (room.status === "available") {
    status = "Còn trống";
  } else if (room.status === "upcoming") {
    status = "Sắp trống";
    const from = formatDate(room.availableFrom);
    if (room.availableFrom && from !== "") {
      status = status + " (từ " + from + ")";
    }
  }
  lines.push("- Tình trạng: " + status);

  if (room.description) {
    lines.push("");
    lines.push(String(room.description).trim());
  }

  lines.push("");
  lines.push(
    "Xem ảnh và gửi yêu cầu tư vấn (họ tên + số điện thoại) tại: " + SITE_URL + "/rooms/" + room._id,
  );
  lines.push("Dữ liệu JSON: " + SITE_URL + "/api/v1/rooms/" + room._id);

  return lines.join("\n") + "\n";
}

// Lấy phòng từ API công khai. Trả { found, room } hoặc { error: true }.
// Render gói free có thể đang "ngủ" nên chờ tối đa 15 giây.
export async function fetchRoomFromApi(id) {
  try {
    const response = await fetch(API_URL + "/api/rooms/" + id, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 404 || response.status === 400) {
      return { found: false };
    }
    if (!response.ok) {
      return { error: true };
    }
    const room = await response.json();
    return { found: true, room: room };
  } catch {
    return { error: true };
  }
}

// Trả Response Markdown, hoặc null nếu request không cần Markdown (để Vercel trả HTML / file như cũ).
// fetchRoom được truyền vào để test không phải gọi API thật.
export async function buildMarkdownResponse(request, fetchRoom) {
  if (!wantsMarkdown(request.headers.get("accept"))) {
    return null;
  }

  const url = new URL(request.url);
  const path = normalizePath(url.pathname);
  // /.well-known/* là file chuẩn (vd api-catalog), không có đuôi nhưng vẫn phải trả nguyên file
  if (path.startsWith("/api/") || path.startsWith("/.well-known/") || isFilePath(path)) {
    return null;
  }

  const page = findPage(path);
  if (page) {
    return markdownResponse(blocksToMarkdown(page.blocks), 200);
  }

  const roomMatch = path.match(ROOM_PATH);
  if (roomMatch) {
    const result = await fetchRoom(roomMatch[1]);
    if (result.error) {
      const body =
        "# Tạm thời không tải được căn hộ\n\n" +
        "Máy chủ dữ liệu đang khởi động hoặc gặp lỗi. Vui lòng thử lại sau ít phút: " +
        absoluteUrl(path) + "\n";
      const response = markdownResponse(body, 503);
      response.headers.set("Retry-After", "60");
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    if (!result.found) {
      return notFoundMarkdown(path);
    }
    return markdownResponse(roomToMarkdown(result.room), 200);
  }

  const appRoute = findAppRoute(path);
  if (appRoute || ADMIN_PATH.test(path)) {
    let title = "SaiGon Stay";
    if (appRoute) {
      title = appRoute.title;
    }
    const body =
      "# " + title + "\n\n" +
      "Trang này là màn hình tương tác của SaiGon Stay (form, dữ liệu lưu trên trình duyệt), cần mở bằng trình duyệt: " +
      absoluteUrl(path) + "\n";
    return markdownResponse(body, 200);
  }

  return notFoundMarkdown(path);
}

