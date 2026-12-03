// Nội dung trang /docs (tài liệu API), dựng từ đặc tả OpenAPI trong openapi.js.
// Trả về danh sách block (cùng kiểu với pages.js) để dùng cho cả 3 chỗ:
// trang React (DocsPage.jsx), HTML dựng sẵn (vitePlugin.js) và Markdown (middleware).
// text: nhóm "docs" trong bản dịch (vi.json hoặc en.json).
import { OPENAPI, RATE_LIMITS, VERSIONING, listOperations, exampleRequest } from "./openapi.js";
import { SITE_URL } from "./site.js";

// Kiểu của 1 tham số để hiện cho người đọc: "integer", "studio | duplex | ...", "ObjectId"...
function describeType(schema) {
  if (schema.$ref) {
    const name = schema.$ref.split("/").pop();
    const target = OPENAPI.components.schemas[name];
    if (target.enum) {
      return target.enum.join(" | ");
    }
    return name;
  }
  if (schema.enum) {
    return schema.enum.join(" | ");
  }
  return schema.type;
}

function parameterLine(parameter, text) {
  let line = parameter.name + " (" + parameter.in + ", " + describeType(parameter.schema);
  if (parameter.required) {
    line = line + ", " + text.required;
  }
  line = line + "): " + parameter.description;
  return line;
}

export function buildDocsBlocks(text) {
  const blocks = [];
  blocks.push({ type: "h1", text: text.title });
  blocks.push({ type: "p", text: text.intro });
  blocks.push({
    type: "list",
    items: [text.facts.baseUrl + ": " + SITE_URL, text.facts.auth, text.facts.format, text.facts.privacy],
  });
  blocks.push({
    type: "links",
    items: [
      { href: "/openapi.json", label: text.links.openapi },
      { href: "/.well-known/api-catalog", label: text.links.catalog },
      { href: "/llms.txt", label: text.links.llms },
    ],
  });

  // Chính sách phiên bản và giới hạn tần suất: agent cần biết trước khi tích hợp
  blocks.push({ type: "h2", text: text.versioningTitle });
  blocks.push({ type: "p", text: VERSIONING });
  blocks.push({ type: "h2", text: text.rateLimitTitle });
  blocks.push({ type: "p", text: RATE_LIMITS });

  for (const item of listOperations()) {
    const operation = item.operation;
    blocks.push({ type: "h2", text: item.method + " " + item.path + " – " + operation.summary });
    blocks.push({ type: "p", text: operation.description });

    let parameters = [];
    if (operation.parameters) {
      parameters = operation.parameters;
    }
    if (parameters.length > 0) {
      const lines = [];
      for (const parameter of parameters) {
        lines.push(parameterLine(parameter, text));
      }
      blocks.push({ type: "p", text: text.parameters + " (operationId: " + operation.operationId + "):" });
      blocks.push({ type: "list", items: lines });
    } else {
      blocks.push({ type: "p", text: "operationId: " + operation.operationId });
    }

    blocks.push({ type: "code", text: exampleRequest(item.path) });
  }

  return blocks;
}
