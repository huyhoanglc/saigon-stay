import mongoose from "mongoose";

// Hình dạng 1 khu vực để vẽ lên bản đồ công khai: ranh giới quận / phường, hoặc cả tuyến đường.
// Lấy từ Nominatim (OpenStreetMap) 1 lần rồi lưu lại, lần sau không phải tra nữa.
const geoShapeSchema = new mongoose.Schema(
  {
    // area: quận cũ (Quận 3, Bình Thạnh...) | ward: phường mới | street: tuyến đường
    kind: { type: String, enum: ["area", "ward", "street"], required: true },
    // Khoá tìm kiếm, vd "ward|Phường Nhiêu Lộc" hoặc "street|Lê Văn Sỹ|Phường Nhiêu Lộc|Quận 3"
    key: { type: String, required: true, unique: true },
    // GeoJSON: Polygon / MultiPolygon (quận, phường) hoặc MultiLineString (đường)
    geometry: { type: mongoose.Schema.Types.Mixed },
    // Khung bao [nam, bắc, tây, đông] để canh bản đồ
    bbox: { type: [Number], default: undefined },
    found: { type: Boolean, default: false },
    fetchedAt: { type: Date, default: Date.now },
    // Cách lấy hình dạng đã dùng (xem SHAPE_VERSION trong utils/geoShapes.js)
    version: { type: Number, default: 0 },
  },
  { versionKey: false },
);

export default mongoose.model("GeoShape", geoShapeSchema);
