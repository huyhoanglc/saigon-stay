import Street from "../models/Street.js";
import { getShape } from "../utils/geoShapes.js";

const KINDS = ["area", "ward", "street"];

// Đọc 1 tham số query dạng chuỗi (gửi lặp 2 lần thành mảng thì bỏ qua)
function readQueryString(value) {
  if (typeof value === "string") {
    return value.trim();
  }
  return "";
}

function sendNotFound(res) {
  return res.status(404).json({ code: "SHAPE_NOT_FOUND", message: "Chưa có hình dạng khu vực này" });
}

// GET /api/geo/shape?kind=area&area=Quận 3
// GET /api/geo/shape?kind=ward&ward=Phường Nhiêu Lộc
// GET /api/geo/shape?kind=street&street=Lê Văn Sỹ&ward=Phường Nhiêu Lộc&area=Quận 3
// Ranh giới quận / phường hoặc hình dạng tuyến đường để vẽ trên bản đồ công khai.
// Chỉ nhận tên có trong dữ liệu của mình (collection Street), để người ngoài không mượn server
// gọi Nominatim với tên tuỳ ý.
export async function getGeoShape(req, res) {
  const kind = readQueryString(req.query.kind);
  if (!KINDS.includes(kind)) {
    return res.status(400).json({ code: "SHAPE_KIND_INVALID", message: "Loại khu vực không hợp lệ" });
  }

  const area = readQueryString(req.query.area);
  const ward = readQueryString(req.query.ward);
  const street = readQueryString(req.query.street);

  const known = {};
  let params;
  if (kind === "area") {
    if (area === "") {
      return sendNotFound(res);
    }
    known.area = area;
    params = { area: area };
  } else if (kind === "ward") {
    if (ward === "") {
      return sendNotFound(res);
    }
    known.ward = ward;
    params = { ward: ward };
  } else {
    // Đường phải kèm phường hoặc quận: tìm trên cả thành phố (đã gồm Bình Dương cũ sau sáp nhập)
    // sẽ lấy nhầm đường trùng tên ở nơi khác, vd Cách Mạng Tháng Tám ở Lái Thiêu
    if (street === "" || (ward === "" && area === "")) {
      return sendNotFound(res);
    }
    known.street = street;
    if (ward !== "") {
      known.ward = ward;
    }
    if (area !== "") {
      known.area = area;
    }
    params = { street: street, ward: ward, area: area };
  }

  const exists = await Street.exists(known);
  if (!exists) {
    return sendNotFound(res);
  }

  const shape = await getShape(kind, params);
  if (shape === null) {
    return sendNotFound(res);
  }

  // Ranh giới hầu như không đổi: cho trình duyệt lưu đệm 1 ngày
  res.set("Cache-Control", "public, max-age=86400");
  res.json(shape);
}
