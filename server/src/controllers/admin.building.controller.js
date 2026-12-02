import mongoose from "mongoose";
import Building from "../models/Building.js";
import Room from "../models/Room.js";
import {
  fail,
  readString,
  readBoolean,
  readNumber,
  isNumberInRange,
  isIntegerInRange,
  readImages,
  readPaging,
} from "../utils/validate.js";
import { buildWordConditions } from "../utils/search.js";
import { logActivity, diffChanges, buildingLogLabel } from "../utils/activityLog.js";
import { deleteUnusedImages, findRemovedImages } from "../utils/cloudinary.js";
import { ensureStreet } from "../utils/geocode.js";

// Admin được xem đủ, kể cả các trường ẩn với khách
const HIDDEN_FIELDS = "+address.houseNumber +contact +sourcing";

const ROAD_TYPES = ["street_front", "car_alley", "motorbike_alley"];
const PARKING_TYPES = ["basement", "garage", "none"];

// Các trường được tìm ở ô tìm kiếm trang Tòa nhà
const BUILDING_SEARCH_FIELDS = [
  "name",
  "projectCode",
  "address.houseNumber",
  "address.street",
  "address.ward",
  "address.area",
];

// Bộ lọc dạng có / không (số phòng, thang máy)
const YES_NO = ["yes", "no"];
// Cách sắp xếp danh sách tòa ở trang admin
const BUILDING_SORTS = ["newest", "oldest", "address", "rooms_desc"];

function sendFilterInvalid(res) {
  return res
    .status(400)
    .json({ code: "FILTER_INVALID", message: "Bộ lọc không hợp lệ" });
}
const FEE_KEYS = [
  "electricity",
  "water",
  "wifi",
  "trash",
  "parking",
  "management",
];
const FEE_UNITS = ["kwh", "m3", "person", "room", "vehicle", "month"];
const CONTACT_KEYS = ["ownerName", "ownerPhone", "managerName", "managerPhone"];

// Đọc 1 loại phí. Trả về undefined nếu không có phí này, null nếu dữ liệu sai.
function readFee(value) {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "object") {
    return null;
  }

  if (value.pricing === "state") {
    return { pricing: "state" };
  }

  if (value.pricing === "fixed") {
    const amount = readNumber(value.amount);
    if (amount === null || !isNumberInRange(amount, 0, 1000000000)) {
      return null;
    }
    if (!FEE_UNITS.includes(value.unit)) {
      return null;
    }
    return { pricing: "fixed", amount: amount, unit: value.unit };
  }

  return null;
}

// Kiểm tra và lấy dữ liệu tòa nhà từ body. Trả về { data } hoặc { error }.
function parseBuildingInput(body) {
  const name = readString(body.name);
  if (name === "") {
    return fail("BUILDING_NAME_REQUIRED", "Thiếu tên tòa nhà");
  }
  if (name.length > 150) {
    return fail("BUILDING_NAME_TOO_LONG", "Tên tòa nhà quá dài");
  }

  let addressInput = body.address;
  if (!addressInput || typeof addressInput !== "object") {
    addressInput = {};
  }
  const address = {
    houseNumber: readString(addressInput.houseNumber),
    street: readString(addressInput.street),
    ward: readString(addressInput.ward),
    area: readString(addressInput.area),
  };
  if (
    address.houseNumber === "" ||
    address.street === "" ||
    address.ward === "" ||
    address.area === ""
  ) {
    return fail("ADDRESS_REQUIRED", "Thiếu thông tin địa chỉ");
  }

  // Tọa độ theo GeoJSON: [kinh độ, vĩ độ]
  let lng = null;
  let lat = null;
  if (body.location && Array.isArray(body.location.coordinates)) {
    lng = readNumber(body.location.coordinates[0]);
    lat = readNumber(body.location.coordinates[1]);
  }
  if (
    lng === null ||
    lat === null ||
    !isNumberInRange(lng, -180, 180) ||
    !isNumberInRange(lat, -90, 90)
  ) {
    return fail("LOCATION_INVALID", "Tọa độ không hợp lệ");
  }

  if (!ROAD_TYPES.includes(body.roadType)) {
    return fail("ROAD_TYPE_INVALID", "Loại đường không hợp lệ");
  }

  let parking = "none";
  if (body.parking !== undefined) {
    parking = body.parking;
  }
  if (!PARKING_TYPES.includes(parking)) {
    return fail("PARKING_INVALID", "Loại chỗ để xe không hợp lệ");
  }

  const floors = readNumber(body.floors);
  if (floors !== null && !isIntegerInRange(floors, 1, 100)) {
    return fail("FLOORS_INVALID", "Số tầng không hợp lệ");
  }

  let cleaningPerWeek = readNumber(body.cleaningPerWeek);
  if (cleaningPerWeek === null) {
    cleaningPerWeek = 0;
  }
  if (!isIntegerInRange(cleaningPerWeek, 0, 14)) {
    return fail("CLEANING_INVALID", "Số lần dọn phòng không hợp lệ");
  }

  let feesInput = body.fees;
  if (!feesInput || typeof feesInput !== "object") {
    feesInput = {};
  }
  const fees = {};
  for (const key of FEE_KEYS) {
    const fee = readFee(feesInput[key]);
    if (fee === null) {
      return fail("FEE_INVALID", "Thông tin phí dịch vụ không hợp lệ");
    }
    if (fee !== undefined) {
      fees[key] = fee;
    }
  }

  let contactInput = body.contact;
  if (!contactInput || typeof contactInput !== "object") {
    contactInput = {};
  }
  const contact = {};
  for (const key of CONTACT_KEYS) {
    const value = readString(contactInput[key]);
    if (value.length > 100) {
      return fail("CONTACT_TOO_LONG", "Thông tin liên hệ quá dài");
    }
    contact[key] = value;
  }

  const description = readString(body.description);
  if (description.length > 5000) {
    return fail("DESCRIPTION_TOO_LONG", "Mô tả quá dài");
  }

  const images = readImages(body.images);
  if (images === null) {
    return fail("IMAGES_INVALID", "Danh sách ảnh không hợp lệ");
  }

  let floorsValue = undefined;
  if (floors !== null) {
    floorsValue = floors;
  }

  const data = {
    name: name,
    address: address,
    location: { type: "Point", coordinates: [lng, lat] },
    roadType: body.roadType,
    isDeadEnd: readBoolean(body.isDeadEnd),
    floors: floorsValue,
    hasElevator: readBoolean(body.hasElevator),
    parking: parking,
    hasSecurity: readBoolean(body.hasSecurity),
    hasFireSafety: readBoolean(body.hasFireSafety),
    petAllowed: readBoolean(body.petAllowed),
    cleaningPerWeek: cleaningPerWeek,
    freeHours: readBoolean(body.freeHours),
    isNewOpening: readBoolean(body.isNewOpening),
    fees: fees,
    contact: contact,
    description: description,
    images: images,
  };

  return { data: data };
}

function sendInvalidId(res) {
  return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
}

function sendBuildingNotFound(res) {
  return res
    .status(404)
    .json({ code: "BUILDING_NOT_FOUND", message: "Không tìm thấy tòa nhà" });
}

// GET /api/admin/buildings
// Dựng điều kiện lọc từ query. Trả về { filter } hoặc { error }.
async function buildBuildingFilter(query) {
  // Gom các điều kiện vào $and vì có 2 nhóm "hoặc" (tìm kiếm, cần bổ sung) không được ghi đè nhau
  const conditions = [];

  // Tìm theo từng từ, không cần dấu: tên, mã dự án, số nhà, tên đường, phường, khu vực
  const keyword = readString(query.q);
  const keywordConditions = buildWordConditions(keyword, BUILDING_SEARCH_FIELDS);
  for (const condition of keywordConditions) {
    conditions.push(condition);
  }

  const area = readString(query.area);
  if (area !== "") {
    conditions.push({ "address.area": area });
  }

  const street = readString(query.street);
  if (street !== "") {
    conditions.push({ "address.street": street });
  }

  // roadType=none: tòa nhập từ Excel chưa có thông tin đường vào
  if (query.roadType) {
    if (query.roadType === "none") {
      conditions.push({ roadType: { $exists: false } });
    } else if (ROAD_TYPES.includes(query.roadType)) {
      conditions.push({ roadType: query.roadType });
    } else {
      return fail("ROAD_TYPE_INVALID", "Loại đường không hợp lệ");
    }
  }

  // Cần bổ sung = thiếu phường hoặc thiếu tọa độ (giống badge vàng ở danh sách)
  if (query.needsInfo === "true") {
    conditions.push({
      $or: [
        { "address.ward": "" },
        { "address.ward": { $exists: false } },
        { "location.coordinates": { $exists: false } },
      ],
    });
  }

  // Có phòng / chưa có phòng: lấy danh sách id tòa đang có ít nhất 1 phòng rồi lọc theo đó
  if (query.hasRooms) {
    if (!YES_NO.includes(query.hasRooms)) {
      return fail("FILTER_INVALID", "Bộ lọc không hợp lệ");
    }
    const buildingIdsWithRooms = await Room.distinct("building");
    if (query.hasRooms === "yes") {
      conditions.push({ _id: { $in: buildingIdsWithRooms } });
    } else {
      conditions.push({ _id: { $nin: buildingIdsWithRooms } });
    }
  }

  // Thang máy: "no" gồm cả tòa chưa nhập thông tin này
  if (query.elevator) {
    if (!YES_NO.includes(query.elevator)) {
      return fail("FILTER_INVALID", "Bộ lọc không hợp lệ");
    }
    if (query.elevator === "yes") {
      conditions.push({ hasElevator: true });
    } else {
      conditions.push({ hasElevator: { $ne: true } });
    }
  }

  if (query.parking) {
    if (!PARKING_TYPES.includes(query.parking)) {
      return fail("FILTER_INVALID", "Bộ lọc không hợp lệ");
    }
    conditions.push({ parking: query.parking });
  }

  if (query.pet === "true") {
    conditions.push({ petAllowed: true });
  }

  if (query.newOpening === "true") {
    conditions.push({ isNewOpening: true });
  }

  let filter = {};
  if (conditions.length > 0) {
    filter = { $and: conditions };
  }
  return { filter: filter };
}

// GET /api/admin/buildings
// - Không gửi page: trả về tất cả (dùng cho ô chọn tòa nhà ở trang Phòng)
// - Có page: lọc + phân trang (trang danh sách Tòa nhà)
//   Query: q, area, street, roadType (street_front | car_alley | motorbike_alley | none), needsInfo=true, page, limit
export async function listBuildings(req, res) {
  const query = req.query;

  if (!query.page) {
    const all = await Building.find()
      .select(HIDDEN_FIELDS)
      .sort({ createdAt: -1 });
    const items = await attachRoomCounts(all);
    return res.json({ items: items });
  }

  const result = await buildBuildingFilter(query);
  if (result.error) {
    return res.status(400).json(result.error);
  }

  let sort = "newest";
  if (query.sort) {
    if (!BUILDING_SORTS.includes(query.sort)) {
      return sendFilterInvalid(res);
    }
    sort = query.sort;
  }

  const paging = readPaging(query, 10, 100);
  const skip = (paging.page - 1) * paging.limit;

  let buildings;
  if (sort === "rooms_desc") {
    buildings = await findBuildingsByRoomCount(result.filter, skip, paging.limit);
  } else {
    let sortBy = { createdAt: -1, _id: -1 };
    if (sort === "oldest") {
      sortBy = { createdAt: 1, _id: 1 };
    } else if (sort === "address") {
      sortBy = { "address.street": 1, "address.houseNumber": 1, _id: 1 };
    }

    // collation "vi" + numericOrdering: xếp tên đường theo tiếng Việt, số nhà 9 đứng trước 10
    buildings = await Building.find(result.filter)
      .select(HIDDEN_FIELDS)
      .sort(sortBy)
      .collation({ locale: "vi", numericOrdering: true })
      .skip(skip)
      .limit(paging.limit);
  }
  const total = await Building.countDocuments(result.filter);
  const items = await attachRoomCounts(buildings);

  // Danh sách khu vực đang có trong dữ liệu, để làm ô lọc (tòa nhập từ Excel có thể có khu vực mới)
  const areas = await Building.distinct("address.area");
  areas.sort((a, b) => a.localeCompare(b, "vi"));

  // Danh sách tên đường: đã chọn khu vực thì chỉ lấy đường trong khu vực đó
  const streetFilter = {};
  const selectedArea = readString(query.area);
  if (selectedArea !== "") {
    streetFilter["address.area"] = selectedArea;
  }
  const streets = await Building.distinct("address.street", streetFilter);
  streets.sort((a, b) => a.localeCompare(b, "vi"));

  res.json({
    items: items,
    total: total,
    page: paging.page,
    totalPages: Math.ceil(total / paging.limit),
    areas: areas,
    streets: streets,
  });
}

// Sắp xếp theo số phòng (nhiều nhất trước). Số phòng không lưu trong Building nên MongoDB
// không sort trực tiếp được: lấy id của mọi tòa khớp bộ lọc, đếm phòng, sắp xếp bằng JS
// rồi mới cắt ra đúng trang cần. Chỉ có vài trăm tòa nên vẫn nhanh.
async function findBuildingsByRoomCount(filter, skip, limit) {
  const all = await Building.find(filter).select("_id createdAt");

  const ids = [];
  for (const building of all) {
    ids.push(building._id);
  }
  const counts = await Room.aggregate([
    { $match: { building: { $in: ids } } },
    { $group: { _id: "$building", count: { $sum: 1 } } },
  ]);
  const countByBuilding = {};
  for (const item of counts) {
    countByBuilding[String(item._id)] = item.count;
  }

  const rows = [];
  for (const building of all) {
    let count = countByBuilding[String(building._id)];
    if (!count) {
      count = 0;
    }
    rows.push({ id: building._id, count: count, createdAt: building.createdAt });
  }
  // Cùng số phòng thì tòa mới tạo đứng trước
  rows.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return b.createdAt - a.createdAt;
  });

  const pageRows = rows.slice(skip, skip + limit);
  const pageIds = [];
  for (const row of pageRows) {
    pageIds.push(row.id);
  }

  // $in không giữ thứ tự, nên xếp lại theo đúng thứ tự pageIds
  const found = await Building.find({ _id: { $in: pageIds } }).select(HIDDEN_FIELDS);
  const byId = {};
  for (const building of found) {
    byId[String(building._id)] = building;
  }
  const ordered = [];
  for (const id of pageIds) {
    const building = byId[String(id)];
    if (building) {
      ordered.push(building);
    }
  }
  return ordered;
}

// Gắn thêm số phòng vào từng tòa. Chỉ đếm cho các tòa đang trả về, không đếm cả database.
async function attachRoomCounts(buildings) {
  const ids = [];
  for (const building of buildings) {
    ids.push(building._id);
  }

  const counts = await Room.aggregate([
    { $match: { building: { $in: ids } } },
    { $group: { _id: "$building", count: { $sum: 1 } } },
  ]);
  const countByBuilding = {};
  for (const item of counts) {
    countByBuilding[String(item._id)] = item.count;
  }

  const items = [];
  for (const building of buildings) {
    const item = building.toObject();
    let roomCount = countByBuilding[String(building._id)];
    if (!roomCount) {
      roomCount = 0;
    }
    item.roomCount = roomCount;
    items.push(item);
  }

  return items;
}

// GET /api/admin/buildings/:id
export async function getBuilding(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  const building = await Building.findById(id).select(HIDDEN_FIELDS);
  if (!building) {
    return sendBuildingNotFound(res);
  }

  res.json(building);
}

// POST /api/admin/buildings
export async function createBuilding(req, res) {
  let body = req.body;
  if (!body) {
    body = {};
  }

  const result = parseBuildingInput(body);
  if (result.error) {
    return res.status(400).json(result.error);
  }

  const building = await Building.create(result.data);
  await logActivity(req, {
    action: "create",
    target: "building",
    targetId: building._id,
    label: buildingLogLabel(building),
  });
  // Đường mới thì xếp hàng tra tọa độ để hiện trên bản đồ (chạy nền)
  ensureStreet(result.data.address.street, result.data.address.ward, result.data.address.area);
  res.status(201).json({ id: building._id });
}

// PUT /api/admin/buildings/:id
export async function updateBuilding(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  let body = req.body;
  if (!body) {
    body = {};
  }

  const result = parseBuildingInput(body);
  if (result.error) {
    return res.status(400).json(result.error);
  }

  const building = await Building.findById(id).select(HIDDEN_FIELDS);
  if (!building) {
    return sendBuildingNotFound(res);
  }

  // Nhớ danh sách ảnh cũ để biết ảnh nào bị bỏ đi
  const oldImages = building.images.slice();
  // Nhớ dữ liệu cũ để ghi nhật ký những trường đã đổi
  const oldData = building.toObject();

  building.set(result.data);
  await building.save();

  const changes = diffChanges(oldData, result.data);
  if (changes.length > 0) {
    await logActivity(req, {
      action: "update",
      target: "building",
      targetId: building._id,
      label: buildingLogLabel(building),
      changes: changes,
    });
  }

  // Lưu xong mới xoá ảnh trên Cloudinary (nếu lưu lỗi thì ảnh vẫn còn nguyên)
  await deleteUnusedImages(findRemovedImages(oldImages, result.data.images));

  // Đổi địa chỉ sang đường mới thì xếp hàng tra tọa độ (chạy nền)
  ensureStreet(result.data.address.street, result.data.address.ward, result.data.address.area);

  res.json({ id: building._id });
}

// DELETE /api/admin/buildings/:id               → chỉ xoá được tòa không còn phòng
// DELETE /api/admin/buildings/:id?withRooms=1   → xoá luôn mọi phòng của tòa (admin đã xác nhận)
export async function deleteBuilding(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  const building = await Building.findById(id).select("_id name address.houseNumber address.street address.area");
  if (!building) {
    return sendBuildingNotFound(res);
  }

  // Không có cờ withRooms thì không cho xoá tòa còn phòng, tránh phòng bị "mồ côi"
  const withRooms = req.query.withRooms === "1";
  const roomCount = await Room.countDocuments({ building: id });
  if (roomCount > 0 && !withRooms) {
    return res.status(409).json({
      code: "BUILDING_HAS_ROOMS",
      message: "Tòa nhà vẫn còn phòng, hãy xoá phòng trước",
      roomCount: roomCount,
    });
  }

  // Nhớ ảnh của các phòng trước khi xoá để dọn trên Cloudinary
  let roomImages = [];
  if (roomCount > 0) {
    const rooms = await Room.find({ building: id }).select("images");
    for (const room of rooms) {
      roomImages = roomImages.concat(room.images);
    }
    await Room.deleteMany({ building: id });
  }

  const deleted = await Building.findByIdAndDelete(id);
  if (!deleted) {
    return sendBuildingNotFound(res);
  }

  // Xoá dữ liệu xong mới xoá ảnh (ảnh nào còn chỗ khác dùng thì được giữ lại)
  await deleteUnusedImages(deleted.images.concat(roomImages));

  let note = "";
  if (roomCount > 0) {
    note = "Xoá luôn " + roomCount + " phòng";
  }
  await logActivity(req, {
    action: "delete",
    target: "building",
    targetId: building._id,
    label: buildingLogLabel(building),
    note: note,
  });

  res.json({ code: "BUILDING_DELETED", deletedRooms: roomCount });
}
