import mongoose from "mongoose";
import User from "../models/User.js";
import LoginAttempt from "../models/LoginAttempt.js";
import { deleteUnusedImages } from "../utils/cloudinary.js";
import { readString, readPaging } from "../utils/validate.js";
import { buildWordConditions } from "../utils/search.js";
import { normalizeStaffCode, saveWithNewStaffCode } from "../utils/staff.js";
import { sendPasswordEmail } from "../utils/passwordToken.js";
import { logActivity, diffChanges } from "../utils/activityLog.js";

// Tên dễ đọc của 1 user cho nhật ký: "Huy Staff (huy@gmail.com)"
function userLogLabel(user) {
  if (user.email) {
    return user.name + " (" + user.email + ")";
  }
  return user.name;
}

const ROLES = ["guest", "sale", "editor", "admin"];
// Vai trò của nhân viên (được cấp mã nhân viên)
const STAFF_ROLES = ["sale", "editor", "admin"];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Số di động Việt Nam: 0 hoặc +84, sau đó là đầu 3/5/7/8/9 và 8 số
const PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

function sendError(res, status, code, message) {
  return res.status(status).json({ code: code, message: message });
}

// Mã nhân viên đã có người khác dùng chưa (excludeId: bỏ qua chính người đang sửa)
async function isStaffCodeTaken(code, excludeId) {
  const filter = { staffCode: code };
  if (excludeId) {
    filter._id = { $ne: excludeId };
  }
  const existing = await User.exists(filter);
  return Boolean(existing);
}

// Chỉ trả về các trường an toàn (không có password, tokenVersion).
// Lưu ý: user phải được lấy kèm .select("+password") thì pendingInvite mới đúng.
function toAdminUser(user) {
  // Chờ kích hoạt: chưa đặt mật khẩu và cũng không đăng nhập bằng Google / Zalo
  let pendingInvite = false;
  if (!user.password && !user.googleId && !user.zaloId) {
    pendingInvite = true;
  }

  return {
    pendingInvite: pendingInvite,
    id: user._id,
    name: user.name,
    email: user.email || "",
    phone: user.phone || "",
    staffCode: user.staffCode || "",
    avatar: user.avatar || "",
    google: Boolean(user.googleId),
    zalo: Boolean(user.zaloId),
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

// GET /api/admin/users?q=&role=&page=&limit=   (role: guest | sale | admin | staff)
export async function listUsers(req, res) {
  const query = req.query;
  const paging = readPaging(query, 10, 100);
  const filter = {};

  // role=staff: gộp sale + admin (tab "Nhân viên" ở trang Người dùng)
  if (query.role === "staff") {
    filter.role = { $in: STAFF_ROLES };
  } else if (query.role) {
    if (!ROLES.includes(query.role)) {
      return res
        .status(400)
        .json({ code: "ROLE_INVALID", message: "Vai trò không hợp lệ" });
    }
    filter.role = query.role;
  }

  // Tìm theo từng từ, không cần dấu: tên, email, mã nhân viên, số điện thoại
  const keyword = readString(query.q);
  const keywordConditions = buildWordConditions(keyword, ["name", "email", "staffCode", "phone"]);
  if (keywordConditions.length > 0) {
    filter.$and = keywordConditions;
  }

  const skip = (paging.page - 1) * paging.limit;
  const users = await User.find(filter)
    .select("+password")
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(paging.limit);
  const total = await User.countDocuments(filter);

  const items = [];
  for (const user of users) {
    items.push(toAdminUser(user));
  }

  res.json({
    items: items,
    total: total,
    page: paging.page,
    totalPages: Math.ceil(total / paging.limit),
  });
}

// PATCH /api/admin/users/:id  body: { role?, isActive?, staffCode? }
// staffCode: "" để tự cấp mã mới theo thứ tự, hoặc mã admin tự đặt (vd "NV012")
export async function updateUser(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return res
      .status(400)
      .json({ code: "INVALID_ID", message: "ID không hợp lệ" });
  }

  let body = req.body;
  if (!body) {
    body = {};
  }

  const changes = {};

  if (body.role !== undefined) {
    if (!ROLES.includes(body.role)) {
      return res
        .status(400)
        .json({ code: "ROLE_INVALID", message: "Vai trò không hợp lệ" });
    }
    changes.role = body.role;
  }

  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      return res.status(400).json({
        code: "VALIDATION_ERROR",
        message: "isActive phải là true/false",
      });
    }
    changes.isActive = body.isActive;
  }

  let newStaffCode = undefined;
  if (body.staffCode !== undefined) {
    if (body.staffCode !== "") {
      newStaffCode = normalizeStaffCode(body.staffCode);
      if (!newStaffCode) {
        return sendError(res, 400, "STAFF_CODE_INVALID", "Mã nhân viên không hợp lệ");
      }
      if (await isStaffCodeTaken(newStaffCode, id)) {
        return sendError(res, 409, "STAFF_CODE_EXISTS", "Mã nhân viên đã có người dùng");
      }
    }
    changes.staffCode = newStaffCode;
  }

  if (Object.keys(changes).length === 0) {
    return res
      .status(400)
      .json({ code: "NOTHING_TO_UPDATE", message: "Không có gì để cập nhật" });
  }

  // Admin không được tự hạ quyền hoặc tự khoá mình, tránh hệ thống không còn ai quản trị
  const isSelf = String(req.user._id) === id;
  if (isSelf) {
    let changesSelf = false;
    if (changes.role !== undefined && changes.role !== "admin") {
      changesSelf = true;
    }
    if (changes.isActive === false) {
      changesSelf = true;
    }
    if (changesSelf) {
      return res.status(400).json({
        code: "CANNOT_CHANGE_SELF",
        message: "Không thể tự hạ quyền hoặc tự khoá tài khoản của mình",
      });
    }
  }

  const user = await User.findById(id).select("+password");
  if (!user) {
    return res
      .status(404)
      .json({ code: "USER_NOT_FOUND", message: "Không tìm thấy người dùng" });
  }

  // Nhớ giá trị cũ để ghi nhật ký
  const oldData = { role: user.role, isActive: user.isActive, staffCode: user.staffCode };

  // Chỉ tính là thay đổi khi giá trị mới khác giá trị cũ
  let hasChanged = false;
  if (changes.role !== undefined && changes.role !== user.role) {
    user.role = changes.role;
    hasChanged = true;
  }
  if (changes.isActive !== undefined && changes.isActive !== user.isActive) {
    user.isActive = changes.isActive;
    hasChanged = true;
  }

  if (hasChanged) {
    // Tăng tokenVersion để user đó bị đăng xuất, đăng nhập lại sẽ nhận quyền mới
    user.tokenVersion = user.tokenVersion + 1;
  }

  // Đổi mã nhân viên không cần đăng xuất người đó
  if ("staffCode" in changes && changes.staffCode !== undefined) {
    user.staffCode = changes.staffCode;
  }

  // Thành nhân viên (sale / admin) mà chưa có mã, hoặc admin bấm "cấp mã tự động" → tự cấp mã
  const askedAutoCode = "staffCode" in changes && changes.staffCode === undefined;
  const isStaffWithoutCode = STAFF_ROLES.includes(user.role) && !user.staffCode;
  if (askedAutoCode || isStaffWithoutCode) {
    await saveWithNewStaffCode(user);
  } else {
    await user.save();
  }

  const logChanges = diffChanges(oldData, {
    role: user.role,
    isActive: user.isActive,
    staffCode: user.staffCode,
  });
  if (logChanges.length > 0) {
    await logActivity(req, {
      action: "update",
      target: "user",
      targetId: user._id,
      label: userLogLabel(user),
      changes: logChanges,
    });
  }

  res.json({ user: toAdminUser(user) });
}

// POST /api/admin/users  body: { name, email, phone?, role, staffCode? }
// Admin tạo tài khoản nhân viên rồi gửi email mời. Nhân viên bấm link trong email để tự đặt mật khẩu,
// admin không bao giờ biết mật khẩu. Gửi mail lỗi thì trả link về để admin tự gửi cho nhân viên.
export async function createStaff(req, res) {
  let body = req.body;
  if (!body) {
    body = {};
  }

  const name = readString(body.name);
  if (name === "") {
    return sendError(res, 400, "NAME_REQUIRED", "Thiếu họ tên");
  }
  if (name.length > 100) {
    return sendError(res, 400, "NAME_TOO_LONG", "Họ tên quá dài");
  }

  const email = readString(body.email).toLowerCase();
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return sendError(res, 400, "EMAIL_INVALID", "Email không hợp lệ");
  }

  // Bỏ dấu cách, dấu chấm, gạch ngang. Để trống cũng được.
  const phone = readString(body.phone).replace(/[\s.-]/g, "");
  if (phone !== "" && !PHONE_REGEX.test(phone)) {
    return sendError(res, 400, "PHONE_INVALID", "Số điện thoại không hợp lệ");
  }

  if (!STAFF_ROLES.includes(body.role)) {
    return sendError(res, 400, "ROLE_INVALID", "Vai trò không hợp lệ");
  }

  // Mã nhân viên: để trống thì tự cấp, có nhập thì kiểm tra định dạng và trùng
  let staffCode = undefined;
  const staffCodeInput = readString(body.staffCode);
  if (staffCodeInput !== "") {
    staffCode = normalizeStaffCode(staffCodeInput);
    if (!staffCode) {
      return sendError(res, 400, "STAFF_CODE_INVALID", "Mã nhân viên không hợp lệ");
    }
    if (await isStaffCodeTaken(staffCode, null)) {
      return sendError(res, 409, "STAFF_CODE_EXISTS", "Mã nhân viên đã có người dùng");
    }
  }

  // Email đã có tài khoản (vd nhân viên tự đăng ký trước) → nâng quyền ở danh sách, không tạo trùng
  const existing = await User.exists({ email: email });
  if (existing) {
    return sendError(res, 409, "EMAIL_EXISTS", "Email đã được sử dụng");
  }

  // Chưa có mật khẩu: nhân viên tự đặt qua link trong email
  const user = new User({
    name: name,
    email: email,
    phone: phone,
    role: body.role,
  });

  if (staffCode) {
    user.staffCode = staffCode;
    await user.save();
  } else {
    await saveWithNewStaffCode(user);
  }

  await logActivity(req, {
    action: "create",
    target: "user",
    targetId: user._id,
    label: userLogLabel(user),
    note: "Tạo tài khoản " + user.role + ", mã " + user.staffCode,
  });

  const mail = await sendPasswordEmail(user, "invite", req.user.name);
  res.status(201).json(buildMailResponse(user, mail));
}

// Gửi mail thành công thì không trả link (không cần thiết, giữ bí mật).
// Gửi lỗi thì trả link + mã lỗi để admin biết và tự gửi link cho nhân viên.
function buildMailResponse(user, mail) {
  const result = {
    user: toAdminUser(user),
    emailSent: mail.emailSent,
  };
  if (!mail.emailSent) {
    result.link = mail.link;
    result.mailError = mail.errorCode;
  }
  return result;
}

// POST /api/admin/users/:id/password-email
// Gửi email cho nhân viên: chưa có mật khẩu thì gửi lại lời mời, có rồi thì gửi link đặt lại mật khẩu.
// Mật khẩu cũ vẫn dùng được cho tới khi nhân viên đặt mật khẩu mới qua link.
export async function sendUserPasswordEmail(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendError(res, 400, "INVALID_ID", "ID không hợp lệ");
  }

  // Mật khẩu của chính mình thì đổi ở trang cá nhân
  if (String(req.user._id) === id) {
    return sendError(res, 400, "CANNOT_CHANGE_SELF", "Đổi mật khẩu của mình ở trang cá nhân");
  }

  const user = await User.findById(id).select("+password");
  if (!user) {
    return sendError(res, 404, "USER_NOT_FOUND", "Không tìm thấy người dùng");
  }

  // Tài khoản Zalo không có email thì không gửi được
  if (!user.email) {
    return sendError(
      res,
      400,
      "EMAIL_REQUIRED_FOR_PASSWORD",
      "Tài khoản chưa có email nên chưa gửi được",
    );
  }

  let purpose = "reset";
  if (!user.password) {
    purpose = "invite";
  }

  const mail = await sendPasswordEmail(user, purpose, req.user.name);
  const result = buildMailResponse(user, mail);
  result.purpose = purpose;

  let action = "password_email";
  if (purpose === "invite") {
    action = "invite";
  }
  await logActivity(req, {
    action: action,
    target: "user",
    targetId: user._id,
    label: userLogLabel(user),
  });
  res.json(result);
}

// DELETE /api/admin/users/:id
// Xoá hẳn 1 tài khoản (vd nhân viên nghỉ, hoặc tạo nhầm muốn tạo lại với cùng email).
// Chặn: tự xoá mình, xoá admin cuối cùng (hệ thống sẽ không còn ai quản trị).
// Yêu cầu tư vấn cũ vẫn giữ nguyên mã nhân viên khách đã điền, chỉ không còn hiện tên.
export async function deleteUser(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return sendError(res, 400, "INVALID_ID", "ID không hợp lệ");
  }

  if (String(req.user._id) === id) {
    return sendError(res, 400, "CANNOT_DELETE_SELF", "Không thể tự xoá tài khoản của mình");
  }

  const user = await User.findById(id);
  if (!user) {
    return sendError(res, 404, "USER_NOT_FOUND", "Không tìm thấy người dùng");
  }

  if (user.role === "admin") {
    const adminCount = await User.countDocuments({ role: "admin" });
    if (adminCount <= 1) {
      return sendError(res, 400, "LAST_ADMIN", "Không thể xoá admin cuối cùng");
    }
  }

  await User.deleteOne({ _id: user._id });

  // Dọn thêm: khoá đăng nhập sai của email này, và ảnh đại diện đã upload lên Cloudinary
  // (ảnh Google / Zalo không thuộc Cloudinary của mình nên hàm xoá tự bỏ qua)
  if (user.email) {
    await LoginAttempt.deleteOne({ email: user.email });
  }
  if (user.avatar) {
    await deleteUnusedImages([user.avatar]);
  }

  let note = "Vai trò " + user.role;
  if (user.staffCode) {
    note = note + ", mã " + user.staffCode;
  }
  await logActivity(req, {
    action: "delete",
    target: "user",
    targetId: user._id,
    label: userLogLabel(user),
    note: note,
  });

  res.json({ code: "USER_DELETED" });
}
