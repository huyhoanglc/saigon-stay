// Ghi đề xuất đã được "ok" vào DB, và hoàn tác. Mọi thay đổi đều có trong Nhật ký của trang admin.
import Building from "../models/Building.js";
import Room from "../models/Room.js";
import { buildProjectCode, cleanDistrict } from "../import/roHang.js";
import { logActivity, toLogValue } from "../utils/activityLog.js";
import { deleteUnusedImages, findRemovedImages } from "../utils/cloudinary.js";
import { syncStreets } from "../utils/geocode.js";
import { isSameValue, readField } from "./buildPlan.js";
import { copyPhotos, replacePhotos } from "./photos.js";

const NOTE_APPLY = "Từ tin nhắn Zalo";
const NOTE_UNDO = "Hoàn tác từ Zalo";
const CHANGED_MESSAGE = "dữ liệu vừa bị sửa ở nơi khác nên tao chưa đụng vào gì. ";

// null nghĩa là trước đó chưa có giá trị → xoá trường đó đi
function toMongoUpdate(values) {
  const set = {};
  const unset = {};
  for (const field of Object.keys(values)) {
    if (values[field] === null) {
      unset[field] = 1;
    } else {
      set[field] = values[field];
    }
  }
  return { $set: set, $unset: unset };
}

function stillMatches(doc, expected) {
  for (const field of Object.keys(expected)) {
    if (!isSameValue(readField(doc, field), expected[field])) {
      return false;
    }
  }
  return true;
}

// Dữ liệu còn đúng như lúc bot đọc không (admin có thể vừa sửa trên web)?
// Kiểm tra hết trước, có gì lệch thì không ghi gì cả. side: "before" (sắp ghi) | "after" (sắp hoàn tác)
async function isUnchanged(proposal, plan, side) {
  for (const update of plan.updates) {
    const room = await Room.findById(update.roomId).select("+commission").lean();
    if (!room || !stillMatches(room, update[side])) {
      return false;
    }
  }
  if (plan.building && !proposal.newBuilding) {
    const building = await Building.findById(proposal.building).lean();
    if (!building || !stillMatches(building, plan.building[side])) {
      return false;
    }
  }
  return true;
}

async function writeChange(req, Model, target, id, label, change, from, to, note) {
  await Model.updateOne({ _id: id }, toMongoUpdate(change[to]), { runValidators: true });
  const changes = [];
  for (const field of Object.keys(change.after)) {
    changes.push({
      field: field,
      from: toLogValue(field, change[from][field]),
      to: toLogValue(field, change[to][field]),
    });
  }
  await logActivity(req, { action: "update", target: target, targetId: id, label: label, changes: changes, note: note });
}

async function writeUpdates(req, proposal, plan, from, to, note) {
  for (const update of plan.updates) {
    const label = "Phòng " + update.code + " · " + proposal.address;
    await writeChange(req, Room, "room", update.roomId, label, update, from, to, note);
  }
  if (plan.building && !proposal.newBuilding) {
    await writeChange(req, Building, "building", proposal.building, proposal.address, plan.building, from, to, note);
  }
}

// Tòa mới: 2 căn cùng 1 tòa mới thì căn thứ hai dùng lại tòa vừa tạo.
// Mã dự án tính giống file Excel rổ hàng, để sau này nhập Excel không tạo trùng tòa.
async function findOrCreateBuilding(req, proposal, plan) {
  const address = proposal.newBuilding;
  const existing = await Building.findOne({
    "address.houseNumber": address.houseNumber,
    "address.street": address.street,
    "address.area": address.area,
  });
  if (existing) {
    return existing._id;
  }

  // Trùng mã với tòa khác (2 tên đường viết tắt giống nhau) thì để trống mã
  let projectCode = buildProjectCode(address.houseNumber, address.street, cleanDistrict(address.area));
  if (await Building.exists({ projectCode: projectCode })) {
    projectCode = undefined;
  }
  const data = {
    // Không ghi số nhà vào tên vì tên hiện cho khách
    name: address.street + ", " + address.area,
    projectCode: projectCode,
    address: { houseNumber: address.houseNumber, street: address.street, area: address.area },
    fees: {},
  };
  if (plan.building) {
    for (const field of Object.keys(plan.building.after)) {
      if (field.startsWith("fees.")) {
        data.fees[field.slice("fees.".length)] = plan.building.after[field];
      } else {
        data[field] = plan.building.after[field];
      }
    }
  }
  const building = await Building.create(data);
  proposal.createdBuilding = building._id;
  await logActivity(req, {
    action: "create",
    target: "building",
    targetId: building._id,
    label: proposal.address,
    note: NOTE_APPLY,
  });
  // Tra tọa độ tên đường mới cho bản đồ, chạy nền
  syncStreets();
  return building._id;
}

// Trả về { problem: "" nếu xong hoặc lý do không làm được, failedPhotos: số ảnh không lưu được }
export async function applyProposal(req, proposal) {
  const plan = JSON.parse(proposal.plan);
  if (proposal.photos.length === 0) {
    return { problem: await writePlan(req, proposal, plan), failedPhotos: 0 };
  }

  // Dữ liệu đã lệch thì khỏi tải ảnh. writePlan kiểm tra lại lần nữa vì tải ảnh mất một lúc
  if (!(await isUnchanged(proposal, plan, "before"))) {
    return { problem: CHANGED_MESSAGE + "Gửi lại tin kèm ảnh để tao đọc lại.", failedPhotos: 0 };
  }
  const copied = await copyPhotos(proposal.photos);
  if (copied.size === 0) {
    return { problem: "không lưu được ảnh nào nên tao chưa ghi gì. Gửi lại tin kèm ảnh giúp tao.", failedPhotos: 0 };
  }
  replacePhotos(plan, proposal.photos, copied);
  // Lưu link Cloudinary vào kế hoạch để hoàn tác biết ảnh nào là của lần ghi này
  proposal.plan = JSON.stringify(plan);
  const problem = await writePlan(req, proposal, plan);
  if (problem !== "") {
    await deleteUnusedImages([...copied.values()]);
  }
  return { problem: problem, failedPhotos: proposal.photos.length - copied.size };
}

async function writePlan(req, proposal, plan) {
  if (!(await isUnchanged(proposal, plan, "before"))) {
    return CHANGED_MESSAGE + "Gửi lại tin để tao đọc lại.";
  }

  if (proposal.newBuilding) {
    proposal.building = await findOrCreateBuilding(req, proposal, plan);
  }
  const codes = plan.creates.map((room) => room.code);
  if (codes.length > 0 && (await Room.exists({ building: proposal.building, code: { $in: codes } }))) {
    return "phòng " + codes.join(", ") + " vừa có người tạo. Gửi lại tin để tao đọc lại.";
  }

  // Lưu ngay những gì đã tạo, để lỡ lỗi giữa chừng vẫn biết mà hoàn tác
  proposal.state = "applied";
  await proposal.save();
  for (const data of plan.creates) {
    const room = await Room.create({ ...data, building: proposal.building });
    proposal.createdRooms.push(room._id);
    await proposal.save();
    await logActivity(req, {
      action: "create",
      target: "room",
      targetId: room._id,
      label: "Phòng " + room.code + " · " + proposal.address,
      note: NOTE_APPLY,
    });
  }
  await writeUpdates(req, proposal, plan, "before", "after", NOTE_APPLY);
  return "";
}

// Chưa ai sửa gì từ lúc tạo
function isUntouched(doc) {
  return doc.updatedAt.getTime() === doc.createdAt.getTime();
}

export async function undoProposal(req, proposal) {
  const plan = JSON.parse(proposal.plan);
  if (!(await isUnchanged(proposal, plan, "after"))) {
    return CHANGED_MESSAGE + "Mày sửa tay trên trang admin.";
  }
  // Phòng bot tạo mà admin đã bổ sung thêm (ảnh, loại phòng, cho hiện...) thì không xoá
  const createdRooms = await Room.find({ _id: { $in: proposal.createdRooms } });
  for (const room of createdRooms) {
    if (!isUntouched(room)) {
      return "phòng " + room.code + " đã được sửa thêm nên tao không xoá. Mày xử lý trên trang admin.";
    }
  }

  for (const room of createdRooms) {
    await Room.deleteOne({ _id: room._id });
    await logActivity(req, {
      action: "delete",
      target: "room",
      targetId: room._id,
      label: "Phòng " + room.code + " · " + proposal.address,
      note: NOTE_UNDO,
    });
  }
  await writeUpdates(req, proposal, plan, "after", "before", NOTE_UNDO);

  // Tòa bot tạo: chỉ xoá khi không còn phòng nào và chưa ai sửa
  if (proposal.createdBuilding) {
    const building = await Building.findById(proposal.createdBuilding);
    const hasRooms = await Room.exists({ building: proposal.createdBuilding });
    if (building && !hasRooms && isUntouched(building)) {
      await Building.deleteOne({ _id: building._id });
      await logActivity(req, {
        action: "delete",
        target: "building",
        targetId: building._id,
        label: proposal.address,
        note: NOTE_UNDO,
      });
    }
  }
  proposal.state = "undone";
  await proposal.save();

  // Ảnh của lần ghi này không còn phòng nào dùng thì xoá trên Cloudinary
  const images = plan.creates.flatMap((room) => room.images || []);
  for (const update of plan.updates) {
    if (update.after.images) {
      images.push(...findRemovedImages(update.after.images, update.before.images || []));
    }
  }
  await deleteUnusedImages([...new Set(images)]);
  return "";
}
