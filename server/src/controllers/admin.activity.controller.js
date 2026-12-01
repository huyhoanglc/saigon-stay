import mongoose from "mongoose";
import ActivityLog from "../models/ActivityLog.js";
import { readString, readPaging } from "../utils/validate.js";
import { buildWordConditions } from "../utils/search.js";

const TARGETS = ["building", "room", "user", "inquiry", "import"];

// GET /api/admin/activity?target=&user=&targetId=&q=&page=&limit=
// Nhật ký thao tác, mới nhất trước. Kèm danh sách người đã từng thao tác để làm ô lọc.
export async function listActivity(req, res) {
  const query = req.query;
  const paging = readPaging(query, 10, 100);
  // Các điều kiện chung (người làm, đối tượng cụ thể, tìm kiếm). Điều kiện theo tab (target) để riêng,
  // vì số đếm trên từng tab phải tính theo các điều kiện chung, không tính tab đang chọn.
  const conditions = [];

  if (query.target && !TARGETS.includes(query.target)) {
    return res.status(400).json({ code: "FILTER_INVALID", message: "Bộ lọc không hợp lệ" });
  }

  if (query.user) {
    if (!mongoose.isValidObjectId(query.user)) {
      return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
    }
    // Đổi sẵn sang ObjectId: aggregate (đếm theo tab) không tự đổi chuỗi như find
    conditions.push({ user: new mongoose.Types.ObjectId(query.user) });
  }

  // Lịch sử của 1 tòa / 1 phòng cụ thể (link "Xem lịch sử" ở form sửa)
  if (query.targetId) {
    if (!mongoose.isValidObjectId(query.targetId)) {
      return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
    }
    conditions.push({ targetId: new mongoose.Types.ObjectId(query.targetId) });
  }

  // Tìm theo từng từ, không cần dấu: tên đối tượng, ghi chú, tên / email người làm
  const keyword = readString(query.q);
  const keywordConditions = buildWordConditions(keyword, ["label", "note", "userName", "userEmail"]);
  for (const condition of keywordConditions) {
    conditions.push(condition);
  }

  let baseFilter = {};
  if (conditions.length > 0) {
    baseFilter = { $and: conditions };
  }

  // Thêm điều kiện của tab đang chọn
  const listConditions = conditions.slice();
  if (query.target) {
    listConditions.push({ target: query.target });
  }
  let filter = {};
  if (listConditions.length > 0) {
    filter = { $and: listConditions };
  }

  // Số thao tác theo từng tab: { building: 12, room: 30, ... }
  const countRows = await ActivityLog.aggregate([
    { $match: baseFilter },
    { $group: { _id: "$target", count: { $sum: 1 } } },
  ]);
  const counts = {};
  let countAll = 0;
  for (const row of countRows) {
    counts[row._id] = row.count;
    countAll = countAll + row.count;
  }
  counts.all = countAll;

  const skip = (paging.page - 1) * paging.limit;
  const items = await ActivityLog.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(paging.limit);
  const total = await ActivityLog.countDocuments(filter);

  // Người đã từng thao tác (để chọn ở ô lọc), lấy tên mới nhất đã lưu
  const people = await ActivityLog.aggregate([
    { $match: { user: { $ne: null } } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: "$user", name: { $first: "$userName" }, email: { $first: "$userEmail" } } },
    { $sort: { name: 1 } },
  ]);
  const users = [];
  for (const person of people) {
    users.push({ id: person._id, name: person.name, email: person.email });
  }

  res.json({
    items: items,
    total: total,
    page: paging.page,
    totalPages: Math.ceil(total / paging.limit),
    users: users,
    counts: counts,
  });
}
