import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { requireRole } from "../src/middleware/auth.js";
import { BUILDING_FIELDS, DETAIL_BUILDING_FIELDS } from "../src/controllers/room.controller.js";

function readSource(path) {
  return fs.readFileSync(new URL(path, import.meta.url), "utf8");
}

test("API nhân viên: mọi route bắt buộc đăng nhập + quyền sale / editor / admin", () => {
  const route = readSource("../src/routes/staff.routes.js");
  // Chặn ở router.use, đặt TRƯỚC mọi route
  const guardIndex = route.indexOf('router.use(requireAuth, requireRole("sale", "editor", "admin"));');
  assert.ok(guardIndex > -1);
  assert.ok(guardIndex < route.indexOf("router.get("));

  const index = readSource("../src/index.js");
  assert.ok(index.includes('app.use("/api/staff", staffRoutes);'));
  // Không được gắn vào API công khai / v1
  assert.ok(!index.includes('app.use("/api/v1/staff"'));
});

test("requireRole của API nhân viên: khách (guest) bị 403, sale / editor / admin đi tiếp", () => {
  const check = requireRole("sale", "editor", "admin");

  function run(role) {
    const result = { status: 0, nextCalled: false };
    const res = {
      status(code) {
        result.status = code;
        return this;
      },
      json() {
        return this;
      },
    };
    check({ user: { role: role } }, res, () => {
      result.nextCalled = true;
    });
    return result;
  }

  const guest = run("guest");
  assert.equal(guest.status, 403);
  assert.equal(guest.nextCalled, false);
  for (const role of ["sale", "editor", "admin"]) {
    assert.equal(run(role).nextCalled, true);
  }
});

test("API công khai vẫn không lấy số nhà, liên hệ, tọa độ thật của tòa", () => {
  for (const fields of [BUILDING_FIELDS, DETAIL_BUILDING_FIELDS]) {
    const list = fields.split(" ");
    assert.ok(!list.includes("address"));
    assert.ok(!list.includes("address.houseNumber"));
    assert.ok(!list.includes("+address.houseNumber"));
    assert.ok(!list.includes("contact"));
    assert.ok(!list.includes("location"));
  }
  // Controller công khai không được dùng dấu "+" để lấy trường ẩn
  const publicController = readSource("../src/controllers/room.controller.js");
  assert.ok(!publicController.includes("+address.houseNumber"));
  assert.ok(!publicController.includes("+contact"));
  assert.ok(!publicController.includes("+commission"));
});
