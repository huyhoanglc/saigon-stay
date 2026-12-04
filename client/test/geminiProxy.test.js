// Test trạm trung chuyển Gemini trên Vercel (api/gemini-proxy.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleProxyRequest } from "../api/gemini-proxy.js";

const SECRET = "bi-mat-dai-du-de-test-123";

function makeRequest(headers, body) {
  return new Request("https://example.com/api/gemini-proxy", { method: "POST", headers: headers, body: body });
}

function neverCalled() {
  throw new Error("không được gọi Gemini");
}

test("thiếu / sai mật khẩu proxy thì từ chối, không gọi Gemini", async () => {
  let res = await handleProxyRequest(makeRequest({ "x-goog-api-key": "k" }, "{}"), SECRET, neverCalled);
  assert.equal(res.status, 401);
  res = await handleProxyRequest(makeRequest({ "x-proxy-secret": "sai", "x-goog-api-key": "k" }, "{}"), SECRET, neverCalled);
  assert.equal(res.status, 401);
  res = await handleProxyRequest(makeRequest({ "x-proxy-secret": SECRET, "x-goog-api-key": "k" }, "{}"), "", neverCalled);
  assert.equal(res.status, 503);
});

test("thiếu key Gemini hoặc nội dung quá lớn thì từ chối", async () => {
  let res = await handleProxyRequest(makeRequest({ "x-proxy-secret": SECRET }, "{}"), SECRET, neverCalled);
  assert.equal(res.status, 400);
  res = await handleProxyRequest(makeRequest({ "x-proxy-secret": SECRET, "x-goog-api-key": "k" }, "x".repeat(20001)), SECRET, neverCalled);
  assert.equal(res.status, 400);
});

test("đúng mật khẩu: chuyển đúng tới địa chỉ Gemini, kèm key + Api-Revision, trả nguyên kết quả của Google", async () => {
  let sent = null;
  const fakeFetch = async (url, options) => {
    sent = { url: url, options: options };
    return new Response('{"status":"completed"}', { status: 200 });
  };
  const res = await handleProxyRequest(
    makeRequest({ "x-proxy-secret": SECRET, "x-goog-api-key": "my-key", "Api-Revision": "2026-05-20" }, '{"model":"m"}'),
    SECRET,
    fakeFetch,
  );
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '{"status":"completed"}');
  assert.equal(sent.url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(sent.options.headers["x-goog-api-key"], "my-key");
  assert.equal(sent.options.headers["Api-Revision"], "2026-05-20");
  assert.equal(sent.options.body, '{"model":"m"}');
  // Mật khẩu proxy không bị gửi sang Google
  assert.equal(sent.options.headers["x-proxy-secret"], undefined);
});

test("Google báo lỗi thì trả nguyên mã lỗi để server phân loại (vd 429 hết hạn mức)", async () => {
  const fakeFetch = async () => new Response('{"error":{"status":"RESOURCE_EXHAUSTED"}}', { status: 429 });
  const res = await handleProxyRequest(makeRequest({ "x-proxy-secret": SECRET, "x-goog-api-key": "k" }, "{}"), SECRET, fakeFetch);
  assert.equal(res.status, 429);
  assert.ok((await res.text()).includes("RESOURCE_EXHAUSTED"));
});
