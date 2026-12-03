// Vercel Routing Middleware: chạy trước mọi request tới web khách (trừ /api, /assets và /.well-known).
// Request có "Accept: text/markdown" (AI agent) → trả bản Markdown của trang, kể cả 404.
// Còn lại → cho đi tiếp, Vercel trả HTML / file như bình thường.
// Không cần cài thư viện: chỉ dùng Request / Response chuẩn của web.
import { buildMarkdownResponse, fetchRoomFromApi } from "./seo/markdown.js";

export const config = {
  matcher: "/((?!api/|assets/|\\.well-known/).*)",
};

export default async function middleware(request) {
  const markdown = await buildMarkdownResponse(request, fetchRoomFromApi);
  if (markdown) {
    return markdown;
  }

  // Header này báo Vercel "cho request đi tiếp" (giống hàm next() của @vercel/functions)
  return new Response(null, { headers: { "x-middleware-next": "1" } });
}
