import mongoose from "mongoose";

// Công tắc bật / tắt AI, admin đổi ở tab "Quản lý AI" của web admin (có hiệu lực ngay, không cần deploy).
// Chỉ có 1 bản ghi (key "main").
const aiSettingsSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  // AI đọc câu ở ô tìm nhanh (tắt thì ô tìm kiếm vẫn chạy bằng quy tắc)
  searchEnabled: { type: Boolean, default: true },
  // Trợ lý AI trong khung chat của nhân viên
  chatEnabled: { type: Boolean, default: true },
});

export default mongoose.model("AiSettings", aiSettingsSchema);
