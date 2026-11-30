import mongoose from "mongoose";

// Nhật ký thao tác trong trang admin: ai sửa gì, lúc nào.
// Lưu sẵn tên + email người làm, để user bị xoá / đổi tên thì nhật ký cũ vẫn đọc được.
const changeSchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    from: { type: mongoose.Schema.Types.Mixed },
    to: { type: mongoose.Schema.Types.Mixed },
  },
  { _id: false },
);

const activityLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    userName: { type: String, default: "" },
    userEmail: { type: String, default: "" },
    // create | update | delete | images | invite | password_email | import
    action: { type: String, required: true },
    // building | room | user | inquiry | import
    target: { type: String, required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId },
    // Tên dễ đọc của đối tượng lúc đó, vd "Phòng 101 · 89/6 Cách Mạng Tháng Tám, Quận 1"
    label: { type: String, default: "" },
    changes: { type: [changeSchema], default: [] },
    // Ghi chú thêm, vd "Gắn 12 ảnh cho 4 phòng: 101, 201, 301, 401"
    note: { type: String, default: "" },
    // TTL index: MongoDB tự xoá nhật ký cũ hơn 1 năm để DB không phình mãi
    createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 365 } },
  },
  { versionKey: false },
);

// Trang Nhật ký lọc theo đối tượng / người làm, luôn xếp mới nhất trước
activityLogSchema.index({ targetId: 1, createdAt: -1 });
activityLogSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model("ActivityLog", activityLogSchema);
