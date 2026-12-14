import mongoose from "mongoose";
import Room from "../models/Room.js";
import Street from "../models/Street.js";
import { buildRoomFilter } from "./room.controller.js";

// API CHỈ DÀNH CHO NHÂN VIÊN (sale, editor, admin). Route đã chặn bằng requireAuth + requireRole.
// Web khách vẫn lấy danh sách / chi tiết phòng ở API công khai như khách,
// rồi nếu là nhân viên thì gọi thêm các API này để lấy phần thông tin bị ẩn.

// Mỗi lần hỏi tối đa bao nhiêu phòng (1 trang danh sách tối đa 50 phòng)
const MAX_IDS = 60;

// Các trường ẩn của tòa mà nhân viên được xem.
// Ghi từng trường con của address, dấu "+" để lấy cả trường select: false.
const STAFF_BUILDING_FIELDS =
  "name +address.houseNumber address.street address.ward address.area +contact location";

// Tọa độ GeoJSON [kinh độ, vĩ độ] → { lat, lng }. Tòa chưa nhập tọa độ thì null.
function readLocation(building) {
  if (!building.location || !Array.isArray(building.location.coordinates)) {
    return null;
  }
  if (building.location.coordinates.length !== 2) {
    return null;
  }
  return { lng: building.location.coordinates[0], lat: building.location.coordinates[1] };
}

// Chỉ trả các trường liên hệ có giá trị, tránh trả cả object rỗng
function readContact(contact) {
  const result = {};
  if (!contact) {
    return result;
  }
  for (const key of ["ownerName", "ownerPhone", "managerName", "managerPhone"]) {
    if (contact[key]) {
      result[key] = contact[key];
    }
  }
  return result;
}

function readCommission(commission) {
  const result = {};
  if (!commission) {
    return result;
  }
  if (typeof commission.sixMonths === "number") {
    result.sixMonths = commission.sixMonths;
  }
  if (typeof commission.twelveMonths === "number") {
    result.twelveMonths = commission.twelveMonths;
  }
  return result;
}

// GET /api/staff/rooms/info?ids=id1,id2,...
// Thông tin nội bộ của nhiều phòng cùng lúc (để hiện trên thẻ phòng ở danh sách và trang chi tiết).
// Trả về { items: { [roomId]: { houseNumber, location, contact, commission } } }
export async function getStaffRoomInfo(req, res) {
  let idsText = "";
  if (typeof req.query.ids === "string") {
    idsText = req.query.ids;
  }

  const ids = [];
  for (const part of idsText.split(",")) {
    const id = part.trim();
    if (id === "") {
      continue;
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
    }
    if (!ids.includes(id)) {
      ids.push(id);
    }
  }
  if (ids.length > MAX_IDS) {
    return res.status(400).json({ code: "TOO_MANY_IDS", message: "Hỏi quá nhiều phòng một lần" });
  }

  const items = {};
  if (ids.length === 0) {
    return res.json({ items: items });
  }

  const rooms = await Room.find({ _id: { $in: ids } })
    .select("+commission building")
    .populate("building", STAFF_BUILDING_FIELDS);

  for (const room of rooms) {
    const building = room.building;
    // Tòa đã bị xoá thì bỏ qua phòng đó
    if (!building) {
      continue;
    }
    let houseNumber = "";
    if (building.address && building.address.houseNumber) {
      houseNumber = building.address.houseNumber;
    }
    items[String(room._id)] = {
      houseNumber: houseNumber,
      location: readLocation(building),
      contact: readContact(building.contact),
      commission: readCommission(room.commission),
    };
  }

  res.json({ items: items });
}

// GET /api/staff/rooms/map
// Giống /api/rooms/map nhưng mỗi ghim là 1 TÒA NHÀ, đặt ở tọa độ thật của tòa.
// Tòa chưa nhập tọa độ thì tạm đặt ở tọa độ tuyến đường (exact = false).
// Mỗi ghim có cùng các trường của ghim công khai (street, ward, area, lat, lng, count, minPrice)
// để trang bản đồ lọc phường / đường như cũ, thêm building, name, houseNumber, exact.
export async function getStaffRoomMap(req, res) {
  const query = {
    area: req.query.area,
    layout: req.query.layout,
    minPrice: req.query.minPrice,
    maxPrice: req.query.maxPrice,
    hot: req.query.hot,
    newOpening: req.query.newOpening,
  };
  const result = await buildRoomFilter(query);
  if (result.error) {
    return res.status(400).json(result.error);
  }

  // Đếm phòng theo tòa
  const groups = await Room.aggregate([
    { $match: result.filter },
    {
      $lookup: {
        from: "buildings",
        localField: "building",
        foreignField: "_id",
        as: "b",
        pipeline: [
          {
            $project: {
              name: 1,
              "address.houseNumber": 1,
              "address.street": 1,
              "address.ward": 1,
              "address.area": 1,
              location: 1,
            },
          },
        ],
      },
    },
    { $unwind: "$b" },
    {
      $group: {
        _id: "$b._id",
        building: { $first: "$b" },
        count: { $sum: 1 },
        minPrice: { $min: "$price" },
      },
    },
  ]);

  // Tọa độ tuyến đường, dùng cho tòa chưa có tọa độ
  const streets = await Street.find({ "location.coordinates": { $exists: true } }).select(
    "street ward area location",
  );
  const streetLocationByKey = new Map();
  for (const street of streets) {
    const key = street.street + "|" + street.ward + "|" + street.area;
    streetLocationByKey.set(key, street.location.coordinates);
  }

  const pins = [];
  let total = 0;
  let unmapped = 0;
  for (const group of groups) {
    total = total + group.count;
    const building = group.building;
    let ward = "";
    if (building.address.ward) {
      ward = building.address.ward;
    }

    let coordinates = null;
    let exact = false;
    const location = readLocation(building);
    if (location !== null) {
      coordinates = [location.lng, location.lat];
      exact = true;
    } else {
      const streetKey = building.address.street + "|" + ward + "|" + building.address.area;
      const streetCoordinates = streetLocationByKey.get(streetKey);
      if (streetCoordinates) {
        coordinates = streetCoordinates;
      }
    }

    if (coordinates === null) {
      unmapped = unmapped + group.count;
      continue;
    }

    let houseNumber = "";
    if (building.address.houseNumber) {
      houseNumber = building.address.houseNumber;
    }
    pins.push({
      building: String(building._id),
      name: building.name,
      houseNumber: houseNumber,
      street: building.address.street,
      ward: ward,
      area: building.address.area,
      lng: coordinates[0],
      lat: coordinates[1],
      exact: exact,
      count: group.count,
      minPrice: group.minPrice,
    });
  }

  res.json({ pins: pins, total: total, unmapped: unmapped });
}
