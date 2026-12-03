import { Router } from "express";
import { listRooms, getRoom, getRoomMap, getRoomAreas } from "../controllers/room.controller.js";

const router = Router();

router.get("/", listRooms);
// Đặt trước "/:id", nếu không Express sẽ hiểu "map" / "areas" là id phòng
router.get("/map", getRoomMap);
router.get("/areas", getRoomAreas);
router.get("/:id", getRoom);

export default router;
