import { test } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, getClientIp } from "../src/utils/rateLimit.js";

// req / res giả, đủ cho middleware
function fakeReq(ip, forwarded) {
  const headers = {};
  if (forwarded) {
    headers["x-forwarded-for"] = forwarded;
  }
  return { headers: headers, socket: { remoteAddress: ip } };
}

function fakeRes() {
  const res = { headers: {}, statusCode: 200, body: null };
  res.set = (key, value) => {
    res.headers[key] = value;
    return res;
  };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
}

function call(limiter, req) {
  const res = fakeRes();
  let passed = false;
  limiter(req, res, () => {
    passed = true;
  });
  return { res: res, passed: passed };
}

test("lấy IP đầu tiên trong x-forwarded-for (IP khách mà Vercel ghi), không có thì lấy IP kết nối", () => {
  assert.equal(getClientIp(fakeReq("10.0.0.1", "203.0.113.5, 76.76.21.21")), "203.0.113.5");
  assert.equal(getClientIp(fakeReq("10.0.0.1")), "10.0.0.1");
  assert.equal(getClientIp(fakeReq("10.0.0.1", "  ")), "10.0.0.1");
});

test("mỗi response có header RateLimit (dạng mới và dạng cũ)", () => {
  let time = 1000000;
  const limiter = createRateLimiter({ name: "public", limit: 3, windowSeconds: 60, now: () => time });
  const first = call(limiter, fakeReq("1.1.1.1"));
  assert.equal(first.passed, true);
  assert.equal(first.res.headers["RateLimit-Policy"], '"public";q=3;w=60');
  assert.equal(first.res.headers["RateLimit"], '"public";r=2;t=60');
  assert.equal(first.res.headers["RateLimit-Limit"], "3");
  assert.equal(first.res.headers["RateLimit-Remaining"], "2");
  assert.equal(first.res.headers["RateLimit-Reset"], "60");

  time = time + 15000;
  const second = call(limiter, fakeReq("1.1.1.1"));
  assert.equal(second.res.headers["RateLimit"], '"public";r=1;t=45');
});

test("vượt giới hạn: 429 + Retry-After + code RATE_LIMITED; IP khác không bị ảnh hưởng; hết cửa sổ thì đếm lại", () => {
  let time = 0;
  const limiter = createRateLimiter({ name: "public", limit: 2, windowSeconds: 60, now: () => time });
  call(limiter, fakeReq("1.1.1.1"));
  call(limiter, fakeReq("1.1.1.1"));
  time = 10000;
  const blocked = call(limiter, fakeReq("1.1.1.1"));
  assert.equal(blocked.passed, false);
  assert.equal(blocked.res.statusCode, 429);
  assert.equal(blocked.res.headers["Retry-After"], "50");
  assert.equal(blocked.res.headers["RateLimit-Remaining"], "0");
  assert.equal(blocked.res.body.code, "RATE_LIMITED");

  assert.equal(call(limiter, fakeReq("2.2.2.2")).passed, true);

  time = 60000;
  const again = call(limiter, fakeReq("1.1.1.1"));
  assert.equal(again.passed, true);
  assert.equal(again.res.headers["RateLimit-Remaining"], "1");
});

test("keyOf: đếm theo khoá riêng (vd tài khoản) thay vì IP — 2 người chung 1 IP không chặn lẫn nhau", () => {
  const limiter = createRateLimiter({ name: "chat", limit: 1, windowSeconds: 60, now: () => 0, keyOf: (req) => req.userId });
  const sameIp = (userId) => ({ ...fakeReq("10.0.0.1"), userId: userId });
  assert.equal(call(limiter, sameIp("a")).passed, true);
  assert.equal(call(limiter, sameIp("b")).passed, true);
  assert.equal(call(limiter, sameIp("a")).res.statusCode, 429);
});
