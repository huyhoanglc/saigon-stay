import mongoose from "mongoose";
import Room from "../models/Room.js";
import Building from "../models/Building.js";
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
import { splitWords, wordToRegex } from "../utils/search.js";
import { logActivity, diffChanges, buildingLogLabel } from "../utils/activityLog.js";

// Tên dễ đọc của 1 phòng cho nhật ký: "Phòng 101 · 89/6 Cách Mạng Tháng Tám, Quận 1"
async function roomLogLabel(code, buildingId) {
  const building = await Building.findById(buildingId).select(
    "name address.houseNumber address.street address.area"
  );
  let label = "Phòng " + code;
  const buildingLabel = buildingLogLabel(building);
  if (buildingLabel !== "") {
    label = label + " · " + buildingLabel;
  }
  return label;
}
import { deleteUnusedImages, findRemovedImages } from "../utils/cloudinary.js";

const LAYOUTS = ["studio", "duplex", "1br", "2br", "3br"];
const WINDOWS = ["balcony", "outside", "hallway", "none"];
const FURNITURES = ["full", "basic", "empty"];
const STATUSES = ["available", "upcoming", "rented", "hidden"];
// Trạng thái làm phòng hiện lên web khách
const PUBLIC_STATUSES = ["available", "upcoming"];
const MAX_PRICE = 1000000000;
// Hoa hồng tối đa 300% tiền 1 tháng, chặn gõ nhầm (vd gõ số tiền vào ô phần trăm)
const MAX_COMMISSION_PERCENT = 300;

// Admin xem danh sách thì chỉ cần vài trường của tòa nhà.
// Có cả số nhà vì đây là API chỉ admin gọi được, cần số nhà để biết đúng tòa nào.
const BUILDING_LIST_FIELDS =
  "name address.houseNumber address.street address.ward address.area";

// Ngày hôm nay theo giờ Việt Nam, dạng "YYYY-MM-DD".
// Server trên Render chạy giờ UTC (chậm hơn VN 7 tiếng): nếu dùng giờ server thì từ 0h tới 7h sáng
// giờ VN, "hôm nay" của server vẫn là hôm qua. Locale en-CA cho sẵn định dạng YYYY-MM-DD.
function getVietnamTodayText() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

// Kiểm tra và lấy dữ liệu phòng từ body. Trả về { data } hoặc { error }.
// Chưa kiểm tra tòa nhà có tồn tại không (cần query DB, làm ở controller).
function parseRoomInput(body) {
  if (!mongoose.isValidObjectId(body.building)) {
    return fail("BUILDING_REQUIRED", "Vui lòng chọn tòa nhà");
  }

  const code = readString(body.code);
  if (code === "") {
    return fail("ROOM_CODE_REQUIRED", "Thiếu mã phòng");
  }
  if (code.length > 20) {
    return fail("ROOM_CODE_TOO_LONG", "Mã phòng quá dài");
  }

  const title = readString(body.title);
  if (title.length > 150) {
    return fail("TITLE_TOO_LONG", "Tiêu đề quá dài");
  }

  const description = readString(body.description);
  if (description.length > 5000) {
    return fail("DESCRIPTION_TOO_LONG", "Mô tả quá dài");
  }

  const floor = readNumber(body.floor);
  if (floor !== null && !isIntegerInRange(floor, 0, 100)) {
    return fail("FLOOR_INVALID", "Tầng không hợp lệ");
  }

  // Dạng phòng có thể để trống (phòng nhập từ Excel chưa có), nhưng có nhập thì phải đúng giá trị
  let layout = undefined;
  if (body.layout !== undefined && body.layout !== null && body.layout !== "") {
    if (!LAYOUTS.includes(body.layout)) {
      return fail("LAYOUT_INVALID", "Loại phòng không hợp lệ");
    }
    layout = body.layout;
  }

  // Diện tích không bắt buộc: phòng nhập từ Excel chưa có, admin bổ sung dần.
  // Có nhập thì phải hợp lệ.
  const size = readNumber(body.size);
  if (size !== null && !isNumberInRange(size, 1, 1000)) {
    return fail("SIZE_INVALID", "Diện tích không hợp lệ");
  }

  let maxOccupants = readNumber(body.maxOccupants);
  if (maxOccupants === null) {
    maxOccupants = 2;
  }
  if (!isIntegerInRange(maxOccupants, 1, 20)) {
    return fail("OCCUPANTS_INVALID", "Số người ở không hợp lệ");
  }

  let windowType = "outside";
  if (body.window !== undefined) {
    windowType = body.window;
  }
  if (!WINDOWS.includes(windowType)) {
    return fail("WINDOW_INVALID", "Loại cửa sổ không hợp lệ");
  }

  let furniture = "full";
  if (body.furniture !== undefined) {
    furniture = body.furniture;
  }
  if (!FURNITURES.includes(furniture)) {
    return fail("FURNITURE_INVALID", "Loại nội thất không hợp lệ");
  }

  const price = readNumber(body.price);
  if (price === null || !isNumberInRange(price, 0, MAX_PRICE)) {
    return fail("PRICE_INVALID", "Giá thuê không hợp lệ");
  }

  const originalPrice = readNumber(body.originalPrice);
  if (originalPrice !== null && !isNumberInRange(originalPrice, 0, MAX_PRICE)) {
    return fail("ORIGINAL_PRICE_INVALID", "Giá gốc không hợp lệ");
  }

  let depositMonths = readNumber(body.depositMonths);
  if (depositMonths === null) {
    depositMonths = 1;
  }
  if (!isNumberInRange(depositMonths, 0, 12)) {
    return fail("DEPOSIT_INVALID", "Số tháng cọc không hợp lệ");
  }

  let minLeaseMonths = readNumber(body.minLeaseMonths);
  if (minLeaseMonths === null) {
    minLeaseMonths = 6;
  }
  if (!isIntegerInRange(minLeaseMonths, 0, 60)) {
    return fail("MIN_LEASE_INVALID", "Thời hạn hợp đồng không hợp lệ");
  }

  // Hoa hồng: % tiền thuê 1 tháng cho HĐ 6 tháng và HĐ 12 tháng, mỗi ô đều không bắt buộc
  const commission6 = readNumber(body.commission6);
  if (commission6 !== null && !isNumberInRange(commission6, 0, MAX_COMMISSION_PERCENT)) {
    return fail("COMMISSION_INVALID", "Hoa hồng không hợp lệ");
  }
  const commission12 = readNumber(body.commission12);
  if (commission12 !== null && !isNumberInRange(commission12, 0, MAX_COMMISSION_PERCENT)) {
    return fail("COMMISSION_INVALID", "Hoa hồng không hợp lệ");
  }

  let status = "available";
  if (body.status !== undefined) {
    status = body.status;
  }
  if (!STATUSES.includes(status)) {
    return fail("STATUS_INVALID", "Trạng thái không hợp lệ");
  }
  // Chưa có dạng phòng thì chưa cho hiện lên web (khách thấy phòng mà không biết là studio hay 1PN)
  if (layout === undefined && PUBLIC_STATUSES.includes(status)) {
    return fail("LAYOUT_REQUIRED_TO_PUBLISH", "Chọn dạng phòng trước khi cho phòng hiện lên web");
  }

  // Ngày trống phòng: để trống thì bỏ qua, có nhập thì phải là ngày hợp lệ và không được ở quá khứ
  let availableFrom = undefined;
  if (body.availableFrom) {
    const date = new Date(body.availableFrom);
    if (Number.isNaN(date.getTime())) {
      return fail("DATE_INVALID", "Ngày không hợp lệ");
    }
    // So theo ngày "YYYY-MM-DD" (giờ Việt Nam), hôm nay vẫn được chọn
    const dateText = date.toISOString().slice(0, 10);
    if (dateText < getVietnamTodayText()) {
      return fail("AVAILABLE_FROM_PAST", "Ngày trống không được ở quá khứ");
    }
    availableFrom = date;
  }

  const images = readImages(body.images);
  if (images === null) {
    return fail("IMAGES_INVALID", "Danh sách ảnh không hợp lệ");
  }

  // Ô số để trống thì lưu undefined để Mongoose xoá trường đó khi cập nhật
  // Để trống diện tích → undefined để Mongoose không lưu (không lưu null)
  let sizeValue = undefined;
  if (size !== null) {
    sizeValue = size;
  }
  let floorValue = undefined;
  if (floor !== null) {
    floorValue = floor;
  }
  let originalPriceValue = undefined;
  if (originalPrice !== null) {
    originalPriceValue = originalPrice;
  }
  // Không nhập ô nào thì bỏ hẳn hoa hồng
  let commissionValue = undefined;
  if (commission6 !== null || commission12 !== null) {
    commissionValue = {};
    if (commission6 !== null) {
      commissionValue.sixMonths = commission6;
    }
    if (commission12 !== null) {
      commissionValue.twelveMonths = commission12;
    }
  }

  const data = {
    building: body.building,
    code: code,
    title: title,
    description: description,
    floor: floorValue,
    layout: layout,
    separateKitchen: readBoolean(body.separateKitchen),
    size: sizeValue,
    maxOccupants: maxOccupants,
    window: windowType,
    furniture: furniture,
    privateWasher: readBoolean(body.privateWasher),
    price: price,
    originalPrice: originalPriceValue,
    depositMonths: depositMonths,
    minLeaseMonths: minLeaseMonths,
    commission: commissionValue,
    status: status,
    availableFrom: availableFrom,
    isHot: readBoolean(body.isHot),
    images: images,
  };

  return { data: data };
}

// Kiểm tra tòa nhà có tồn tại và mã phòng chưa bị dùng trong tòa đó.
// excludeRoomId: khi sửa phòng thì bỏ qua chính phòng đang sửa.
async function checkRoomConflicts(data, excludeRoomId) {
  const buildingExists = await Building.exists({ _id: data.building });
  if (!buildingExists) {
    return fail("BUILDING_NOT_FOUND", "Không tìm thấy tòa nhà");
  }

  const filter = { building: data.building, code: data.code };
  if (excludeRoomId) {
    filter._id = { $ne: excludeRoomId };
  }
  const duplicate = await Room.exists(filter);
  if (duplicate) {
    return fail("ROOM_CODE_EXISTS", "Mã phòng đã tồn tại trong tòa nhà này");
  }

  return null;
}

function sendInvalidId(res) {
  return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
}

function sendRoomNotFound(res) {
  return res
    .status(404)
    .json({ code: "ROOM_NOT_FOUND", message: "Không tìm thấy phòng" });
}

// GET /api/admin/rooms
// Query: q, building, area, street, status, layout, minPrice, maxPrice, hot=true, needsInfo=true,
//        sort (newest | oldest | price_asc | price_desc), page, limit
export async function listRooms(req, res) {
  const query = req.query;
  const paging = readPaging(query, 10, 100);
  // Gom điều kiện vào $and vì có nhiều nhóm "hoặc" (tìm kiếm, cần bổ sung) không được ghi đè nhau
  const conditions = [];

  if (query.building) {
    if (!mongoose.isValidObjectId(query.building)) {
      return sendInvalidId(res);
    }
    conditions.push({ building: query.building });
  }

  // Khu vực / tên đường nằm ở tòa nhà: tìm các tòa khớp trước, rồi lọc phòng thuộc các tòa đó
  const area = readString(query.area);
  const street = readString(query.street);
  if (area !== "" || street !== "") {
    const buildingFilter = {};
    if (area !== "") {
      buildingFilter["address.area"] = area;
    }
    if (street !== "") {
      buildingFilter["address.street"] = street;
    }
    const buildingIds = await Building.distinct("_id", buildingFilter);
    conditions.push({ building: { $in: buildingIds } });
  }

  if (query.status) {
    if (!STATUSES.includes(query.status)) {
      return res
        .status(400)
        .json({ code: "STATUS_INVALID", message: "Trạng thái không hợp lệ" });
    }
    conditions.push({ status: query.status });
  }

  if (query.layout) {
    if (!LAYOUTS.includes(query.layout)) {
      return res
        .status(400)
        .json({ code: "LAYOUT_INVALID", message: "Loại phòng không hợp lệ" });
    }
    conditions.push({ layout: query.layout });
  }

  // Khoảng giá: không gửi hoặc gửi sai thì bỏ qua
  const minPrice = Number(query.minPrice);
  if (query.minPrice && Number.isFinite(minPrice) && minPrice > 0) {
    conditions.push({ price: { $gte: minPrice } });
  }
  const maxPrice = Number(query.maxPrice);
  if (query.maxPrice && Number.isFinite(maxPrice) && maxPrice > 0) {
    conditions.push({ price: { $lte: maxPrice } });
  }

  if (query.hot === "true") {
    conditions.push({ isHot: true });
  }

  // Cần bổ sung = chưa có diện tích hoặc chưa có ảnh (phòng nhập từ Excel hay thiếu)
  if (query.needsInfo === "true") {
    conditions.push({
      $or: [
        { layout: { $exists: false } },
        { layout: null },
        { size: { $exists: false } },
        { size: null },
        { images: { $size: 0 } },
        { images: { $exists: false } },
      ],
    });
  }

  // Chưa có ảnh nào (dùng cho nút "Lấy ảnh tự động")
  if (query.noImages === "true") {
    conditions.push({ $or: [{ images: { $size: 0 } }, { images: { $exists: false } }] });
  }

  // Tìm theo từng từ, không cần dấu. Mỗi từ khớp mã phòng, tiêu đề,
  // hoặc số nhà / tên đường / khu vực / mã dự án của tòa chứa phòng.
  // Ví dụ "493 cach mang" → phòng thuộc tòa 493/58 Cách Mạng Tháng Tám.
  const keyword = readString(query.q);
  for (const word of splitWords(keyword)) {
    const regex = wordToRegex(word);
    const matchedBuildingIds = await Building.distinct("_id", {
      $or: [
        { "address.houseNumber": regex },
        { "address.street": regex },
        { "address.area": regex },
        { projectCode: regex },
      ],
    });
    conditions.push({
      $or: [
        { code: regex },
        { title: regex },
        { building: { $in: matchedBuildingIds } },
      ],
    });
  }

  let sortBy = { createdAt: -1, _id: -1 };
  if (query.sort) {
    if (query.sort === "oldest") {
      sortBy = { createdAt: 1, _id: 1 };
    } else if (query.sort === "price_asc") {
      sortBy = { price: 1, _id: 1 };
    } else if (query.sort === "price_desc") {
      sortBy = { price: -1, _id: -1 };
    } else if (query.sort !== "newest") {
      return res
        .status(400)
        .json({ code: "FILTER_INVALID", message: "Bộ lọc không hợp lệ" });
    }
  }

  let filter = {};
  if (conditions.length > 0) {
    filter = { $and: conditions };
  }

  const skip = (paging.page - 1) * paging.limit;

  // grouped=true (trang Phòng): gộp các phòng cùng bộ ảnh thành 1 nhóm, phân trang theo nhóm
  if (query.grouped === "true") {
    const result = await findRoomGroups(filter, sortBy, skip, paging.limit);
    return res.json({
      items: result.groups,
      total: result.totalRooms,
      totalGroups: result.totalGroups,
      page: paging.page,
      totalPages: Math.ceil(result.totalGroups / paging.limit),
    });
  }

  const items = await Room.find(filter)
    .select("+commission")
    .populate("building", BUILDING_LIST_FIELDS)
    .sort(sortBy)
    .skip(skip)
    .limit(paging.limit);
  const total = await Room.countDocuments(filter);

  res.json({
    items: items,
    total: total,
    page: paging.page,
    totalPages: Math.ceil(total / paging.limit),
  });
}

// Khoá nhóm của 1 phòng. Các phòng cùng tòa, cùng loại phòng và cùng "LINK HÌNH ẢNH" trong Excel
// (vd imageRef = "101,201,301,401") là các căn giống nhau, dùng chung 1 bộ ảnh → cùng nhóm.
// Phòng không có imageRef, hoặc imageRef chỉ có 1 mã, thì đứng riêng 1 nhóm.
export function getRoomGroupKey(room) {
  const imageRef = room.imageRef;
  if (imageRef && imageRef.includes(",")) {
    // Bỏ khoảng trắng để "101, 201" và "101,201" là một
    const normalized = imageRef.replace(/\s+/g, "").toUpperCase();
    let buildingId = room.building;
    if (room.building && room.building._id) {
      buildingId = room.building._id;
    }
    return String(buildingId) + "|" + room.layout + "|" + normalized;
  }
  return "room|" + String(room._id);
}

// Lấy mọi phòng khớp bộ lọc (đã sắp xếp), gộp theo nhóm rồi cắt ra đúng trang cần.
// Nhóm đứng ở vị trí của phòng đầu tiên trong nhóm, nên thứ tự sắp xếp vẫn đúng.
// Chỉ vài trăm phòng nên lấy hết rồi gộp bằng JS vẫn nhanh và dễ hiểu hơn aggregate.
async function findRoomGroups(filter, sortBy, skip, limit) {
  const rooms = await Room.find(filter)
    .select("+commission +imageRef")
    .populate("building", BUILDING_LIST_FIELDS)
    .sort(sortBy);

  const groups = [];
  const groupByKey = {};
  for (const room of rooms) {
    const key = getRoomGroupKey(room);
    let group = groupByKey[key];
    if (!group) {
      group = { key: key, rooms: [] };
      groupByKey[key] = group;
      groups.push(group);
    }
    group.rooms.push(room);
  }

  // Trong 1 nhóm, xếp phòng theo mã cho dễ nhìn (101, 201, 301...)
  for (const group of groups) {
    group.rooms.sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
  }

  return {
    groups: groups.slice(skip, skip + limit),
    totalGroups: groups.length,
    totalRooms: rooms.length,
  };
}

// GET /api/admin/rooms/:id
export async function getRoom(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  const room = await Room.findById(id).select("+commission +imageRef");
  if (!room) {
    return sendRoomNotFound(res);
  }

  // Kèm mã các phòng cùng nhóm, để form sửa phòng hỏi "dùng ảnh này cho cả nhóm?"
  const groupRooms = await findGroupRooms(room);
  const groupCodes = [];
  for (const item of groupRooms) {
    groupCodes.push(item.code);
  }

  const data = room.toObject();
  data.groupCodes = groupCodes;
  res.json(data);
}

// Các phòng cùng nhóm với 1 phòng (kể cả chính nó), xếp theo mã. Xem getRoomGroupKey.
export async function findGroupRooms(room) {
  const key = getRoomGroupKey(room);
  // Phòng đứng riêng thì nhóm chỉ có nó
  if (key.startsWith("room|")) {
    return [room];
  }

  // Phòng chưa có dạng phòng thì tìm các phòng cũng chưa có (không để filter layout: undefined)
  let layoutFilter = room.layout;
  if (!room.layout) {
    layoutFilter = { $exists: false };
  }
  const candidates = await Room.find({ building: room.building, layout: layoutFilter }).select(
    "code images building layout +imageRef"
  );
  const result = [];
  for (const item of candidates) {
    if (getRoomGroupKey(item) === key) {
      result.push(item);
    }
  }
  result.sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
  return result;
}

// PUT /api/admin/rooms/:id/group-images   body: { images: [link ảnh] }
// Gắn cùng 1 bộ ảnh cho mọi phòng cùng nhóm với phòng :id (vd 101, 201, 301, 401).
// Ảnh chỉ upload lên Cloudinary 1 lần, các phòng dùng chung link.
// Ảnh cũ bị bỏ thì xoá trên Cloudinary nếu không còn phòng / tòa nào dùng.
export async function setGroupImages(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  let body = req.body;
  if (!body) {
    body = {};
  }
  const images = readImages(body.images);
  if (images === null) {
    return res
      .status(400)
      .json({ code: "IMAGES_INVALID", message: "Danh sách ảnh không hợp lệ" });
  }

  const room = await Room.findById(id).select("code images building layout +imageRef");
  if (!room) {
    return sendRoomNotFound(res);
  }

  const groupRooms = await findGroupRooms(room);
  const ids = [];
  const codes = [];
  const oldImages = [];
  for (const item of groupRooms) {
    ids.push(item._id);
    codes.push(item.code);
    for (const url of item.images) {
      if (!oldImages.includes(url)) {
        oldImages.push(url);
      }
    }
  }

  await Room.updateMany({ _id: { $in: ids } }, { $set: { images: images } });

  await logActivity(req, {
    action: "images",
    target: "room",
    targetId: room._id,
    label: await roomLogLabel(room.code, room.building),
    note: "Gắn " + images.length + " ảnh cho " + ids.length + " phòng: " + codes.join(", "),
  });

  // Xoá sau khi đã cập nhật, để hàm xoá thấy đúng là không còn phòng nào dùng ảnh cũ
  const removed = findRemovedImages(oldImages, images);
  await deleteUnusedImages(removed);

  res.json({ updated: ids.length, codes: codes });
}

// POST /api/admin/rooms
export async function createRoom(req, res) {
  let body = req.body;
  if (!body) {
    body = {};
  }

  const result = parseRoomInput(body);
  if (result.error) {
    return res.status(400).json(result.error);
  }

  const conflict = await checkRoomConflicts(result.data, null);
  if (conflict) {
    let status = 409;
    if (conflict.error.code === "BUILDING_NOT_FOUND") {
      status = 404;
    }
    return res.status(status).json(conflict.error);
  }

  const room = await Room.create(result.data);
  await logActivity(req, {
    action: "create",
    target: "room",
    targetId: room._id,
    label: await roomLogLabel(room.code, room.building),
  });
  res.status(201).json({ id: room._id });
}

// PUT /api/admin/rooms/:id
export async function updateRoom(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  let body = req.body;
  if (!body) {
    body = {};
  }

  const result = parseRoomInput(body);
  if (result.error) {
    return res.status(400).json(result.error);
  }

  const room = await Room.findById(id).select("+commission");
  if (!room) {
    return sendRoomNotFound(res);
  }

  const conflict = await checkRoomConflicts(result.data, id);
  if (conflict) {
    let status = 409;
    if (conflict.error.code === "BUILDING_NOT_FOUND") {
      status = 404;
    }
    return res.status(status).json(conflict.error);
  }

  // Nhớ danh sách ảnh cũ để biết ảnh nào bị bỏ đi
  const oldImages = room.images.slice();
  // Nhớ dữ liệu cũ để ghi nhật ký những trường đã đổi
  const oldData = room.toObject();

  room.set(result.data);
  await room.save();

  const changes = diffChanges(oldData, result.data);
  if (changes.length > 0) {
    await logActivity(req, {
      action: "update",
      target: "room",
      targetId: room._id,
      label: await roomLogLabel(room.code, room.building),
      changes: changes,
    });
  }

  // Lưu xong mới xoá ảnh trên Cloudinary (nếu lưu lỗi thì ảnh vẫn còn nguyên)
  await deleteUnusedImages(findRemovedImages(oldImages, result.data.images));

  res.json({ id: room._id });
}

// PATCH /api/admin/rooms/:id  → đổi nhanh trạng thái hoặc bật/tắt Hot từ danh sách
export async function patchRoom(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  let body = req.body;
  if (!body) {
    body = {};
  }

  const changes = {};

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) {
      return res
        .status(400)
        .json({ code: "STATUS_INVALID", message: "Trạng thái không hợp lệ" });
    }
    changes.status = body.status;
  }

  if (body.isHot !== undefined) {
    if (typeof body.isHot !== "boolean") {
      return res
        .status(400)
        .json({ code: "VALIDATION_ERROR", message: "isHot phải là true/false" });
    }
    changes.isHot = body.isHot;
  }

  if (Object.keys(changes).length === 0) {
    return res
      .status(400)
      .json({ code: "NOTHING_TO_UPDATE", message: "Không có gì để cập nhật" });
  }

  // Đổi nhanh sang trạng thái hiện lên web: phòng phải có dạng phòng rồi
  if (changes.status !== undefined && PUBLIC_STATUSES.includes(changes.status)) {
    const current = await Room.findById(id).select("layout");
    if (!current) {
      return sendRoomNotFound(res);
    }
    if (!current.layout) {
      return res.status(400).json({
        code: "LAYOUT_REQUIRED_TO_PUBLISH",
        message: "Chọn dạng phòng trước khi cho phòng hiện lên web",
      });
    }
  }

  // Lấy bản TRƯỚC khi sửa để ghi nhật ký "từ ... sang ..."
  const before = await Room.findByIdAndUpdate(id, changes, {
    returnDocument: "before",
  });
  if (!before) {
    return sendRoomNotFound(res);
  }

  const logChanges = diffChanges(before.toObject(), changes);
  if (logChanges.length > 0) {
    await logActivity(req, {
      action: "update",
      target: "room",
      targetId: before._id,
      label: await roomLogLabel(before.code, before.building),
      changes: logChanges,
    });
  }

  let newStatus = before.status;
  if (changes.status !== undefined) {
    newStatus = changes.status;
  }
  let newIsHot = before.isHot;
  if (changes.isHot !== undefined) {
    newIsHot = changes.isHot;
  }
  res.json({ id: before._id, status: newStatus, isHot: newIsHot });
}

// DELETE /api/admin/rooms/:id
export async function deleteRoom(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendInvalidId(res);
  }

  const deleted = await Room.findByIdAndDelete(id);
  if (!deleted) {
    return sendRoomNotFound(res);
  }

  await deleteUnusedImages(deleted.images);

  await logActivity(req, {
    action: "delete",
    target: "room",
    targetId: deleted._id,
    label: await roomLogLabel(deleted.code, deleted.building),
  });

  res.json({ code: "ROOM_DELETED" });
}
