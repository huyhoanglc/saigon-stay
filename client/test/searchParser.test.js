// Test ô tìm nhanh: câu khách gõ → bộ lọc, và bộ lọc ↔ URL
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSearchText, parsePrice, normalizeText } from "../src/utils/searchParser.js";
import { DEFAULT_FILTERS, filtersFromSearchParams, filtersToSearchParams } from "../src/utils/homeFilters.js";

function parse(text) {
  return parseSearchText(text).filters;
}

test("bỏ dấu, chữ thường", () => {
  assert.equal(normalizeText("  Quận  Bình Thạnh "), "quan binh thanh");
  assert.equal(normalizeText("ĐƯỜNG"), "duong");
});

test("các câu thường gặp", () => {
  assert.deepEqual(parse("studio quận 3 dưới 8 triệu"), { area: "Quận 3", layout: "studio", minPrice: "", maxPrice: "8000000" });
  assert.deepEqual(parse("studio q3 duoi 8tr"), { area: "Quận 3", layout: "studio", minPrice: "", maxPrice: "8000000" });
  assert.deepEqual(parse("2pn bình thạnh 10-12 triệu"), { area: "Bình Thạnh", layout: "2br", minPrice: "10000000", maxPrice: "12000000" });
  assert.deepEqual(parse("1 phòng ngủ Q.10 từ 7tr đến 9tr"), { area: "Quận 10", layout: "1br", minPrice: "7000000", maxPrice: "9000000" });
  assert.deepEqual(parse("duplex phú nhuận"), { area: "Phú Nhuận", layout: "duplex", minPrice: "", maxPrice: "" });
  assert.deepEqual(parse("2BR District 10 10-15m"), { area: "Quận 10", layout: "2br", minPrice: "10000000", maxPrice: "15000000" });
});

test("gợi ý mẫu ở trang chủ đều đọc được", async () => {
  const fs = await import("node:fs");
  for (const lang of ["vi", "en"]) {
    const json = JSON.parse(fs.readFileSync(new URL("../src/i18n/locales/" + lang + ".json", import.meta.url), "utf8"));
    for (const example of json.home.searchExamples) {
      assert.equal(parseSearchText(example).found, true, lang + ": " + example);
    }
  }
});

test("quận số: q1 không khớp nhầm q10, số của quận không bị đọc thành giá", () => {
  assert.equal(parse("q10").area, "Quận 10");
  assert.equal(parse("quan 1 va quan 3").area, "Quận 1,Quận 3");
  assert.deepEqual(parse("quận 7"), { area: "Quận 7", layout: "", minPrice: "", maxPrice: "" });
});

test("giá: nhiều cách viết", () => {
  assert.deepEqual(parsePrice("duoi 8"), { minPrice: null, maxPrice: 8000000 });
  assert.deepEqual(parsePrice("8tr5"), { minPrice: null, maxPrice: 8500000 });
  assert.deepEqual(parsePrice("toi da 8,5 trieu"), { minPrice: null, maxPrice: 8500000 });
  assert.deepEqual(parsePrice("tren 10tr"), { minPrice: 10000000, maxPrice: null });
  assert.deepEqual(parsePrice("7 - 9"), { minPrice: 7000000, maxPrice: 9000000 });
  assert.deepEqual(parsePrice("9-7tr"), { minPrice: 7000000, maxPrice: 9000000 });
  assert.deepEqual(parsePrice("8500k"), { minPrice: null, maxPrice: 8500000 });
  assert.deepEqual(parsePrice("duoi 8000000"), { minPrice: null, maxPrice: 8000000 });
  // Số không đơn vị, không chữ dưới / trên: không đoán
  assert.deepEqual(parsePrice("phong 30m2"), { minPrice: null, maxPrice: null });
});

test("không đọc được gì thì found = false (web sẽ nhờ AI)", () => {
  assert.equal(parseSearchText("gần chợ Bến Thành, yên tĩnh").found, false);
  assert.equal(parseSearchText("").found, false);
});

test("bộ lọc ↔ URL: giữ nguyên khi đi một vòng, bỏ giá trị mặc định", () => {
  const filters = { ...DEFAULT_FILTERS, area: "Quận 3,Quận 10", layout: "1br", maxPrice: "9000000", sort: "price_asc" };
  const params = filtersToSearchParams(filters, 2);
  assert.deepEqual(params, { area: "Quận 3,Quận 10", layout: "1br", maxPrice: "9000000", sort: "price_asc", page: "2" });
  const back = filtersFromSearchParams(new URLSearchParams(params));
  assert.deepEqual(back, { filters: filters, page: 2 });

  assert.deepEqual(filtersToSearchParams(DEFAULT_FILTERS, 1), {});
  assert.deepEqual(filtersFromSearchParams(new URLSearchParams("")), { filters: DEFAULT_FILTERS, page: 1 });
});

test("URL sửa linh tinh thì bỏ qua giá trị sai", () => {
  const result = filtersFromSearchParams(new URLSearchParams("minPrice=abc&maxPrice=-5&sort=hack&page=0"));
  assert.deepEqual(result, { filters: DEFAULT_FILTERS, page: 1 });
});
