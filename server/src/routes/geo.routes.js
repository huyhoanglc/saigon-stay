import { Router } from "express";
import { getGeoShape } from "../controllers/geo.controller.js";

const router = Router();

// Hình dạng khu vực cho bản đồ công khai
router.get("/shape", getGeoShape);

export default router;
