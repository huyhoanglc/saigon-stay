import mongoose from "mongoose";

// Mỗi lần gọi Gemini ghi 1 dòng để thống kê ở tab "Quản lý AI".
// CHỈ lưu số đếm (tính năng, thành công hay lỗi gì, mất bao lâu), KHÔNG lưu nội dung câu hỏi / câu trả lời.
const aiUsageSchema = new mongoose.Schema({
  // search: ô tìm nhanh, chat: trợ lý nhân viên, test: nút "Thử kết nối" của admin
  feature: { type: String, enum: ["search", "chat", "test"], required: true },
  ok: { type: Boolean, required: true },
  // Loại lỗi khi ok = false: quota | auth | location | other
  kind: { type: String, default: "" },
  ms: { type: Number, default: 0 },
  // TTL index: MongoDB tự xoá sau 90 ngày
  createdAt: { type: Date, default: Date.now, expires: 90 * 24 * 60 * 60 },
});

aiUsageSchema.index({ feature: 1, createdAt: -1 });

export default mongoose.model("AiUsage", aiUsageSchema);
