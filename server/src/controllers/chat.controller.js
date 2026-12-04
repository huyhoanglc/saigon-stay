import mongoose from "mongoose";
import Room from "../models/Room.js";
import {
  BUILDING_FIELDS,
  DETAIL_BUILDING_FIELDS,
  buildRoomFilter,
  loadRoomAreas,
} from "./room.controller.js";
import { GeminiError, isGeminiConfigured } from "../utils/gemini.js";
import { generateJsonWithUsage } from "../utils/aiUsage.js";
import { getAiSettings } from "../utils/aiSettings.js";
import { notifyAiProblem } from "../utils/aiAlert.js";
import {
  MAX_ROOM_CARDS,
  buildChatPrompt,
  buildChatSchema,
  roomSummary,
  sanitizeChatAnswer,
  toRoomCard,
  validateChatMessages,
} from "../utils/chat.js";

// Danh sách khu vực đang có phòng, giữ 10 phút (đỡ chạy aggregate mỗi tin nhắn)
const AREA_CACHE_MS = 10 * 60 * 1000;
let areaCache = { list: [], loadedAt: 0 };

// [{ area, count }] khu vực đang có phòng
async function getAreaList() {
  if (Date.now() - areaCache.loadedAt < AREA_CACHE_MS && areaCache.list.length > 0) {
    return areaCache.list;
  }
  const list = await loadRoomAreas();
  areaCache = { list: list, loadedAt: Date.now() };
  return list;
}

// Phòng nhân viên đang mở (khi mở chat ở trang chi tiết phòng) → tóm tắt cho AI. Không có / ẩn thì null.
// Chỉ populate các trường công khai của tòa (DETAIL_BUILDING_FIELDS), giống GET /api/rooms/:id
async function loadCurrentRoom(roomId) {
  if (typeof roomId !== "string" || !mongoose.isValidObjectId(roomId)) {
    return null;
  }
  const room = await Room.findById(roomId).populate("building", DETAIL_BUILDING_FIELDS);
  if (!room || room.status === "hidden" || !room.building) {
    return null;
  }
  return roomSummary(room);
}

// POST /api/chat (chỉ nhân viên: sale / editor / admin, xem routes/chat.routes.js)
// body: { messages: [{ role: "user" | "assistant", text }], roomId?, language? ("vi" | "en") }
// Lịch sử chat chỉ lưu trên trình duyệt; server không lưu gì.
// Trả { intent, reply, filters, rooms: [thẻ phòng], total }
export async function chat(req, res) {
  let body = {};
  if (req.body && typeof req.body === "object") {
    body = req.body;
  }

  const checked = validateChatMessages(body.messages);
  if (checked.error) {
    return res.status(400).json({ code: checked.error, message: "Nội dung trò chuyện không hợp lệ" });
  }

  if (!isGeminiConfigured()) {
    return res.status(503).json({ code: "AI_NOT_CONFIGURED", message: "Chưa cấu hình GEMINI_API_KEY" });
  }

  // Admin tắt trợ lý ở tab "Quản lý AI"
  const settings = await getAiSettings();
  if (!settings.chatEnabled) {
    return res.status(503).json({ code: "AI_DISABLED", message: "Trợ lý AI đang tắt" });
  }

  let language = "vi";
  if (body.language === "en") {
    language = "en";
  }

  const areaList = await getAreaList();
  const areas = [];
  for (const item of areaList) {
    areas.push(item.area);
  }
  const currentRoom = await loadCurrentRoom(body.roomId);

  let raw;
  try {
    raw = await generateJsonWithUsage(
      "chat",
      buildChatPrompt(checked.messages, areaList, currentRoom, language),
      buildChatSchema(areas),
    );
  } catch (err) {
    if (err instanceof GeminiError) {
      if (err.kind === "quota" || err.kind === "auth" || err.kind === "location") {
        // Không chờ gửi mail xong mới trả lời
        notifyAiProblem(err.kind);
      } else {
        console.error("Gemini (chat): " + err.message);
      }
      return res.status(503).json({ code: "AI_UNAVAILABLE", message: "Trợ lý AI đang tạm nghỉ" });
    }
    throw err;
  }

  const answer = sanitizeChatAnswer(raw, areas);

  // Khách muốn tìm phòng: lấy phòng THẬT trong DB theo bộ lọc AI đọc được (AI không tự liệt kê phòng)
  let cards = [];
  let total = 0;
  if (answer.intent === "search") {
    const result = await buildRoomFilter(answer.filters);
    if (!result.error) {
      const rooms = await Room.find(result.filter)
        .populate("building", BUILDING_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .limit(MAX_ROOM_CARDS);
      total = await Room.countDocuments(result.filter);
      for (const room of rooms) {
        cards.push(toRoomCard(room));
      }
    }
  }

  res.json({
    intent: answer.intent,
    reply: answer.reply,
    filters: answer.filters,
    rooms: cards,
    total: total,
  });
}
