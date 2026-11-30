import mongoose from "mongoose";
import ActivityLog from "../models/ActivityLog.js";
import { readString, readPaging } from "../utils/validate.js";
import { buildWordConditions } from "../utils/search.js";

const TARGETS = ["building", "room", "user", "inquiry", "import"];

// GET /api/admin/activity?target=&user=&targetId=&q=&page=&limit=
// Nhật ký thao tác, mới nhất trước. Kèm danh sách người đã từng thao tác để làm ô lọc.
export async function listActivity(req, res) {
  const query = req.query;
  const paging = readPaging(query, 20, 100);
  const conditions = [];

  if (query.target) {
    if (!TARGETS.includes(query.target)) {
      return res.status(400).json({ code: "FILTER_INVALID", message: "Bộ lọc không hợp lệ" });
    }
    conditions.push({ target: query.target });
  }

  if (query.user) {
    if (!mongoose.isValidObjectId(query.user)) {
      return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
    }
    conditions.push({ user: query.user });
  }

  // Lịch sử của 1 tòa / 1 phòng cụ thể (link "Xem lịch sử" ở form sửa)
  if (query.targetId) {
    if (!mongoose.isValidObjectId(query.targetId)) {
      return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
    }
    conditions.push({ targetId: query.targetId });
  }

  // Tìm theo từng từ, không cần dấu: tên đối tượng, ghi chú, tên / email người làm
  const keyword = readString(query.q);
  const keywordConditions = buildWordConditions(keyword, ["label", "note", "userName", "userEmail"]);
  for (const condition of keywordConditions) {
    conditions.push(condition);
  }

  let filter = {};
  if (conditions.length > 0) {
    filter = { $and: conditions };
  }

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
  });
}
