// Test hàm thuần của khung chat trợ lý AI (src/utils/chat.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildChatHistory, countUserMessages, roomIdFromPath } from "../src/utils/chat.js";

test("lấy id phòng khi đang ở trang chi tiết phòng", () => {
  assert.equal(roomIdFromPath("/rooms/6b09c802f97f156e302af1ba"), "6b09c802f97f156e302af1ba");
  assert.equal(roomIdFromPath("/rooms/abc"), "");
  assert.equal(roomIdFromPath("/"), "");
  assert.equal(roomIdFromPath("/map"), "");
});

test("lịch sử gửi server: chỉ role + text, bỏ tin lỗi và danh sách phòng, tối đa 20 tin", () => {
  const messages = [
    { role: "user", text: "studio q3" },
    { role: "assistant", text: "Đây là vài căn", rooms: [{ id: "1" }], total: 5 },
    { role: "user", text: "còn q1?" },
    { role: "assistant", error: "AI_UNAVAILABLE" },
    { role: "user", text: "thử lại" },
  ];
  assert.deepEqual(buildChatHistory(messages), [
    { role: "user", text: "studio q3" },
    { role: "assistant", text: "Đây là vài căn" },
    { role: "user", text: "còn q1?" },
    { role: "user", text: "thử lại" },
  ]);

  const many = [];
  for (let i = 0; i < 25; i++) {
    many.push({ role: "user", text: "tin " + i });
  }
  const history = buildChatHistory(many);
  assert.equal(history.length, 20);
  assert.equal(history[19].text, "tin 24");
});

test("đếm số lượt khách đã hỏi", () => {
  assert.equal(countUserMessages([{ role: "user" }, { role: "assistant" }, { role: "user" }]), 2);
  assert.equal(countUserMessages([]), 0);
});
