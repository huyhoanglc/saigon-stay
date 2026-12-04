import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { dateKey, lastDays, summarizeUsage } from "../src/utils/aiUsage.js";

test("ngày tính theo giờ Việt Nam (UTC+7)", () => {
  // 18:30 UTC ngày 3 = 1:30 sáng ngày 4 ở Việt Nam
  assert.equal(dateKey(new Date("2026-12-03T18:30:00Z")), "2026-12-04");
  assert.equal(dateKey(new Date("2026-12-03T10:00:00Z")), "2026-12-03");
  assert.deepEqual(lastDays(new Date("2026-12-04T05:00:00Z"), 3), ["2026-12-02", "2026-12-03", "2026-12-04"]);
});

test("gom thống kê: hôm nay, 7 ngày, lỗi theo loại; không tính lượt 'Thử kết nối'", () => {
  const days = ["2026-12-03", "2026-12-04"];
  const rows = [
    { _id: { date: "2026-12-04", feature: "search", ok: true, kind: "" }, count: 10, totalMs: 9000 },
    { _id: { date: "2026-12-04", feature: "search", ok: false, kind: "location" }, count: 3, totalMs: 1200 },
    { _id: { date: "2026-12-04", feature: "chat", ok: true, kind: "" }, count: 5, totalMs: 11000 },
    { _id: { date: "2026-12-03", feature: "chat", ok: false, kind: "quota" }, count: 2, totalMs: 300 },
    { _id: { date: "2026-12-03", feature: "chat", ok: false, kind: "la" }, count: 1, totalMs: 100 },
    { _id: { date: "2026-12-04", feature: "test", ok: true, kind: "" }, count: 4, totalMs: 4000 },
    { _id: { date: "2026-11-01", feature: "search", ok: true, kind: "" }, count: 99, totalMs: 99000 },
  ];
  const summary = summarizeUsage(rows, days);
  assert.deepEqual(summary.today, { search: { ok: 10, error: 3 }, chat: { ok: 5, error: 0 } });
  assert.deepEqual(summary.days, [
    { date: "2026-12-03", search: 0, chat: 3, errors: 3 },
    { date: "2026-12-04", search: 13, chat: 5, errors: 3 },
  ]);
  assert.deepEqual(summary.errorsByKind, { quota: 2, auth: 0, location: 3, other: 1 });
  // Trung bình chỉ tính lượt thành công của search + chat (kể cả ngoài 7 ngày vẫn nằm trong rows đã lọc ở DB)
  assert.equal(summary.avgMs, Math.round((9000 + 11000 + 99000) / (10 + 5 + 99)));
});

test("không có dữ liệu thì toàn số 0", () => {
  const summary = summarizeUsage([], ["2026-12-04"]);
  assert.deepEqual(summary.today, { search: { ok: 0, error: 0 }, chat: { ok: 0, error: 0 } });
  assert.equal(summary.avgMs, 0);
});

test("API quản lý AI chỉ admin dùng được, không bao giờ trả key / mật khẩu", () => {
  const routes = fs.readFileSync(new URL("../src/routes/admin.routes.js", import.meta.url), "utf8");
  assert.ok(routes.includes('router.get("/ai", onlyAdmin, getAiOverview);'));
  assert.ok(routes.includes('router.post("/ai/test", onlyAdmin, testAi);'));
  assert.ok(routes.includes('router.patch("/ai/settings", onlyAdmin, patchAiSettings);'));
  const controller = fs.readFileSync(new URL("../src/controllers/admin.ai.controller.js", import.meta.url), "utf8");
  // Chỉ dùng Boolean(...) cho các biến bí mật
  for (const secret of ["GEMINI_API_KEY", "GEMINI_PROXY_SECRET", "AI_ALERT_EMAIL"]) {
    const uses = controller.split("process.env." + secret).length - 1;
    const booleanUses = controller.split("Boolean(process.env." + secret + ")").length - 1;
    assert.equal(uses, booleanUses, secret);
  }
});
