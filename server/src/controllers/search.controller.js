import Building from "../models/Building.js";
import { GeminiError, isGeminiConfigured } from "../utils/gemini.js";
import { generateJsonWithUsage } from "../utils/aiUsage.js";
import { getAiSettings } from "../utils/aiSettings.js";
import { buildSearchPrompt, buildSearchSchema, sanitizeFilters } from "../utils/searchFilters.js";
import { notifyAiProblem } from "../utils/aiAlert.js";

const MAX_TEXT_LENGTH = 200;

// Bộ nhớ đệm câu đã hỏi (RAM): cùng 1 câu thì không gọi lại AI, đỡ tốn hạn mức miễn phí
const CACHE_LIMIT = 500;
const answerCache = new Map();

// Danh sách khu vực lấy từ dữ liệu thật (tòa nhà đang có), giữ 10 phút
const AREA_CACHE_MS = 10 * 60 * 1000;
let areaCache = { areas: [], loadedAt: 0 };

async function getKnownAreas() {
  if (Date.now() - areaCache.loadedAt < AREA_CACHE_MS && areaCache.areas.length > 0) {
    return areaCache.areas;
  }
  const areas = await Building.distinct("address.area");
  const cleaned = [];
  for (const area of areas) {
    if (typeof area === "string" && area.trim() !== "") {
      cleaned.push(area);
    }
  }
  cleaned.sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
  areaCache = { areas: cleaned, loadedAt: Date.now() };
  return cleaned;
}

function rememberAnswer(key, filters) {
  // Đầy thì bỏ câu cũ nhất (Map giữ thứ tự thêm vào)
  if (answerCache.size >= CACHE_LIMIT) {
    const oldestKey = answerCache.keys().next().value;
    answerCache.delete(oldestKey);
  }
  answerCache.set(key, filters);
}

// POST /api/search/parse  body: { text }
// Web khách chỉ gọi khi quy tắc trên trình duyệt không đọc được câu (xem client/src/utils/searchParser.js).
// Trả { filters: { area, layout, minPrice, maxPrice } }
export async function parseSearch(req, res) {
  let text = "";
  if (req.body && typeof req.body.text === "string") {
    text = req.body.text.trim();
  }
  if (text === "" || text.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({ code: "SEARCH_TEXT_INVALID", message: "Nội dung tìm kiếm không hợp lệ" });
  }

  if (!isGeminiConfigured()) {
    return res.status(503).json({ code: "AI_NOT_CONFIGURED", message: "Chưa cấu hình GEMINI_API_KEY" });
  }

  // Admin tắt AI ô tìm kiếm ở tab "Quản lý AI" → web tự quay về tìm bằng quy tắc
  const settings = await getAiSettings();
  if (!settings.searchEnabled) {
    return res.status(503).json({ code: "AI_DISABLED", message: "AI đang tắt" });
  }

  const cacheKey = text.toLowerCase();
  if (answerCache.has(cacheKey)) {
    return res.json({ filters: answerCache.get(cacheKey) });
  }

  const areas = await getKnownAreas();

  let raw;
  try {
    raw = await generateJsonWithUsage("search", buildSearchPrompt(text, areas), buildSearchSchema(areas));
  } catch (err) {
    if (err instanceof GeminiError) {
      if (err.kind === "quota" || err.kind === "auth" || err.kind === "location") {
        // Không chờ gửi mail xong mới trả lời khách
        notifyAiProblem(err.kind);
      } else {
        console.error("Gemini: " + err.message);
      }
      return res.status(503).json({ code: "AI_UNAVAILABLE", message: "Tìm kiếm thông minh đang tạm nghỉ" });
    }
    throw err;
  }

  const filters = sanitizeFilters(raw, areas);
  rememberAnswer(cacheKey, filters);
  res.json({ filters: filters });
}
