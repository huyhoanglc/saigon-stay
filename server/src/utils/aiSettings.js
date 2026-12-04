import AiSettings from "../models/AiSettings.js";

// Đọc công tắc AI. Giữ trong RAM 30 giây để không phải hỏi DB mỗi lần khách tìm kiếm.
const CACHE_MS = 30 * 1000;
let cache = null;
let loadedAt = 0;

function toSettings(doc) {
  const settings = { searchEnabled: true, chatEnabled: true };
  if (doc) {
    settings.searchEnabled = doc.searchEnabled !== false;
    settings.chatEnabled = doc.chatEnabled !== false;
  }
  return settings;
}

export async function getAiSettings() {
  if (cache && Date.now() - loadedAt < CACHE_MS) {
    return cache;
  }
  const doc = await AiSettings.findOne({ key: "main" }).lean();
  cache = toSettings(doc);
  loadedAt = Date.now();
  return cache;
}

// patch: { searchEnabled?, chatEnabled? } (đã kiểm tra ở controller). Trả cài đặt mới
export async function updateAiSettings(patch) {
  const doc = await AiSettings.findOneAndUpdate(
    { key: "main" },
    { $set: patch },
    { upsert: true, returnDocument: "after" },
  ).lean();
  cache = toSettings(doc);
  loadedAt = Date.now();
  return cache;
}
