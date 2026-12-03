import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAreaList } from "../src/controllers/room.controller.js";

test("danh sách khu vực: bỏ khu vực trống, sắp theo tên đúng thứ tự số", () => {
  const result = buildAreaList([
    { _id: "Quận 10", count: 97 },
    { _id: "Phú Nhuận", count: 12 },
    { _id: "Quận 3", count: 67 },
    { _id: "", count: 2 },
    { _id: null, count: 1 },
    { _id: "Quận 1", count: 38 },
  ]);
  assert.deepEqual(result, [
    { area: "Phú Nhuận", count: 12 },
    { area: "Quận 1", count: 38 },
    { area: "Quận 3", count: 67 },
    { area: "Quận 10", count: 97 },
  ]);
});
