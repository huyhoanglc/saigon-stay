import { Router } from "express";
import { listRooms, getRoom, getRoomMap } from "../controllers/room.controller.js";

const router = Router();

router.get("/", listRooms);
// Đặt trước "/:id", nếu không Express sẽ hiểu "map" là id phòng
router.get("/map", getRoomMap);
router.get("/:id", getRoom);

export default router;
