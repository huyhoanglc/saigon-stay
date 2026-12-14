import mongoose from "mongoose";
import Room from "../models/Room.js";
import Building from "../models/Building.js";
import Street from "../models/Street.js";
import { getPublicGroupKey } from "../utils/roomGroup.js";

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: -1 },
};

export const BUILDING_FIELDS =
  "name address.street address.ward address.area roadType hasElevator hasFireSafety petAllowed isNewOpening fees";

// Trang chi tiết phòng cần nhiều thông tin tòa hơn danh sách, nhưng vẫn chỉ là thông tin công khai.
// Ghi từng trường con của address (không ghi "address" để không lộ houseNumber).
// Không trả "location": tọa độ GPS thật chỉ đúng tới từng căn nhà, lộ ra thì cũng như lộ số nhà.
// Bản đồ công khai dùng tọa độ của tuyến đường (model Street), không dùng tọa độ tòa nhà.
export const DETAIL_BUILDING_FIELDS =
  "name address.street address.ward address.area roadType isDeadEnd floors hasElevator parking " +
  "hasSecurity hasFireSafety petAllowed cleaningPerWeek freeHours isNewOpening shortTermRental " +
  "foreignersAllowed fees description images";

// Đọc 1 tham số query dạng chuỗi (gửi lặp 2 lần thành mảng thì bỏ qua)
function readQueryString(value) {
  if (typeof value === "string") {
    return value.trim();
  }
  return "";
}

// Dựng điều kiện lọc phòng từ query, dùng chung cho danh sách và bản đồ.
// Query: area, layout, minPrice, maxPrice, hot, newOpening, building, exclude, street, ward
export async function buildRoomFilter(query) {
  const filter = { status: { $in: ["available", "upcoming"] } };

  const layout = readQueryString(query.layout);
  if (layout !== "") {
    filter.layout = layout;
  }
  if (query.hot === "true") {
    filter.isHot = true;
  }

  const minPrice = Number(query.minPrice);
  const maxPrice = Number(query.maxPrice);
  if (minPrice > 0 || maxPrice > 0) {
    filter.price = {};
    if (minPrice > 0) {
      filter.price.$gte = minPrice;
    }
    if (maxPrice > 0) {
      filter.price.$lte = maxPrice;
    }
  }

  // Bỏ phòng đang xem khỏi mục "phòng khác trong tòa"
  const exclude = readQueryString(query.exclude);
  if (exclude !== "" && mongoose.isValidObjectId(exclude)) {
    filter._id = { $ne: new mongoose.Types.ObjectId(exclude) };
  }

  const buildingId = readQueryString(query.building);
  if (buildingId !== "") {
    if (!mongoose.isValidObjectId(buildingId)) {
      return { error: { code: "INVALID_ID", message: "ID không hợp lệ" } };
    }
  }

  // Các điều kiện thuộc tòa nhà: lọc tòa trước rồi lấy danh sách _id
  const buildingFilter = {};
  // Khu vực: 1 hoặc nhiều, cách nhau bằng dấu phẩy ("Quận 3,Quận 10"). Tối đa 20 khu vực.
  const areaText = readQueryString(query.area);
  if (areaText !== "") {
    const areas = [];
    for (const part of areaText.split(",")) {
      const name = part.trim();
      if (name !== "" && !areas.includes(name)) {
        areas.push(name);
      }
    }
    if (areas.length > 20) {
      return { error: { code: "TOO_MANY_AREAS", message: "Chọn quá nhiều khu vực" } };
    }
    if (areas.length === 1) {
      buildingFilter["address.area"] = areas[0];
    } else if (areas.length > 1) {
      buildingFilter["address.area"] = { $in: areas };
    }
  }
  if (query.newOpening === "true") {
    buildingFilter.isNewOpening = true;
  }
  // Bản đồ: lọc theo phường và / hoặc đường (không có số nhà).
  // Chỉ chọn đường thì lấy đường đó ở mọi phường.
  const ward = readQueryString(query.ward);
  if (ward !== "") {
    buildingFilter["address.ward"] = ward;
  }
  const street = readQueryString(query.street);
  if (street !== "") {
    buildingFilter["address.street"] = street;
  }
  if (buildingId !== "") {
    buildingFilter._id = new mongoose.Types.ObjectId(buildingId);
  }

  if (Object.keys(buildingFilter).length > 0) {
    const buildings = await Building.find(buildingFilter).select("_id");
    const ids = [];
    for (const building of buildings) {
      ids.push(building._id);
    }
    filter.building = { $in: ids };
  }

  return { filter: filter };
}

export async function listRooms(req, res) {
  const sort = req.query.sort;
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 12, 50);

  const result = await buildRoomFilter(req.query);
  if (result.error) {
    return res.status(400).json(result.error);
  }
  const filter = result.filter;

  // grouped=true: các căn giống hệt nhau (101, 201, 301... cùng loại, cùng giá, cùng ảnh) gộp thành 1 thẻ
  if (req.query.grouped === "true") {
    const grouped = await findPublicRoomGroups(filter, SORTS[sort] || SORTS.newest, (page - 1) * limit, limit);
    return res.json({
      items: grouped.items,
      total: grouped.totalRooms,
      totalGroups: grouped.totalGroups,
      page: page,
      totalPages: Math.ceil(grouped.totalGroups / limit),
    });
  }

  const [items, total] = await Promise.all([
    Room.find(filter)
      .populate("building", BUILDING_FIELDS)
      .sort(SORTS[sort] || SORTS.newest)
      .skip((page - 1) * limit)
      .limit(limit),
    Room.countDocuments(filter),
  ]);

  res.json({ items, total, page, totalPages: Math.ceil(total / limit) });
}

// Lấy mọi phòng khớp bộ lọc (đã sắp xếp), gộp các căn giống hệt nhau, rồi cắt ra đúng trang.
// Mỗi nhóm hiện bằng phòng đứng đầu theo thứ tự sắp xếp, kèm sameRooms = mọi căn trong nhóm
// (chỉ mã phòng, tầng, trạng thái: đều là thông tin công khai).
// Vài trăm phòng nên lấy hết rồi gộp bằng JS (giống trang Phòng ở web admin).
async function findPublicRoomGroups(filter, sortBy, skip, limit) {
  // +imageRef chỉ để tính nhóm ở server, XOÁ trước khi trả về (là thông tin nội bộ)
  const rooms = await Room.find(filter).select("+imageRef").populate("building", BUILDING_FIELDS).sort(sortBy);

  const groups = [];
  const groupByKey = {};
  for (const room of rooms) {
    const key = getPublicGroupKey(room);
    let group = groupByKey[key];
    if (!group) {
      group = [];
      groupByKey[key] = group;
      groups.push(group);
    }
    group.push(room);
  }

  const items = [];
  for (const group of groups.slice(skip, skip + limit)) {
    const sameRooms = [];
    for (const room of group) {
      sameRooms.push({
        _id: room._id,
        code: room.code,
        floor: room.floor,
        status: room.status,
        availableFrom: room.availableFrom,
      });
    }
    sameRooms.sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));

    // Phòng đại diện: ưu tiên căn đang trống (thẻ hiện "Vào ở ngay" nếu nhóm còn căn trống)
    let representative = group[0];
    for (const room of group) {
      if (room.status === "available") {
        representative = room;
        break;
      }
    }
    const item = representative.toObject();
    delete item.imageRef;
    item.sameRooms = sameRooms;
    items.push(item);
  }

  return { items: items, totalGroups: groups.length, totalRooms: rooms.length };
}

export async function getRoom(req, res) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res
      .status(400)
      .json({ code: "INVALID_ID", message: "ID không hợp lệ" });
  }

  // Liệt kê rõ từng trường của tòa được trả cho khách. KHÔNG populate cả tòa:
  // projectCode (vd "4.NĐK.QTB") chứa số nhà, sourcing là thông tin nội bộ.
  const room = await Room.findById(id).populate("building", DETAIL_BUILDING_FIELDS);
  if (!room || room.status === "hidden") {
    return res
      .status(404)
      .json({ code: "ROOM_NOT_FOUND", message: "Không tìm thấy phòng" });
  }

  res.json(room);
}

// GET /api/rooms/map
// Ghim cho bản đồ công khai: gom phòng theo ĐƯỜNG + PHƯỜNG, mỗi nhóm 1 ghim đặt ở tọa độ của
// tuyến đường (collection Street), KHÔNG dùng tọa độ thật của tòa nhà.
// Nhận cùng bộ lọc với danh sách phòng (area, layout, minPrice, maxPrice, hot, newOpening).
// Trả về { pins: [{ street, ward, area, lat, lng, count, minPrice }], total, unmapped }
export async function getRoomMap(req, res) {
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

  // Đếm phòng theo đường + phường. Chỉ lấy 3 trường địa chỉ công khai của tòa (không có số nhà).
  const groups = await Room.aggregate([
    { $match: result.filter },
    {
      $lookup: {
        from: "buildings",
        localField: "building",
        foreignField: "_id",
        as: "b",
        pipeline: [{ $project: { "address.street": 1, "address.ward": 1, "address.area": 1 } }],
      },
    },
    { $unwind: "$b" },
    {
      $group: {
        _id: {
          street: "$b.address.street",
          ward: { $ifNull: ["$b.address.ward", ""] },
          area: "$b.address.area",
        },
        count: { $sum: 1 },
        minPrice: { $min: "$price" },
      },
    },
  ]);

  // Lấy tọa độ các tuyến đường đã tra được
  const streets = await Street.find({ "location.coordinates": { $exists: true } }).select(
    "street ward area location",
  );
  const locationByKey = new Map();
  for (const street of streets) {
    const key = street.street + "|" + street.ward + "|" + street.area;
    locationByKey.set(key, street.location.coordinates);
  }

  const pins = [];
  let total = 0;
  let unmapped = 0;
  for (const group of groups) {
    total = total + group.count;
    const key = group._id.street + "|" + group._id.ward + "|" + group._id.area;
    const coordinates = locationByKey.get(key);
    // Đường chưa tra được tọa độ thì chưa hiện ghim, chỉ đếm để báo cho khách
    if (!coordinates) {
      unmapped = unmapped + group.count;
      continue;
    }
    pins.push({
      street: group._id.street,
      ward: group._id.ward,
      area: group._id.area,
      lng: coordinates[0],
      lat: coordinates[1],
      count: group.count,
      minPrice: group.minPrice,
    });
  }

  res.json({ pins: pins, total: total, unmapped: unmapped });
}

// Gom số phòng theo khu vực: [{ _id: "Quận 3", count: 5 }] → [{ area, count }], bỏ khu vực trống,
// sắp theo tên (Quận 1, Quận 3, Quận 10... đúng thứ tự số, nhờ numeric)
export function buildAreaList(groups) {
  const areas = [];
  for (const group of groups) {
    if (typeof group._id === "string" && group._id.trim() !== "" && group.count > 0) {
      areas.push({ area: group._id, count: group.count });
    }
  }
  areas.sort((a, b) => a.area.localeCompare(b.area, "vi", { numeric: true }));
  return areas;
}

// GET /api/rooms/areas
// Các khu vực đang có phòng hiện trên web (còn trống / sắp trống) kèm số phòng.
// Ô tìm kiếm dùng để chỉ gợi ý khu vực có phòng thật, không dẫn khách tới kết quả trống.
// Chỉ đọc address.area của tòa (không có số nhà).
// Đếm phòng đang hiện trên web theo khu vực → [{ area, count }]. Dùng chung cho API này và trợ lý AI
export async function loadRoomAreas() {
  const groups = await Room.aggregate([
    { $match: { status: { $in: ["available", "upcoming"] } } },
    {
      $lookup: {
        from: "buildings",
        localField: "building",
        foreignField: "_id",
        as: "b",
        pipeline: [{ $project: { "address.area": 1 } }],
      },
    },
    { $unwind: "$b" },
    { $group: { _id: "$b.address.area", count: { $sum: 1 } } },
  ]);

  return buildAreaList(groups);
}

export async function getRoomAreas(req, res) {
  const areas = await loadRoomAreas();
  // Danh sách ít đổi: cho trình duyệt / CDN giữ 5 phút
  res.set("Cache-Control", "public, max-age=300");
  res.json({ areas: areas });
}
