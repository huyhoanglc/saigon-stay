// Test đặc tả OpenAPI, trang /docs và /.well-known/api-catalog (RFC 9727).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { OPENAPI, listOperations } from "../seo/openapi.js";
import { buildDocsBlocks } from "../seo/docs.js";
import { buildMarkdownResponse } from "../seo/markdown.js";
import { SITE_URL } from "../seo/site.js";

const vi = JSON.parse(fs.readFileSync(new URL("../src/i18n/locales/vi.json", import.meta.url), "utf8"));
const en = JSON.parse(fs.readFileSync(new URL("../src/i18n/locales/en.json", import.meta.url), "utf8"));
const vercel = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));

// Tìm mọi "$ref" trong 1 object
function collectRefs(value, result) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectRefs(item, result);
    }
  } else if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      if (key === "$ref") {
        result.push(value[key]);
      } else {
        collectRefs(value[key], result);
      }
    }
  }
  return result;
}

test("OpenAPI 3.1: thông tin chung, server đúng domain", () => {
  assert.equal(OPENAPI.openapi, "3.1.0");
  assert.ok(OPENAPI.info.title.includes("SaiGon Stay API"));
  assert.ok(OPENAPI.info.version);
  assert.equal(OPENAPI.servers[0].url, SITE_URL);
  assert.equal(OPENAPI.externalDocs.url, SITE_URL + "/docs");
});

test("mọi thao tác có operationId duy nhất (hợp lệ cho function calling), summary, description, response JSON", () => {
  const ids = [];
  for (const item of listOperations()) {
    const operation = item.operation;
    assert.match(operation.operationId, /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/, item.path);
    assert.ok(!ids.includes(operation.operationId), "trùng operationId " + operation.operationId);
    ids.push(operation.operationId);
    assert.ok(operation.summary.length > 5, item.path);
    assert.ok(operation.description.length > 20, item.path);
    assert.ok(operation.responses["200"].content["application/json"].schema, item.path);
  }
  assert.equal(ids.length, 6);
});

test("mọi tham số đều có mô tả và kiểu; tham số đường dẫn là bắt buộc", () => {
  for (const item of listOperations()) {
    let parameters = [];
    if (item.operation.parameters) {
      parameters = item.operation.parameters;
    }
    for (const parameter of parameters) {
      assert.ok(parameter.description, item.path + " " + parameter.name);
      assert.ok(parameter.schema.type || parameter.schema.$ref, item.path + " " + parameter.name);
      if (parameter.in === "path") {
        assert.equal(parameter.required, true);
        assert.ok(item.path.includes("{" + parameter.name + "}"));
      }
    }
  }
});

test("mọi $ref đều trỏ tới schema / header có thật", () => {
  for (const ref of collectRefs(OPENAPI, [])) {
    const match = ref.match(/^#\/components\/(schemas|headers)\/([A-Za-z]+)$/);
    assert.ok(match, "$ref sai dạng: " + ref);
    assert.ok(OPENAPI.components[match[1]][match[2]], "thiếu " + ref);
  }
});

test("spec không bao giờ nhắc tới trường ẩn (số nhà, liên hệ, hoa hồng, GPS tòa nhà)", () => {
  const schemas = JSON.stringify(OPENAPI.components) + JSON.stringify(OPENAPI.paths);
  for (const field of ["houseNumber", "commission", "\"contact\"", "\"location\"", "projectCode", "imageRef", "imageLink"]) {
    assert.ok(!schemas.includes(field), field);
  }
});

test("đường dẫn trong spec khớp với route thật của server", () => {
  const read = (file) => fs.readFileSync(new URL("../../server/src/" + file, import.meta.url), "utf8");
  const index = read("index.js");
  const roomRoutes = read("routes/room.routes.js");
  const geoRoutes = read("routes/geo.routes.js");
  assert.ok(index.includes('app.get("/api/v1/health", sendHealth)'));
  assert.ok(index.includes('app.use("/api/v1/rooms", roomRoutes)'));
  assert.ok(index.includes('app.use("/api/v1/geo", geoRoutes)'));
  // Giới hạn tần suất trong spec phải khớp với server
  assert.ok(index.includes('createRateLimiter({ name: "public", limit: 300, windowSeconds: 60 })'));
  assert.ok(index.includes('"/api/v1/rooms", "/api/v1/geo"], publicRateLimit'));
  for (const route of ['router.get("/", listRooms)', 'router.get("/map", getRoomMap)', 'router.get("/areas", getRoomAreas)', 'router.get("/:id", getRoom)']) {
    assert.ok(roomRoutes.includes(route), route);
  }
  assert.ok(geoRoutes.includes('router.get("/shape", getGeoShape)'));
  assert.deepEqual(Object.keys(OPENAPI.paths).sort(), [
    "/api/v1/geo/shape",
    "/api/v1/health",
    "/api/v1/rooms",
    "/api/v1/rooms/areas",
    "/api/v1/rooms/map",
    "/api/v1/rooms/{id}",
  ]);
});

test("trang /docs: 1 h1 có \"SaiGon Stay API\", mỗi thao tác 1 h2 kèm ví dụ curl, cả tiếng Việt và tiếng Anh", () => {
  for (const text of [vi.docs, en.docs]) {
    const blocks = buildDocsBlocks(text);
    const h1 = blocks.filter((block) => block.type === "h1");
    assert.equal(h1.length, 1);
    assert.ok(h1[0].text.startsWith("SaiGon Stay API"));
    // 2 mục chung (phiên bản, giới hạn tần suất) + mỗi thao tác 1 mục
    assert.equal(blocks.filter((block) => block.type === "h2").length, listOperations().length + 2);
    assert.ok(blocks.some((block) => block.type === "h2" && block.text === text.versioningTitle));
    assert.ok(blocks.some((block) => block.type === "h2" && block.text === text.rateLimitTitle));
    assert.equal(blocks.filter((block) => block.type === "code").length, listOperations().length);
    const all = JSON.stringify(blocks);
    assert.ok(all.includes("searchApartments"));
    assert.ok(all.includes("/openapi.json"));
  }
  assert.equal(vi.footer.api.length > 0, true);
  assert.equal(en.footer.api.length > 0, true);
});

test("/docs có bản Markdown; /.well-known/* không bị middleware đụng tới", async () => {
  const docs = await buildMarkdownResponse(
    new Request(SITE_URL + "/docs", { headers: { accept: "text/markdown" } }),
    async () => ({ error: true }),
  );
  assert.equal(docs.status, 200);
  const body = await docs.text();
  assert.ok(body.startsWith("# SaiGon Stay API"));
  assert.ok(body.includes("```bash\ncurl"));

  const catalog = await buildMarkdownResponse(
    new Request(SITE_URL + "/.well-known/api-catalog", { headers: { accept: "text/markdown" } }),
    async () => ({ error: true }),
  );
  assert.equal(catalog, null);
});

test("api-catalog đúng RFC 9727 (linkset JSON) và được trả với đúng Content-Type", () => {
  const text = fs.readFileSync(new URL("../public/.well-known/api-catalog", import.meta.url), "utf8");
  const catalog = JSON.parse(text);
  assert.equal(catalog.linkset.length, 1);
  const entry = catalog.linkset[0];
  assert.equal(entry.anchor, SITE_URL + "/api/v1");
  assert.equal(entry["service-desc"][0].href, SITE_URL + "/openapi.json");
  assert.equal(entry["service-desc"][0].type, "application/vnd.oai.openapi+json");
  assert.equal(entry["service-doc"][0].href, SITE_URL + "/docs");
  assert.equal(entry.status[0].href, SITE_URL + "/api/v1/health");

  const rule = vercel.headers.find((item) => item.source === "/.well-known/api-catalog");
  const contentType = rule.headers.find((header) => header.key === "Content-Type").value;
  assert.equal(contentType, 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"');

  // Trang chủ báo vị trí api-catalog qua header Link (RFC 9727 mục 3)
  const home = vercel.headers.find((item) => item.source === "/");
  const link = home.headers.find((header) => header.key === "Link").value;
  assert.ok(link.includes('</.well-known/api-catalog>; rel="api-catalog"'));
});

test("llms.txt dẫn tới openapi.json và trang /docs", () => {
  const text = fs.readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");
  assert.ok(text.includes("(" + SITE_URL + "/openapi.json)"));
  assert.ok(text.includes("(" + SITE_URL + "/docs)"));
});

test("chính sách phiên bản: mọi đường dẫn ở /api/v1, mô tả Deprecation + Sunset", () => {
  for (const path of Object.keys(OPENAPI.paths)) {
    assert.ok(path.startsWith("/api/v1/"), path);
  }
  const description = OPENAPI.info.description;
  assert.ok(description.includes("API-Version: 1"));
  assert.ok(description.includes("Deprecation header (RFC 9745)"));
  assert.ok(description.includes("Sunset header (RFC 8594)"));
  assert.ok(description.includes("/api/v2"));
});

test("giới hạn tần suất: API có giới hạn khai báo header RateLimit và response 429 + Retry-After", () => {
  for (const item of listOperations()) {
    const responses = item.operation.responses;
    if (item.path === "/api/v1/health") {
      assert.equal(responses["429"], undefined);
      continue;
    }
    for (const header of ["RateLimit", "RateLimit-Policy", "RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset", "API-Version"]) {
      assert.ok(responses["200"].headers[header], item.path + " thiếu " + header);
    }
    assert.ok(responses["429"].headers["Retry-After"], item.path);
    assert.equal(responses["429"].content["application/json"].schema.$ref, "#/components/schemas/Error");
  }
  // Header được tham chiếu phải có trong components.headers
  for (const ref of collectRefs(OPENAPI.paths, [])) {
    if (ref.startsWith("#/components/headers/")) {
      assert.ok(OPENAPI.components.headers[ref.split("/").pop()], ref);
    }
  }
  assert.ok(OPENAPI.info.description.includes("Retry-After"));
});

test("mã lỗi RATE_LIMITED có bản dịch ở cả vi và en", () => {
  assert.ok(vi.errors.RATE_LIMITED);
  assert.ok(en.errors.RATE_LIMITED);
});
