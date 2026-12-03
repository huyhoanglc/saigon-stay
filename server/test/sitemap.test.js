import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRoomsSitemap } from "../src/utils/sitemap.js";
import { getPublicSiteUrl } from "../src/utils/origins.js";

const SITE = "https://saigonstay.huyhoanggia.id.vn";

test("sitemap phòng: mỗi phòng 1 <url> trỏ tới /rooms/:id, có lastmod", () => {
  const xml = buildRoomsSitemap(
    [
      { _id: "64b000000000000000000001", updatedAt: new Date("2026-11-30T10:00:00Z") },
      { _id: "64b000000000000000000002" },
    ],
    SITE,
  );

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(xml.includes("<loc>" + SITE + "/rooms/64b000000000000000000001</loc>"));
  assert.ok(xml.includes("<lastmod>2026-11-30</lastmod>"));
  assert.ok(xml.includes("<loc>" + SITE + "/rooms/64b000000000000000000002</loc>"));
  assert.equal(xml.match(/<url>/g).length, 2);
  assert.equal(xml.match(/<lastmod>/g).length, 1);
  assert.ok(xml.trim().endsWith("</urlset>"));
});

test("sitemap phòng: không có phòng thì vẫn là XML hợp lệ", () => {
  const xml = buildRoomsSitemap([], SITE);
  assert.ok(xml.includes("<urlset"));
  assert.ok(!xml.includes("<url>"));
});

test("sitemap phòng: ký tự đặc biệt trong link được escape", () => {
  const xml = buildRoomsSitemap([{ _id: "a&b" }], SITE);
  assert.ok(xml.includes("/rooms/a&amp;b</loc>"));
});

test("getPublicSiteUrl: ưu tiên PUBLIC_SITE_URL, bỏ dấu / ở cuối, không có thì lấy CLIENT_URL", () => {
  const oldPublic = process.env.PUBLIC_SITE_URL;
  const oldClient = process.env.CLIENT_URL;
  try {
    process.env.PUBLIC_SITE_URL = SITE + "/";
    assert.equal(getPublicSiteUrl(), SITE);

    delete process.env.PUBLIC_SITE_URL;
    process.env.CLIENT_URL = SITE + ",https://admin.example.com";
    assert.equal(getPublicSiteUrl(), SITE);
  } finally {
    if (oldPublic === undefined) {
      delete process.env.PUBLIC_SITE_URL;
    } else {
      process.env.PUBLIC_SITE_URL = oldPublic;
    }
    if (oldClient === undefined) {
      delete process.env.CLIENT_URL;
    } else {
      process.env.CLIENT_URL = oldClient;
    }
  }
});
