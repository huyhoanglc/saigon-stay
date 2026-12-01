import mongoose from "mongoose";

// Hoa hồng cho sale, tính bằng % tiền thuê 1 tháng, khác nhau theo thời hạn hợp đồng.
// Vd ghi "40-80": HĐ 6 tháng được 40%, HĐ 12 tháng được 80% tiền 1 tháng.
const commissionSchema = new mongoose.Schema(
  {
    sixMonths: { type: Number, min: 0 },
    twelveMonths: { type: Number, min: 0 },
  },
  { _id: false },
);

const roomSchema = new mongoose.Schema(
  {
    building: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Building",
      required: true,
    },

    code: { type: String, required: true, trim: true },
    title: { type: String, trim: true, maxlength: 150 },
    description: { type: String, default: "" },
    floor: { type: Number, min: 0 },

    // Không bắt buộc: phòng nhập từ Excel có thể chưa có dạng phòng, admin bổ sung sau.
    // Thiếu dạng phòng thì không cho hiện lên web (xem admin.room.controller.js).
    layout: {
      type: String,
      enum: ["studio", "duplex", "1br", "2br", "3br"],
    },
    separateKitchen: { type: Boolean, default: false },
    // Phòng nhập từ Excel chưa có diện tích, admin bổ sung trước khi cho hiện lên web
    size: { type: Number, min: 1 },
    maxOccupants: { type: Number, default: 2 },

    window: {
      type: String,
      enum: ["balcony", "outside", "hallway", "none"],
      default: "outside",
    },
    furniture: {
      type: String,
      enum: ["full", "basic", "empty"],
      default: "full",
    },
    privateWasher: { type: Boolean, default: false },

    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, min: 0 },
    depositMonths: { type: Number, default: 1 },
    minLeaseMonths: { type: Number, default: 6 },

    // Ẩn với khách (select: false), chỉ sale / admin lấy bằng .select("+commission")
    commission: { type: commissionSchema, select: false },

    status: {
      type: String,
      enum: ["available", "upcoming", "rented", "hidden"],
      default: "available",
    },
    availableFrom: Date,
    isHot: { type: Boolean, default: false },

    images: [String],

    // Cột "LINK HÌNH ẢNH" trong file rổ hàng (hiện đang ghi tên thư mục ảnh), chỉ admin xem
    imageRef: { type: String, select: false },
    // Link thư mục ảnh Google Drive của nhóm phòng (lấy từ link gắn trong ô "LINK HÌNH ẢNH" của Excel)
    imageLink: { type: String, select: false },
  },
  { timestamps: true },
);

roomSchema.index({ building: 1, code: 1 }, { unique: true });
roomSchema.index({ status: 1, price: 1 });

export default mongoose.model("Room", roomSchema);
