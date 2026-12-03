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
  assert.equal(ids.length, 5);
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

test("mọi $ref đều trỏ tới schema có thật", () => {
  for (const ref of collectRefs(OPENAPI, [])) {
    assert.match(ref, /^#\/components\/schemas\/[A-Za-z]+$/);
    const name = ref.split("/").pop();
    assert.ok(OPENAPI.components.schemas[name], "thiếu schema " + name);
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
  assert.ok(index.includes('app.get("/api/health"'));
  assert.ok(index.includes('app.use("/api/rooms", roomRoutes)'));
  assert.ok(index.includes('app.use("/api/geo", geoRoutes)'));
  for (const route of ['router.get("/", listRooms)', 'router.get("/map", getRoomMap)', 'router.get("/:id", getRoom)']) {
    assert.ok(roomRoutes.includes(route), route);
  }
  assert.ok(geoRoutes.includes('router.get("/shape", getGeoShape)'));
  assert.deepEqual(Object.keys(OPENAPI.paths).sort(), [
    "/api/geo/shape",
    "/api/health",
    "/api/rooms",
    "/api/rooms/map",
    "/api/rooms/{id}",
  ]);
});

test("trang /docs: 1 h1 có \"SaiGon Stay API\", mỗi thao tác 1 h2 kèm ví dụ curl, cả tiếng Việt và tiếng Anh", () => {
  for (const text of [vi.docs, en.docs]) {
    const blocks = buildDocsBlocks(text);
    const h1 = blocks.filter((block) => block.type === "h1");
    assert.equal(h1.length, 1);
    assert.ok(h1[0].text.startsWith("SaiGon Stay API"));
    assert.equal(blocks.filter((block) => block.type === "h2").length, listOperations().length);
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
  assert.equal(entry.anchor, SITE_URL + "/api");
  assert.equal(entry["service-desc"][0].href, SITE_URL + "/openapi.json");
  assert.equal(entry["service-desc"][0].type, "application/vnd.oai.openapi+json");
  assert.equal(entry["service-doc"][0].href, SITE_URL + "/docs");
  assert.equal(entry.status[0].href, SITE_URL + "/api/health");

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
