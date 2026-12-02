import mongoose from "mongoose";
import Street from "../models/Street.js";
import { readNumber, isNumberInRange, readPaging, readString, escapeRegex } from "../utils/validate.js";
import { logActivity } from "../utils/activityLog.js";
import { requeueStreet } from "../utils/geocode.js";

const SOURCES = ["pending", "geocoded", "manual", "not_found"];

function sendInvalidId(res) {
  return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
}

function sendStreetNotFound(res) {
  return res.status(404).json({ code: "STREET_NOT_FOUND", message: "Không tìm thấy tuyến đường" });
}

function streetLabel(street) {
  const parts = [street.street];
  if (street.ward) {
    parts.push(street.ward);
  }
  parts.push(street.area);
  return parts.join(", ");
}

// GET /api/admin/streets
// Danh sách tuyến đường dùng cho bản đồ, để admin kiểm tra ghim đặt đúng chưa.
//   Query: q (tên đường / phường), source (pending | geocoded | manual | not_found), page, limit
export async function listStreets(req, res) {
  const paging = readPaging(req.query, 10, 50);

  const filter = {};
  const source = readString(req.query.source);
  if (source !== "") {
    if (!SOURCES.includes(source)) {
      return res.status(400).json({ code: "SOURCE_INVALID", message: "Trạng thái không hợp lệ" });
    }
    filter.source = source;
  }
  const keyword = readString(req.query.q);
  if (keyword !== "") {
    const pattern = new RegExp(escapeRegex(keyword), "i");
    filter.$or = [{ street: pattern }, { ward: pattern }, { area: pattern }];
  }

  const [items, total] = await Promise.all([
    Street.find(filter)
      .sort({ area: 1, street: 1, ward: 1 })
      .skip((paging.page - 1) * paging.limit)
      .limit(paging.limit),
    Street.countDocuments(filter),
  ]);

  res.json({
    items: items,
    total: total,
    page: paging.page,
    totalPages: Math.ceil(total / paging.limit),
  });
}

// PATCH /api/admin/streets/:id
// Admin tự đặt tọa độ ghim (khi tra tự động sai hoặc không ra). Body: { lat, lng }
export async function updateStreetLocation(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }
  let body = req.body;
  if (!body) {
    body = {};
  }

  const lat = readNumber(body.lat);
  const lng = readNumber(body.lng);
  if (lat === null || lng === null || !isNumberInRange(lat, -90, 90) || !isNumberInRange(lng, -180, 180)) {
    return res.status(400).json({ code: "LOCATION_INVALID", message: "Tọa độ không hợp lệ" });
  }

  const street = await Street.findById(id);
  if (!street) {
    return sendStreetNotFound(res);
  }

  let oldValue = "";
  if (street.location && street.location.coordinates) {
    oldValue = street.location.coordinates[1] + ", " + street.location.coordinates[0];
  }

  street.location = { type: "Point", coordinates: [lng, lat] };
  street.source = "manual";
  await street.save();

  await logActivity(req, {
    action: "update",
    target: "street",
    targetId: street._id,
    label: streetLabel(street),
    changes: [{ field: "location", from: oldValue, to: lat + ", " + lng }],
  });

  res.json(street);
}

// POST /api/admin/streets/:id/geocode
// Tra tọa độ lại tự động (bỏ tọa độ admin đã đặt tay)
export async function regeocodeStreet(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }
  const street = await Street.findById(id);
  if (!street) {
    return sendStreetNotFound(res);
  }

  street.source = "pending";
  await street.save();
  requeueStreet(street._id);

  await logActivity(req, {
    action: "update",
    target: "street",
    targetId: street._id,
    label: streetLabel(street),
    note: "Tra lại tọa độ tự động",
  });

  res.json(street);
}
