import mongoose from "mongoose";

// Tin đang gom dở của 1 khung chat với bot Zalo (chưa gặp "===" / "xong").
// Lưu DB chứ không lưu RAM: server khởi động lại giữa chừng vẫn không mất tin.
const zaloBotChatSchema = new mongoose.Schema({
  chatId: { type: String, required: true, unique: true },
  lines: { type: [String], default: [] },
  // Link ảnh (của Zalo) đã gửi cho căn đang gom
  photos: { type: [String], default: [] },
  // id các tin gần đây, để Zalo gửi lại cùng 1 tin thì không xử lý 2 lần
  seenIds: { type: [String], default: [] },
  // Số thứ tự của đề xuất gần nhất (#1, #2...)
  lastNumber: { type: Number, default: 0 },
});

export default mongoose.model("ZaloBotChat", zaloBotChatSchema);
