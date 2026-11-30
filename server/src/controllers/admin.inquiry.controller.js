import mongoose from "mongoose";
import Inquiry from "../models/Inquiry.js";
import User from "../models/User.js";
import Room from "../models/Room.js";
import { readPaging, readString } from "../utils/validate.js";
import { splitWords, wordToRegex } from "../utils/search.js";
import { logActivity } from "../utils/activityLog.js";

const STATUSES = ["new", "contacted", "viewed", "closed"];

// GET /api/admin/inquiries?status=&q=&page=&limit=
export async function listInquiries(req, res) {
  const query = req.query;
  const paging = readPaging(query, 10, 100);
  const filter = {};

  if (query.status) {
    if (!STATUSES.includes(query.status)) {
      return res.status(400).json({
        code: "INQUIRY_STATUS_INVALID",
        message: "Trạng thái không hợp lệ",
      });
    }
    filter.status = query.status;
  }

  // Tìm theo từng từ, không cần dấu: tên khách, số điện thoại, mã nhân viên, ghi chú, hoặc mã phòng
  const keyword = readString(query.q);
  const words = splitWords(keyword);
  if (words.length > 0) {
    const conditions = [];
    for (const word of words) {
      const regex = wordToRegex(word);
      const matchedRoomIds = await Room.distinct("_id", { code: regex });
      conditions.push({
        $or: [
          { name: regex },
          { phone: regex },
          { staffCode: regex },
          { note: regex },
          { room: { $in: matchedRoomIds } },
        ],
      });
    }
    filter.$and = conditions;
  }

  const skip = (paging.page - 1) * paging.limit;

  // Lấy kèm mã phòng và tên tòa nhà để admin biết khách hỏi phòng nào
  const inquiries = await Inquiry.find(filter)
    .populate({
      path: "room",
      select: "code title building",
      populate: { path: "building", select: "name" },
    })
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(paging.limit);
  const total = await Inquiry.countDocuments(filter);
  const items = await attachStaffNames(inquiries);

  res.json({
    items: items,
    total: total,
    page: paging.page,
    totalPages: Math.ceil(total / paging.limit),
  });
}

// PATCH /api/admin/inquiries/:id  → đổi trạng thái xử lý
export async function updateInquiryStatus(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return res
      .status(400)
      .json({ code: "INVALID_ID", message: "ID không hợp lệ" });
  }

  let status = undefined;
  if (req.body) {
    status = req.body.status;
  }
  if (!STATUSES.includes(status)) {
    return res.status(400).json({
      code: "INQUIRY_STATUS_INVALID",
      message: "Trạng thái không hợp lệ",
    });
  }

  // Lấy bản TRƯỚC khi sửa để ghi nhật ký "từ ... sang ..."
  const inquiry = await Inquiry.findByIdAndUpdate(
    id,
    { status: status },
    { returnDocument: "before" },
  );
  if (!inquiry) {
    return res.status(404).json({
      code: "INQUIRY_NOT_FOUND",
      message: "Không tìm thấy yêu cầu tư vấn",
    });
  }

  if (inquiry.status !== status) {
    let label = inquiry.phone;
    if (inquiry.name) {
      label = inquiry.name + " · " + inquiry.phone;
    }
    await logActivity(req, {
      action: "update",
      target: "inquiry",
      targetId: inquiry._id,
      label: label,
      changes: [{ field: "status", from: inquiry.status, to: status }],
    });
  }

  res.json({ id: inquiry._id, status: status });
}

// Gắn tên nhân viên theo mã khách điền ở form tư vấn (khách có thể gõ chữ thường: "nv001").
// Mã không khớp nhân viên nào thì staff = null, giao diện chỉ hiện mã khách gõ.
async function attachStaffNames(inquiries) {
  const codes = [];
  for (const inquiry of inquiries) {
    if (inquiry.staffCode) {
      codes.push(inquiry.staffCode.trim().toUpperCase());
    }
  }

  const staffByCode = {};
  if (codes.length > 0) {
    const staffList = await User.find({ staffCode: { $in: codes } }).select("name staffCode");
    for (const staff of staffList) {
      staffByCode[staff.staffCode] = { name: staff.name, code: staff.staffCode };
    }
  }

  const items = [];
  for (const inquiry of inquiries) {
    const item = inquiry.toObject();
    item.staff = null;
    if (inquiry.staffCode) {
      const found = staffByCode[inquiry.staffCode.trim().toUpperCase()];
      if (found) {
        item.staff = found;
      }
    }
    items.push(item);
  }
  return items;
}
