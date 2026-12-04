import express, { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getStats } from "../controllers/admin.stats.controller.js";
import {
  listBuildings,
  getBuilding,
  createBuilding,
  updateBuilding,
  deleteBuilding,
} from "../controllers/admin.building.controller.js";
import {
  listRooms,
  getRoom,
  createRoom,
  updateRoom,
  patchRoom,
  deleteRoom,
  setGroupImages,
} from "../controllers/admin.room.controller.js";
import {
  listInquiries,
  updateInquiryStatus,
} from "../controllers/admin.inquiry.controller.js";
import {
  createUploadSignature,
  cleanupUploads,
} from "../controllers/upload.controller.js";
import {
  listUsers,
  updateUser,
  createStaff,
  sendUserPasswordEmail,
  deleteUser,
} from "../controllers/admin.user.controller.js";
import { importRoHang } from "../controllers/admin.import.controller.js";
import { listImages, listRoomImages, importImage } from "../controllers/admin.drive.controller.js";
import { listActivity } from "../controllers/admin.activity.controller.js";
import { getAiOverview, testAi, patchAiSettings } from "../controllers/admin.ai.controller.js";
import {
  listStreets,
  updateStreetLocation,
  regeocodeStreet,
} from "../controllers/admin.street.controller.js";

const router = Router();

// Mọi API bên dưới đều bắt buộc đăng nhập, là admin hoặc editor (nhân viên cập nhật dữ liệu).
// Riêng quản lý user và nhật ký thì chỉ admin (xem onlyAdmin bên dưới), để editor
// không khoá / đổi quyền được ai.
router.use(requireAuth, requireRole("admin", "editor"));
const onlyAdmin = requireRole("admin");

router.get("/stats", getStats);

router.get("/buildings", listBuildings);
router.get("/buildings/:id", getBuilding);
router.post("/buildings", createBuilding);
router.put("/buildings/:id", updateBuilding);
router.delete("/buildings/:id", deleteBuilding);

router.get("/rooms", listRooms);
router.get("/rooms/:id", getRoom);
router.post("/rooms", createRoom);
router.put("/rooms/:id", updateRoom);
router.patch("/rooms/:id", patchRoom);
router.delete("/rooms/:id", deleteRoom);
router.put("/rooms/:id/group-images", setGroupImages);

// Tuyến đường cho bản đồ công khai: xem / sửa tọa độ ghim
router.get("/streets", listStreets);
router.patch("/streets/:id", updateStreetLocation);
router.post("/streets/:id/geocode", regeocodeStreet);

router.get("/inquiries", listInquiries);
router.patch("/inquiries/:id", updateInquiryStatus);

router.get("/users", onlyAdmin, listUsers);
router.post("/users", onlyAdmin, createStaff);
router.patch("/users/:id", onlyAdmin, updateUser);
router.post("/users/:id/password-email", onlyAdmin, sendUserPasswordEmail);
router.delete("/users/:id", onlyAdmin, deleteUser);

// Tab "Quản lý AI": trạng thái, thử kết nối, thống kê, công tắc bật / tắt (chỉ admin)
router.get("/ai", onlyAdmin, getAiOverview);
router.post("/ai/test", onlyAdmin, testAi);
router.patch("/ai/settings", onlyAdmin, patchAiSettings);

router.get("/activity", onlyAdmin, listActivity);

router.post("/uploads/signature", createUploadSignature);
router.post("/uploads/cleanup", cleanupUploads);

// Lấy ảnh từ thư mục Google Drive
router.get("/drive/images", listImages);
router.get("/drive/rooms/:id/images", listRoomImages);
router.post("/drive/images/:id/import", importImage);

// Nhập file Excel rổ hàng. Body là file .xlsx gửi thẳng (không phải JSON).
router.post(
  "/import/rohang",
  express.raw({ type: "application/octet-stream", limit: "10mb" }),
  importRoHang,
);

export default router;
