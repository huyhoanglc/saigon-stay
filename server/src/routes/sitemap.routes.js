import { Router } from "express";
import { getRoomsSitemap } from "../controllers/sitemap.controller.js";

const router = Router();

router.get("/rooms.xml", getRoomsSitemap);

export default router;
