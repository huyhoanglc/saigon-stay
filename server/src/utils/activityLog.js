import ActivityLog from "../models/ActivityLog.js";

// Ghi 1 dòng nhật ký. Không bao giờ ném lỗi: ghi nhật ký hỏng thì chỉ ghi log server,
// thao tác chính (lưu phòng, đổi quyền...) vẫn coi như thành công.
//   entry: { action, target, targetId?, label?, changes?, note? }
export async function logActivity(req, entry) {
  try {
    let userId = null;
    let userName = "";
    let userEmail = "";
    if (req.user) {
      userId = req.user._id;
      userName = req.user.name || "";
      userEmail = req.user.email || "";
    }

    let changes = [];
    if (entry.changes) {
      changes = entry.changes;
    }

    await ActivityLog.create({
      user: userId,
      userName: userName,
      userEmail: userEmail,
      action: entry.action,
      target: entry.target,
      targetId: entry.targetId,
      label: entry.label || "",
      changes: changes,
      note: entry.note || "",
    });
  } catch (err) {
    console.error("Không ghi được nhật ký:", err.message);
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }
  if (Array.isArray(value) || value instanceof Date) {
    return false;
  }
  // ObjectId của Mongoose: so như chuỗi, không đi vào bên trong
  if (value._bsontype === "ObjectId" || value._bsontype === "ObjectID") {
    return false;
  }
  return true;
}

// Đổi object lồng nhau thành 1 tầng: { address: { street: "A" } } → { "address.street": "A" }
function flatten(value, prefix, result) {
  for (const key of Object.keys(value)) {
    const path = prefix + key;
    const child = value[key];
    if (isPlainObject(child)) {
      flatten(child, path + ".", result);
    } else {
      result[path] = child;
    }
  }
  return result;
}

// Giá trị để lưu vào nhật ký: ngày → chuỗi ISO, ObjectId → chuỗi, ảnh → chỉ đếm số ảnh
export function toLogValue(path, value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (path === "images" && Array.isArray(value)) {
    return value.length + " ảnh";
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "object" && value._bsontype) {
    return String(value);
  }
  return value;
}

// So dữ liệu cũ với dữ liệu mới, trả về danh sách trường đã đổi [{ field, from, to }].
// Chỉ xét các trường có trong newData (dữ liệu vừa gửi lên), để không báo nhầm trường không đụng tới.
export function diffChanges(oldData, newData) {
  const oldFlat = flatten(oldData, "", {});
  const newFlat = flatten(newData, "", {});

  const changes = [];
  for (const path of Object.keys(newFlat)) {
    const from = toLogValue(path, oldFlat[path]);
    const to = toLogValue(path, newFlat[path]);

    // Ảnh: đổi thứ tự hay thay ảnh mà số lượng giữ nguyên thì vẫn tính là đổi
    let changed = JSON.stringify(from) !== JSON.stringify(to);
    if (path === "images") {
      changed = JSON.stringify(oldFlat[path] || []) !== JSON.stringify(newFlat[path] || []);
    }

    if (changed) {
      changes.push({ field: path, from: from, to: to });
    }
  }
  return changes;
}

// Tên dễ đọc của 1 tòa: "89/6 Cách Mạng Tháng Tám, Quận 1"
export function buildingLogLabel(building) {
  if (!building) {
    return "";
  }
  const address = building.address;
  if (!address || !address.street) {
    return building.name || "";
  }
  let label = address.street;
  if (address.houseNumber) {
    label = address.houseNumber + " " + address.street;
  }
  if (address.area) {
    label = label + ", " + address.area;
  }
  return label;
}
