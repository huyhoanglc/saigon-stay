import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { API_SECURITY_HEADERS, securityHeaders } from "../src/utils/securityHeaders.js";

test("mọi phản hồi API có header bảo mật", () => {
  const set = {};
  let passed = false;
  securityHeaders({}, { set: (k, v) => { set[k] = v; } }, () => { passed = true; });
  assert.equal(passed, true);
  assert.equal(set["X-Content-Type-Options"], "nosniff");
  assert.equal(set["X-Frame-Options"], "DENY");
  assert.ok(set["Content-Security-Policy"].includes("default-src 'none'"));
  assert.deepEqual(set, API_SECURITY_HEADERS);
});

test("server tắt X-Powered-By và gắn securityHeaders trước mọi route", () => {
  const index = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  assert.ok(index.includes('app.disable("x-powered-by");'));
  assert.ok(index.indexOf("app.use(securityHeaders);") < index.indexOf('app.use("/api/rooms"'));
});
