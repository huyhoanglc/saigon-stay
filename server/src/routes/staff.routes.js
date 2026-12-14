import { Router } from "express";
import { getStaffRoomInfo, getStaffRoomMap } from "../controllers/staff.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// Mọi API ở đây trả thông tin ẩn (số nhà, tọa độ thật, liên hệ chủ nhà, hoa hồng):
// bắt buộc đăng nhập và là nhân viên. Khách (guest) nhận 403.
router.use(requireAuth, requireRole("sale", "editor", "admin"));

router.get("/rooms/info", getStaffRoomInfo);
router.get("/rooms/map", getStaffRoomMap);

export default router;
