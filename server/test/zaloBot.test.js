import { test } from "node:test";
import assert from "node:assert/strict";
import { splitListings, findPrices, parseListing } from "../src/zaloBot/parseMessage.js";
import { findBuildings, readNewAddress } from "../src/zaloBot/findAddress.js";
import { buildPlan, priceToCode, isEmptyPlan } from "../src/zaloBot/buildPlan.js";
import { describeLinks, describeMissingLayout, describePlan, describeUndo, readTextStyles } from "../src/zaloBot/describePlan.js";
import { readCommand, readLayoutAnswer } from "../src/zaloBot/handleMessage.js";
import { copyPhotos, replacePhotos } from "../src/zaloBot/photos.js";
import { isAllowedSender } from "../src/zaloBot/api.js";
import { isValidSecret } from "../src/routes/zaloBot.routes.js";
import { toKey } from "../src/import/roHang.js";

const NOW = new Date("2026-12-15T10:00:00Z");

function parse(text) {
  return parseListing(text, NOW);
}

function plan(text, rooms, layout, photos) {
  return buildPlan(parse(text), {}, rooms || [], layout || "", photos || []);
}

function building(houseNumber, street, area) {
  return { address: { houseNumber: houseNumber, street: street, area: area } };
}

const BUILDINGS = [
  building("400/1", "Ngô Gia Tự", "Quận 10"),
  building("436", "Ngô Gia Tự", "Quận 10"),
  building("157/15D", "Nguyễn Gia Trí", "Bình Thạnh"),
  building("284/32", "Lê Văn Sỹ", "Quận 3"),
  building("384/6", "Lê Văn Sỹ", "Quận 3"),
  building("115/52", "Lê Văn Sỹ", "Phú Nhuận"),
  building("115/52", "Lê Văn Sỹ", "Bình Thạnh"),
  building("493/58", "Cách Mạng Tháng Tám", "Quận 10"),
  building("606/56-58", "Ba Tháng Hai", "Quận 10"),
  building("18Bis/43", "Nguyễn Thị Minh Khai", "Quận 1"),
];
const STREETS = [...new Set(BUILDINGS.map((item) => item.address.street))];

function houses(text) {
  return findBuildings(text, BUILDINGS).matches.map((item) => item.address.houseNumber + " " + item.address.area);
}

function room(code, price, extra) {
  return {
    _id: "id" + code,
    code: code,
    price: price,
    status: "available",
    layout: "studio",
    images: ["https://anh"],
    window: "outside",
    ...extra,
  };
}

test("tách căn bằng === hoặc xong", () => {
  assert.deepEqual(splitListings("a\nb\n===\nc\nXong\nd"), { done: ["a\nb", "c"], rest: "d" });
  assert.deepEqual(splitListings("a\n====="), { done: ["a"], rest: "" });
  assert.deepEqual(splitListings("làm xong nội thất"), { done: [], rest: "làm xong nội thất" });
});

test("đọc các kiểu viết giá", () => {
  const cases = {
    "6tr3": [6300000],
    "giá 9,6 triệu": [9600000],
    "6tr350": [6350000],
    "6 triệu rưỡi": [6500000],
    "6 triệu 3": [6300000],
    "6tr 3 phòng": [6000000],
    "6tr/tháng": [6000000],
    "8.500.000đ": [8500000],
    8500000: [8500000],
    "0901234567": [],
    "0901.234.567": [],
    "cọc 5tr": [],
    "nước 150k": [],
  };
  for (const text of Object.keys(cases)) {
    const values = findPrices(toKey(text)).map((item) => item.value);
    assert.deepEqual(values, cases[text], text);
  }
});

test("tin thật 1: 400/1 Ngô Gia Tự, không có mã phòng", () => {
  const text = "400/1 Ngô Gia Tự Q10 \nThang máy \n6tr3";
  assert.deepEqual(houses(text), ["400/1 Quận 10"]);
  const result = plan(text);
  assert.deepEqual(result.creates, [{ code: "6tr3", price: 6300000, status: "hidden" }]);
  assert.deepEqual(result.building, { before: { hasElevator: false }, after: { hasElevator: true } });
  assert.equal(result.needLayout, true);
  const answered = plan(text, [], "studio");
  assert.equal(answered.creates[0].layout, "studio");
  assert.equal(answered.needLayout, false);
});

test("tin thật 2: 1 căn bị tách nhiều tin, địa chỉ nằm cuối, tòa chưa có", () => {
  const text =
    "Phòng 201 giá 9,6 triệu ban công rộng\nHd 1 năm cọc 1,5th hh 80%\nĐiện 4000\nNước 150k/ng\nDịch vụ 200k\n" +
    "Hỗ trợ khách 3 tháng đầu 9 tr\n284/6 Lê Văn Sỹ Q3 ";
  assert.deepEqual(houses(text), []);
  assert.deepEqual(readNewAddress(text, STREETS), { houseNumber: "284/6", street: "Lê Văn Sỹ", area: "Quận 3" });
  const result = plan(text);
  assert.deepEqual(result.creates, [
    {
      code: "201",
      price: 9600000,
      status: "hidden",
      window: "balcony",
      depositMonths: 1.5,
      minLeaseMonths: 12,
      commission: { twelveMonths: 80 },
      description: "Ưu đãi: Hỗ trợ khách 3 tháng đầu 9 tr",
    },
  ]);
  assert.deepEqual(result.building.after, {
    "fees.electricity": { pricing: "fixed", amount: 4000, unit: "kwh" },
    "fees.water": { pricing: "fixed", amount: 150000, unit: "person" },
    "fees.management": { pricing: "fixed", amount: 200000, unit: "room" },
  });
  const message = describePlan(
    { houseNumber: "284/6", street: "Lê Văn Sỹ", area: "Quận 3" },
    plan(text, [], "studio"),
    [],
    true,
    ["284/32 Lê Văn Sỹ, Quận 3"],
    "",
  );
  assert.equal(
    message,
    [
      "📋 Dự án chưa có trên web, sẽ tạo dự án mới",
      "",
      "📍 Địa chỉ: 284/6 - Lê Văn Sỹ - Quận 3",
      "🚪 Mã phòng: 201",
      "🛏️ Loại phòng: Studio",
      "💰 Giá phòng: 9.600.000đ",
      "🧾 Các chi phí: điện 4.000đ/kWh, nước 150.000đ/người, dịch vụ 200.000đ/phòng",
      "🤝 Hoa hồng: 80% (HĐ 12 tháng)",
      "📝 HĐ tối thiểu: 12 tháng",
      "📷 Số ảnh: chưa có",
      "🔐 Cọc: 1.5 tháng",
      "🪟 Cửa sổ: ban công",
      "🎁 Ưu đãi: Hỗ trợ khách 3 tháng đầu 9 tr",
      "",
      "⚠️ Gần giống đang có: 284/32 Lê Văn Sỹ, Quận 3",
      "",
      "Trả lời 1 trong 2:",
      "✅ Cập nhật",
      "❌ Từ chối",
    ].join("\n"),
  );
  // Đoạn in đậm phải khớp đúng chữ, kể cả khi có emoji phía trước
  const styled = readTextStyles(message).map((item) => message.slice(item.start, item.start + item.len));
  assert.ok(styled.includes("📍 Địa chỉ:") && styled.includes("💰 Giá phòng:") && styled.includes("❌ Từ chối"));
  assert.equal(
    describeMissingLayout("284/6 Lê Văn Sỹ, Quận 3"),
    "❗ Thiếu thông tin quan trọng:\n📍 284/6 Lê Văn Sỹ, Quận 3\nLoại phòng gì: Studio/ Duplex/ 1PN/ 2PN",
  );
  assert.deepEqual(readTextStyles("Đã bỏ hết: xong"), []);
});

test("tìm tòa: viết tắt, không dấu, trùng số nhà ở nhiều quận", () => {
  assert.deepEqual(houses("400/1 NGT q.10 6tr3"), ["400/1 Quận 10"]);
  assert.deepEqual(houses("384/6 le van si"), ["384/6 Quận 3"]);
  assert.deepEqual(houses("493/58 CMT8"), ["493/58 Quận 10"]);
  assert.deepEqual(houses("493/58 Cách mạng tháng 8"), ["493/58 Quận 10"]);
  assert.deepEqual(houses("606/56 - 58 đường 3/2"), ["606/56-58 Quận 10"]);
  assert.deepEqual(houses("18bis/43 Nguyễn Thị Minh Khai"), ["18Bis/43 Quận 1"]);
  assert.equal(houses("115/52 Lê Văn Sỹ").length, 2);
  assert.deepEqual(houses("115/52 Lê Văn Sỹ Phú Nhuận"), ["115/52 Phú Nhuận"]);
  // Nhắc thêm quận khác trong tin cũng không sao
  assert.deepEqual(houses("384/6 Lê Văn Sỹ Q3, sát Q1"), ["384/6 Quận 3"]);
  // Không khớp 1 phần số nhà
  assert.deepEqual(houses("1384/6 Lê Văn Sỹ"), []);
  assert.deepEqual(houses("384/6/2 Lê Văn Sỹ"), []);
  assert.deepEqual(houses("36 Ngô Gia Tự"), []);
});

test("sai quận hoặc sai số nhà thì gợi ý tòa gần giống", () => {
  const wrongArea = findBuildings("400/1 Ngô Gia Tự Phú Nhuận", BUILDINGS);
  assert.equal(wrongArea.matches.length, 0);
  assert.equal(wrongArea.suggestions[0].address.houseNumber, "400/1");
  const missing = findBuildings("284/99 Lê Văn Sỹ Q3", BUILDINGS);
  assert.deepEqual(missing.suggestions.map((item) => item.address.houseNumber), ["284/32"]);
});

test("đọc địa chỉ tòa mới", () => {
  const read = (text) => readNewAddress(text, STREETS);
  assert.deepEqual(read("12a/5 le van si, P14, Q3"), { houseNumber: "12A/5", street: "Lê Văn Sỹ", area: "Quận 3" });
  assert.deepEqual(read("99 CMT8 Q10 gần Q3"), { houseNumber: "99", street: "Cách Mạng Tháng Tám", area: "Quận 10" });
  // Thiếu quận thì hỏi, không đoán
  assert.deepEqual(read("99 Lê Văn Sỹ 6tr"), { problem: "area" });
  // NGT là Ngô Gia Tự hay Nguyễn Gia Trí: không đoán
  assert.deepEqual(read("99 NGT Q10"), { problem: "house" });
  // Đường chưa có trên web
  assert.deepEqual(read("6tr3\nĐịa chỉ: 12 hoa lan, Phú Nhuận"), { houseNumber: "12", street: "Hoa Lan", area: "Phú Nhuận" });
  assert.deepEqual(read("12/3 Hoa Lan Phú Nhuận"), { houseNumber: "12/3", street: "Hoa Lan", area: "Phú Nhuận" });
  assert.deepEqual(read("45 Phan Văn Trị Q. 7"), { houseNumber: "45", street: "Phan Văn Trị", area: "Quận 7" });
  assert.deepEqual(read("3 tháng đầu giảm\n6tr3 Q3"), { problem: "house" });
  assert.deepEqual(read("2 phòng ngủ Q3"), { problem: "house" });
});

test("trạng thái, mã phòng, loại phòng", () => {
  assert.equal(parse("P201 đã cọc").status, "rented");
  assert.equal(parse("6tr3 hết phòng").status, "rented");
  assert.equal(parse("6tr3 hết hợp đồng cũ").status, "available");
  assert.equal(parse("6tr3 cọc 1 tháng").status, "available");
  assert.equal(parse("trống 20/12").availableFrom, "2026-12-20");
  assert.equal(parse("trống ngày 5/1").availableFrom, "2027-01-05");
  assert.equal(parse("trống 31/2").availableFrom, null);
  assert.deepEqual(parse("P201, 301 và P401 trống").roomCodes, ["201", "301", "401"]);
  assert.deepEqual(parse("P.14 Q3, phòng 25m2").roomCodes, []);
  assert.equal(parse("phòng 25m2").size, 25);
  assert.deepEqual(parse("phòng G01").roomCodes, ["G01"]);
  assert.deepEqual(parse("căn 1 phòng ngủ").layouts, ["1br"]);
  assert.deepEqual(parse("hh 40-80").commission, { sixMonths: 40, twelveMonths: 80 });
  assert.equal(parse("không ban công").window, null);
  // "tầng" không phải "tặng"
  assert.deepEqual(parse("tầng 3 giá 6tr").prices, [6000000]);
  // Đường Điện Biên Phủ không phải tiền điện
  assert.deepEqual(parse("12 Điện Biên Phủ Q3").fees, {});
});

test("số điện thoại và hoa hồng không lọt vào mô tả khách xem được", () => {
  assert.deepEqual(parse("Hỗ trợ gọi 0901 234 567").promo, []);
  assert.deepEqual(parse("Ưu đãi sale 100%").promo, []);
});

test("phòng đã có: đổi cả nhóm cùng giá, không đụng phòng khác giá", () => {
  const rooms = [
    room("101", 6500000, { status: "rented" }),
    room("201", 6500000, { status: "rented" }),
    room("301", 7000000, { status: "rented" }),
  ];
  const result = plan("6tr5 ban công", rooms);
  assert.deepEqual(result.creates, []);
  assert.deepEqual(result.updates, [
    { roomId: "id101", code: "101", before: { status: "rented" }, after: { status: "available" } },
    { roomId: "id201", code: "201", before: { status: "rented" }, after: { status: "available" } },
  ]);
});

test("đổi giá, hết phòng, không có gì đổi", () => {
  const rooms = [room("201", 7000000)];
  assert.deepEqual(plan("7tr xuống 6tr3", rooms).updates[0].after, { price: 6300000 });
  assert.deepEqual(plan("P201 6tr3", rooms).updates[0].after, { price: 6300000 });
  assert.deepEqual(plan("7tr hết", rooms).updates[0].after, { status: "rented" });
  assert.equal(isEmptyPlan(plan("7tr", rooms)), true);
  assert.match(plan("8tr hết", rooms).error, /không có phòng/);
  assert.match(plan("8tr xuống 7tr5", rooms).error, /để đổi giá/);
  assert.match(plan("6tr3\n7tr5", rooms).error, /nhiều mức giá/);
  assert.match(plan("còn phòng", rooms).error, /Không thấy giá/);
});

test("phòng thiếu ảnh hoặc loại phòng thì không tự hiện lên web", () => {
  assert.equal(plan("7tr", [room("201", 7000000, { status: "hidden", images: [] })]).updates.length, 0);
  const noLayout = plan("7tr", [room("201", 7000000, { status: "hidden", layout: undefined })]);
  assert.equal(noLayout.updates.length, 0);
  assert.equal(noLayout.needLayout, true);
  assert.deepEqual(plan("7tr", [room("201", 7000000, { status: "hidden" })]).updates[0].after, { status: "available" });
});

test("ảnh gửi kèm: thêm sau ảnh cũ, gắn cho mọi phòng trong tin", () => {
  const photos = ["https://zalo/1", "https://zalo/2"];
  const rooms = [room("201", 7000000), room("301", 7000000, { status: "hidden", images: [] })];
  const result = plan("7tr", rooms, "", photos);
  assert.deepEqual(result.updates[0].after, { images: ["https://anh", ...photos] });
  // Có ảnh rồi thì phòng đang ẩn được hiện lên web
  assert.deepEqual(result.updates[1].after, { images: photos, status: "available" });
  assert.match(describePlan({ street: "A" }, result, rooms, false, [], ""), /Mã phòng: 201\n📷 Số ảnh: 1 → 3\n/);

  const created = plan("P401 8tr", rooms, "", photos);
  assert.deepEqual(created.creates[0].images, photos);
  assert.match(describePlan({ street: "A" }, created, rooms, false, [], ""), /Các chi phí: giữ như trên web[^]*Số ảnh: 2\n/);

  const full = plan("7tr", [room("201", 7000000, { images: Array(29).fill("https://anh") })], "", photos);
  assert.equal(full.updates[0].after.images.length, 30);
  assert.match(full.notes[0], /tối đa 30 ảnh/);
});

test("đưa ảnh lên Cloudinary: ảnh lỗi thì bỏ, ảnh cũ giữ nguyên", async (t) => {
  process.env.CLOUDINARY_CLOUD_NAME = "x";
  process.env.CLOUDINARY_API_KEY = "k";
  process.env.CLOUDINARY_API_SECRET = "s";
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.startsWith("https://api.cloudinary.com/")) {
      return Response.json({ secure_url: "https://cloud/1" });
    }
    return new Response("anh", { status: url.endsWith("/hong") ? 404 : 200 });
  });
  const photos = ["https://zalo/1", "https://zalo/hong", "http://zalo/2"];
  const copied = await copyPhotos(photos);
  assert.deepEqual([...copied], [["https://zalo/1", "https://cloud/1"]]);
  const result = plan("7tr", [room("201", 7000000)], "", photos);
  replacePhotos(result, photos, copied);
  assert.deepEqual(result.updates[0].after.images, ["https://anh", "https://cloud/1"]);
});

test("link sau khi cập nhật: phòng ẩn dẫn tới admin, phòng hiện dẫn tới trang khách", () => {
  delete process.env.PUBLIC_SITE_URL;
  process.env.CLIENT_URL = "https://web.vn,https://admin.web.vn";
  const rooms = [room("201", 1, { status: "hidden" }), room("301", 1), room("401", 1)];
  assert.deepEqual(describeLinks(rooms, "b1", 2), [
    "🔗 Phòng 201 (đang ẩn, xem trên admin): https://admin.web.vn/rooms/id201",
    "🔗 Phòng 301: https://web.vn/rooms/id301",
    "... và 1 phòng khác",
  ]);
  assert.deepEqual(describeLinks([], "b1", 2), ["🔗 Xem dự án trên admin: https://admin.web.vn/buildings/b1"]);
  delete process.env.CLIENT_URL;
});

test("ảnh lỗi lần đầu thì thử lại", async (t) => {
  process.env.CLOUDINARY_CLOUD_NAME = "x";
  process.env.CLOUDINARY_API_KEY = "k";
  process.env.CLOUDINARY_API_SECRET = "s";
  t.mock.method(console, "warn", () => {});
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.startsWith("https://api.cloudinary.com/")) {
      return Response.json({ secure_url: "https://cloud/1" });
    }
    calls = calls + 1;
    return new Response("anh", { status: calls === 1 ? 503 : 200 });
  });
  const copied = await copyPhotos(["https://zalo/1"]);
  assert.equal(copied.get("https://zalo/1"), "https://cloud/1");
  assert.equal(calls, 2);
});

test("câu báo hoàn tác nói đúng căn còn trên web hay không", () => {
  const created = plan("P201 6tr3");
  assert.equal(
    describeUndo("284/6 Lê Văn Sỹ, Quận 3", created, false),
    "↩️ Đã hoàn tác đưa thông tin lên web\nKhông có thông tin căn 284/6 Lê Văn Sỹ, Quận 3 trên web",
  );
  assert.match(describeUndo("A", created, true), /📍 A\nĐã xoá phòng: 201$/);
  const updated = plan("P201 6tr3", [room("201", 7000000)]);
  assert.match(describeUndo("A", updated, true), /Trả lại thông tin cũ cho phòng: 201$/);
});

test("mã tạm theo giá, trùng thì thêm số", () => {
  assert.equal(priceToCode(6300000), "6tr3");
  assert.equal(priceToCode(6050000), "6tr05");
  assert.equal(priceToCode(7000000), "7tr");
  assert.equal(plan("6tr3", [room("6tr3", 6000000)]).creates[0].code, "6tr3-2");
});

test("lệnh và câu trả lời loại phòng", () => {
  assert.deepEqual(readCommand("OK"), { name: "ok", number: null });
  assert.deepEqual(readCommand("Cập nhật"), { name: "ok", number: null });
  assert.deepEqual(readCommand("✅ Cập nhật"), { name: "ok", number: null });
  assert.deepEqual(readCommand("từ chối 2"), { name: "cancel", number: 2 });
  assert.equal(readCommand("cập nhật phòng 201"), null);
  assert.deepEqual(readCommand("ok 2"), { name: "ok", number: 2 });
  assert.deepEqual(readCommand("bỏ #3"), { name: "cancel", number: 3 });
  assert.deepEqual(readCommand("Hoàn tác"), { name: "undo", number: null });
  assert.equal(readCommand("ok phòng 201 giá 6tr"), null);
  assert.equal(readLayoutAnswer("1PN"), "1br");
  assert.equal(readLayoutAnswer("studio 6tr3"), null);
  assert.equal(readLayoutAnswer("Bỏ qua"), "skip");
  assert.equal(readCommand("Bỏ qua"), null);
});

test("chỉ nhận người được cấp quyền và đúng chuỗi bí mật", () => {
  delete process.env.ZALO_BOT_ALLOWED_IDS;
  delete process.env.ZALO_BOT_SECRET;
  assert.equal(isAllowedSender("abc"), false);
  assert.equal(isAllowedSender(""), false);
  assert.equal(isValidSecret(""), false);
  process.env.ZALO_BOT_ALLOWED_IDS = "abc, def";
  process.env.ZALO_BOT_SECRET = "bi-mat-123";
  assert.equal(isAllowedSender("def"), true);
  assert.equal(isAllowedSender("xyz"), false);
  assert.equal(isValidSecret("bi-mat-123"), true);
  assert.equal(isValidSecret("sai"), false);
  assert.equal(isValidSecret(undefined), false);
});
