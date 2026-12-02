import mongoose from "mongoose";

// 1 tuyến đường trong 1 phường, dùng để đặt ghim trên bản đồ công khai.
// Bản đồ KHÔNG dùng tọa độ thật của tòa nhà (lộ vị trí căn nhà), mà dồn mọi phòng
// trên cùng đường + phường vào 1 điểm của tuyến đường đó.
// Đường dài đi qua nhiều phường thì mỗi phường là 1 dòng riêng → nhiều ghim dọc theo đường.
const streetSchema = new mongoose.Schema(
  {
    street: { type: String, required: true },
    ward: { type: String, default: "" },
    area: { type: String, required: true },

    // Tọa độ ghim theo GeoJSON [kinh độ, vĩ độ]. Chưa tra được thì để trống.
    location: {
      type: { type: String, enum: ["Point"] },
      coordinates: { type: [Number], default: undefined },
    },

    // geocoded: tự tra bằng Nominatim, manual: admin tự đặt, not_found: tra không ra
    source: {
      type: String,
      enum: ["pending", "geocoded", "manual", "not_found"],
      default: "pending",
    },
    geocodedAt: Date,
    // Cách tra tọa độ đã dùng (xem GEOCODE_VERSION trong utils/geocode.js)
    version: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// Mỗi đường + phường + khu vực chỉ có 1 dòng
streetSchema.index({ street: 1, ward: 1, area: 1 }, { unique: true });

export default mongoose.model("Street", streetSchema);
