import mongoose from "mongoose";

// Lần gần nhất đã gửi email cảnh báo cho admin, theo từng loại (vd "gemini_quota", "gemini_auth").
// Lưu trong DB (không lưu RAM) để Render "ngủ" dậy không gửi lại email trùng.
const alertStateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  lastSentAt: { type: Date, required: true },
});

export default mongoose.model("AlertState", alertStateSchema);
