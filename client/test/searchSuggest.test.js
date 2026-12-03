// Test gợi ý khi đang gõ ở ô tìm nhanh (utils/searchSuggest.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSuggestions } from "../src/utils/searchSuggest.js";

// Khu vực đang có phòng (giống dữ liệu GET /api/rooms/areas)
const AREAS = [
  { area: "Quận 1", count: 38 },
  { area: "Quận 3", count: 67 },
  { area: "Quận 10", count: 97 },
  { area: "Quận 11", count: 5 },
  { area: "Phú Nhuận", count: 12 },
  { area: "Tân Bình", count: 15 },
];

// Gọn kết quả thành "khu vực/loại/giá từ/giá tới" cho dễ so
function short(text) {
  return buildSuggestions(text, AREAS).map((f) => [f.area, f.layout, f.minPrice, f.maxPrice].join("/"));
}

test("ô trống hoặc gõ linh tinh thì không gợi ý", () => {
  assert.deepEqual(short(""), []);
  assert.deepEqual(short("   "), []);
  assert.deepEqual(short("xyz"), []);
});

test("đoán khu vực từ vài chữ đầu, khu vực nhiều phòng đứng trước, tối đa 5 gợi ý", () => {
  const result = short("q");
  assert.equal(result.length, 5);
  assert.equal(result[0], "Quận 10///");
  assert.equal(result[1], "Quận 3///");
  assert.deepEqual(short("tân b"), ["Tân Bình///"]);
  assert.deepEqual(short("p"), ["Phú Nhuận///"]);
});

test("chỉ gợi ý khu vực đang có phòng", () => {
  // Bình Thạnh có trong AREAS của web nhưng không có trong dữ liệu → không gợi ý
  assert.deepEqual(short("bình th"), []);
});

test("gõ 'quận 1' thì vẫn gợi ý Quận 10, 11; chữ '1' không bị đoán thành 1 phòng ngủ", () => {
  assert.deepEqual(short("quận 1"), ["Quận 1///", "Quận 10///", "Quận 11///"]);
});

test("đoán loại phòng và giá dựa trên phần đã hiểu", () => {
  assert.deepEqual(short("stu"), ["/studio//"]);
  assert.deepEqual(short("q3 1p"), ["Quận 3///", "Quận 3/1br//"]);
  assert.deepEqual(short("q3 du"), [
    "Quận 3///",
    "Quận 3/duplex//",
    "Quận 3///5000000",
    "Quận 3///8000000",
    "Quận 3///10000000",
  ]);
  assert.deepEqual(short("studio tr").slice(1), ["/studio/8000000/", "/studio/10000000/", "/studio/15000000/"]);
  assert.deepEqual(short("studio 8"), ["/studio//", "/studio//8000000", "/studio/8000000/"]);
});

test("gõ xong 1 chữ (có dấu cách) thì gợi ý thêm mức giá hay dùng", () => {
  assert.deepEqual(short("q3 "), ["Quận 3///", "Quận 3///8000000", "Quận 3///10000000"]);
});

test("không có gợi ý nào trùng nhau", () => {
  for (const text of ["q", "quận 1", "q3 du", "studio q", "1"]) {
    const result = short(text);
    assert.equal(new Set(result).size, result.length, text);
  }
});

test("đoán khu vực theo cả cụm đang gõ: 'Bình T' không được khớp nhầm 'Tân Bình'", () => {
  // Bình Thạnh / Bình Tân chưa có phòng nên không gợi ý gì, nhưng tuyệt đối không ra Tân Bình
  assert.deepEqual(short("Bình T"), []);
  assert.deepEqual(short("bình"), []);
  // Có Bình Thạnh trong dữ liệu thì gõ "Bình T" phải ra Bình Thạnh
  const withBinhThanh = [...AREAS, { area: "Bình Thạnh", count: 3 }];
  const result = buildSuggestions("Bình T", withBinhThanh).map((f) => f.area);
  assert.deepEqual(result, ["Bình Thạnh"]);
});

test("chữ thừa phía trước không cản việc đoán loại phòng / giá", () => {
  assert.deepEqual(short("gan 1p"), ["/1br//"]);
  assert.ok(short("nha du").includes("///8000000"));
});
