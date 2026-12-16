import mongoose from "mongoose";

const newBuildingSchema = new mongoose.Schema(
  { houseNumber: String, street: String, area: String },
  { _id: false },
);

// 1 đề xuất sửa dữ liệu mà bot Zalo đọc được từ tin nhắn, chờ người dùng "ok".
const zaloBotProposalSchema = new mongoose.Schema(
  {
    chatId: { type: String, required: true },
    number: { type: Number, required: true },
    // pending: chờ ok | applied: đã ghi | cancelled: đã bỏ | undone: đã hoàn tác
    state: { type: String, enum: ["pending", "applied", "cancelled", "undone"], default: "pending" },
    text: { type: String, required: true },
    // Link ảnh của Zalo gửi kèm căn này, "ok" mới tải về rồi đưa lên Cloudinary
    photos: { type: [String], default: [] },
    // Tòa đã có, hoặc địa chỉ tòa mới sẽ tạo khi "ok"
    building: { type: mongoose.Schema.Types.ObjectId, ref: "Building" },
    newBuilding: newBuildingSchema,
    similar: { type: [String], default: [] },
    address: { type: String, default: "" },
    // Kế hoạch từ buildPlan. Lưu dạng chuỗi JSON vì có khoá chứa dấu chấm ("fees.water")
    plan: { type: String, required: true },
    // Những gì đã tạo, để hoàn tác
    createdRooms: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    createdBuilding: { type: mongoose.Schema.Types.ObjectId },
    // TTL index: MongoDB tự xoá sau 90 ngày
    createdAt: { type: Date, default: Date.now, expires: 90 * 24 * 60 * 60 },
  },
  { versionKey: false },
);

zaloBotProposalSchema.index({ chatId: 1, number: -1 }, { unique: true });

export default mongoose.model("ZaloBotProposal", zaloBotProposalSchema);
