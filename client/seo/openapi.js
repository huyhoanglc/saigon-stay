// Đặc tả OpenAPI 3.1 cho các API CÔNG KHAI, CHỈ ĐỌC của SaiGon Stay (không cần đăng nhập).
// Dùng chung cho: dist/openapi.json (vitePlugin.js), trang /docs (React + HTML dựng sẵn + Markdown).
// Viết bằng tiếng Anh vì người đọc chính là lập trình viên và AI agent.
//
// Phải khớp với server/src/routes (room.routes.js, geo.routes.js) và các đường dẫn /api/v1 trong index.js.
// Sửa API công khai thì sửa cả đây. Thay đổi phá vỡ tương thích (đổi tên / bỏ trường, đổi kiểu) → ra /api/v2,
// giữ /api/v1 và báo trước bằng header Deprecation + Sunset (xem VERSIONING bên dưới).
// Không bao giờ đưa vào đây các trường ẩn: address.houseNumber, contact, commission, location, projectCode.
// POST /api/inquiries cố ý KHÔNG có ở đây: gửi yêu cầu tư vấn là việc của chính khách (xem llms.txt).
import { SITE_URL } from "./site.js";

const ERROR_RESPONSE = {
  description: "Error. `code` is a stable UPPER_SNAKE_CASE identifier, `message` is Vietnamese text.",
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
};

// Bộ lọc dùng chung cho danh sách phòng và bản đồ
const FILTER_PARAMETERS = [
  {
    name: "area",
    in: "query",
    description:
      "One or more areas (former district names), comma-separated, max 20. Example: `Quận 3,Bình Thạnh`.",
    schema: { type: "string", examples: ["Quận 3", "Quận 1,Phú Nhuận"] },
  },
  {
    name: "layout",
    in: "query",
    description: "Apartment layout.",
    schema: { $ref: "#/components/schemas/Layout" },
  },
  {
    name: "minPrice",
    in: "query",
    description: "Minimum monthly rent in VND.",
    schema: { type: "integer", minimum: 0, examples: [5000000] },
  },
  {
    name: "maxPrice",
    in: "query",
    description: "Maximum monthly rent in VND.",
    schema: { type: "integer", minimum: 0, examples: [12000000] },
  },
  {
    name: "hot",
    in: "query",
    description: "`true` = only apartments marked as hot deals.",
    schema: { type: "boolean" },
  },
  {
    name: "newOpening",
    in: "query",
    description: "`true` = only apartments in newly opened buildings.",
    schema: { type: "boolean" },
  },
];

const FEE = { $ref: "#/components/schemas/Fee" };

// Chính sách phiên bản: in ra trong info.description và trang /docs
export const VERSIONING =
  "Versioning: the stable public API lives under /api/v1 and every response carries the header API-Version: 1. " +
  "Within v1, changes are additive only (new optional parameters, new response fields); clients must ignore unknown fields. " +
  "Breaking changes ship as a new version (/api/v2). A version that is being retired returns a Deprecation header (RFC 9745) " +
  "and a Sunset header (RFC 8594) with its shutdown date at least 90 days in advance, plus a Link rel=\"successor-version\" header. " +
  "Unversioned /api/* paths are used by the SaiGon Stay website and mobile app and may change without notice: do not integrate against them.";

// Giới hạn tần suất: phải khớp với createRateLimiter trong server/src/index.js
export const RATE_LIMITS =
  "Rate limits: 300 requests per 60 seconds per client IP on /api/v1/rooms and /api/v1/geo. " +
  "Every response includes RateLimit-Policy and RateLimit headers (IETF draft-ietf-httpapi-ratelimit-headers, " +
  "e.g. RateLimit-Policy: \"public\";q=300;w=60 and RateLimit: \"public\";r=299;t=60) and the equivalent " +
  "RateLimit-Limit, RateLimit-Remaining and RateLimit-Reset headers. Over the limit the API answers 429 with a Retry-After header (seconds) " +
  "and { \"code\": \"RATE_LIMITED\" }. Slow down when RateLimit-Remaining gets low instead of retrying in a loop.";

// Header trả về ở mọi response của API có giới hạn tần suất
const RATE_LIMIT_HEADERS = {
  "API-Version": { $ref: "#/components/headers/ApiVersion" },
  RateLimit: { $ref: "#/components/headers/RateLimit" },
  "RateLimit-Policy": { $ref: "#/components/headers/RateLimitPolicy" },
  "RateLimit-Limit": { $ref: "#/components/headers/RateLimitLimit" },
  "RateLimit-Remaining": { $ref: "#/components/headers/RateLimitRemaining" },
  "RateLimit-Reset": { $ref: "#/components/headers/RateLimitReset" },
};

const RATE_LIMITED_RESPONSE = {
  description: "Too many requests. Wait for Retry-After seconds before calling again.",
  headers: {
    ...RATE_LIMIT_HEADERS,
    "Retry-After": { $ref: "#/components/headers/RetryAfter" },
  },
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
};

export const OPENAPI = {
  openapi: "3.1.0",
  info: {
    title: "SaiGon Stay API",
    version: "1.0.0",
    "x-api-version": "v1",
    summary: "Search furnished serviced apartments for monthly rent in Ho Chi Minh City.",
    description:
      "Public, read-only JSON API of SaiGon Stay (" + SITE_URL + "). " +
      "No authentication or API key is needed. Prices are in VND per month. " +
      "Exact house numbers and building GPS coordinates are never returned: addresses stop at street, ward and area. " +
      "To rent or view an apartment, send the user to `" + SITE_URL + "/rooms/{id}` where they can submit an inquiry themselves. " +
      "The backend runs on a free plan and may take up to about 50 seconds to wake up after a quiet period.\n\n" +
      VERSIONING +
      "\n\n" +
      RATE_LIMITS,
    contact: { name: "SaiGon Stay", url: SITE_URL + "/contact" },
  },
  externalDocs: { description: "API documentation", url: SITE_URL + "/docs" },
  servers: [{ url: SITE_URL, description: "Production" }],
  tags: [
    { name: "Apartments", description: "Search and read apartment listings." },
    { name: "Map", description: "Street-level map data (never exact addresses)." },
    { name: "Status", description: "Service health." },
  ],
  paths: {
    "/api/v1/rooms": {
      get: {
        operationId: "searchApartments",
        tags: ["Apartments"],
        summary: "Search apartments for rent",
        description:
          "Lists apartments that are available now or soon (status `available` or `upcoming`), newest first by default. " +
          "Use it when a user wants a serviced or furnished apartment in Ho Chi Minh City by area, layout or budget.",
        parameters: [
          ...FILTER_PARAMETERS,
          {
            name: "sort",
            in: "query",
            description: "Sort order.",
            schema: { type: "string", enum: ["newest", "price_asc", "price_desc"], default: "newest" },
          },
          {
            name: "page",
            in: "query",
            description: "Page number, starting at 1.",
            schema: { type: "integer", minimum: 1, default: 1 },
          },
          {
            name: "limit",
            in: "query",
            description: "Items per page.",
            schema: { type: "integer", minimum: 1, maximum: 50, default: 12 },
          },
          {
            name: "building",
            in: "query",
            description: "Only apartments in this building (`building._id` from another result).",
            schema: { $ref: "#/components/schemas/ObjectId" },
          },
          {
            name: "exclude",
            in: "query",
            description: "Leave this apartment id out of the results (for \"similar apartments\").",
            schema: { $ref: "#/components/schemas/ObjectId" },
          },
          {
            name: "ward",
            in: "query",
            description: "Exact ward name, as returned in `building.address.ward`.",
            schema: { type: "string" },
          },
          {
            name: "street",
            in: "query",
            description: "Exact street name, as returned in `building.address.street`.",
            schema: { type: "string" },
          },
          {
            name: "grouped",
            in: "query",
            description:
              "When `true`, identical units (same building, layout, price and photos, e.g. rooms 101, 201, 301) are returned as one item " +
              "with `sameRooms` listing every unit. Pages then count groups (`totalGroups`), while `total` still counts apartments.",
            schema: { type: "boolean", default: false },
          },
        ],
        responses: {
          200: {
            description: "One page of apartments.",
            headers: RATE_LIMIT_HEADERS,
            content: { "application/json": { schema: { $ref: "#/components/schemas/ApartmentPage" } } },
          },
          400: ERROR_RESPONSE,
          429: RATE_LIMITED_RESPONSE,
        },
      },
    },
    "/api/v1/rooms/{id}": {
      get: {
        operationId: "getApartment",
        tags: ["Apartments"],
        summary: "Get one apartment",
        description:
          "Full public details of one apartment, including building amenities and service fees. " +
          "Hidden apartments return 404. The human-readable page is `/rooms/{id}`.",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            description: "Apartment `_id` from search results.",
            schema: { $ref: "#/components/schemas/ObjectId" },
          },
        ],
        responses: {
          200: {
            description: "The apartment.",
            headers: RATE_LIMIT_HEADERS,
            content: { "application/json": { schema: { $ref: "#/components/schemas/ApartmentDetail" } } },
          },
          400: ERROR_RESPONSE,
          404: ERROR_RESPONSE,
          429: RATE_LIMITED_RESPONSE,
        },
      },
    },
    "/api/v1/rooms/map": {
      get: {
        operationId: "getApartmentMapPins",
        tags: ["Map"],
        summary: "Count apartments per street",
        description:
          "Groups matching apartments by street and ward. Each pin is placed on the street, not on a building. " +
          "Accepts the same filters as `searchApartments`.",
        parameters: FILTER_PARAMETERS,
        responses: {
          200: {
            description: "Map pins.",
            headers: RATE_LIMIT_HEADERS,
            content: { "application/json": { schema: { $ref: "#/components/schemas/MapPins" } } },
          },
          400: ERROR_RESPONSE,
          429: RATE_LIMITED_RESPONSE,
        },
      },
    },
    "/api/v1/rooms/areas": {
      get: {
        operationId: "listApartmentAreas",
        tags: ["Apartments"],
        summary: "List areas that have apartments",
        description:
          "Areas (former district names) that currently have available or upcoming apartments, with how many each. " +
          "Use the names as the `area` filter of `searchApartments`.",
        responses: {
          200: {
            description: "Areas sorted by name.",
            headers: RATE_LIMIT_HEADERS,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["areas"],
                  properties: {
                    areas: {
                      type: "array",
                      items: {
                        type: "object",
                        required: ["area", "count"],
                        properties: {
                          area: { type: "string", examples: ["Quận 3"] },
                          count: { type: "integer", minimum: 1 },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          429: RATE_LIMITED_RESPONSE,
        },
      },
    },
    "/api/v1/geo/shape": {
      get: {
        operationId: "getAreaShape",
        tags: ["Map"],
        summary: "Get the outline of an area, ward or street",
        description:
          "GeoJSON geometry used to draw an area, ward or street on a map. Only names that appear in apartment " +
          "addresses are accepted. A street needs `ward` or `area` as well.",
        parameters: [
          {
            name: "kind",
            in: "query",
            required: true,
            description: "What to outline.",
            schema: { type: "string", enum: ["area", "ward", "street"] },
          },
          { name: "area", in: "query", description: "Area name, e.g. `Quận 3`.", schema: { type: "string" } },
          { name: "ward", in: "query", description: "Ward name.", schema: { type: "string" } },
          { name: "street", in: "query", description: "Street name.", schema: { type: "string" } },
        ],
        responses: {
          200: {
            description: "The shape.",
            headers: RATE_LIMIT_HEADERS,
            content: { "application/json": { schema: { $ref: "#/components/schemas/Shape" } } },
          },
          400: ERROR_RESPONSE,
          404: ERROR_RESPONSE,
          429: RATE_LIMITED_RESPONSE,
        },
      },
    },
    "/api/v1/health": {
      get: {
        operationId: "getHealth",
        tags: ["Status"],
        summary: "Check that the API is up",
        description: "Returns `{ \"status\": \"ok\" }` when the backend is running.",
        responses: {
          200: {
            description: "The API is up.",
            headers: { "API-Version": { $ref: "#/components/headers/ApiVersion" } },
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["status"],
                  properties: { status: { type: "string", const: "ok" } },
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    headers: {
      ApiVersion: {
        description: "Major version of the API that answered.",
        schema: { type: "string", const: "1" },
      },
      RateLimit: {
        description: "Remaining quota (r) and seconds until the window resets (t), per draft-ietf-httpapi-ratelimit-headers.",
        schema: { type: "string", examples: ['"public";r=299;t=60'] },
      },
      RateLimitPolicy: {
        description: "Quota (q) requests per window (w) seconds, per draft-ietf-httpapi-ratelimit-headers.",
        schema: { type: "string", examples: ['"public";q=300;w=60'] },
      },
      RateLimitLimit: {
        description: "Requests allowed per window.",
        schema: { type: "integer", examples: [300] },
      },
      RateLimitRemaining: {
        description: "Requests left in the current window.",
        schema: { type: "integer", minimum: 0 },
      },
      RateLimitReset: {
        description: "Seconds until the current window resets.",
        schema: { type: "integer", minimum: 1 },
      },
      RetryAfter: {
        description: "Seconds to wait before retrying (RFC 9110).",
        schema: { type: "integer", minimum: 1 },
      },
    },
    schemas: {
      ObjectId: {
        type: "string",
        pattern: "^[0-9a-fA-F]{24}$",
        description: "MongoDB id.",
        examples: ["6b09c802f97f156e302af1ba"],
      },
      Layout: {
        type: "string",
        enum: ["studio", "duplex", "1br", "2br", "3br"],
        description: "studio, duplex, 1 bedroom, 2 bedrooms, 3 bedrooms.",
      },
      Error: {
        type: "object",
        required: ["code", "message"],
        properties: {
          code: { type: "string", examples: ["ROOM_NOT_FOUND"] },
          message: { type: "string" },
        },
      },
      Fee: {
        type: "object",
        description: "A monthly service fee. `pricing: state` means the government utility rate (no `amount`).",
        properties: {
          pricing: { type: "string", enum: ["fixed", "state"] },
          amount: { type: "number", minimum: 0, description: "VND per unit." },
          unit: { type: "string", enum: ["kwh", "m3", "person", "room", "vehicle", "month"] },
        },
      },
      Address: {
        type: "object",
        description: "Public address. The house number is never included.",
        properties: {
          street: { type: "string" },
          ward: { type: "string", description: "New ward name (may be empty)." },
          area: { type: "string", description: "Familiar area / former district, e.g. `Quận 3`." },
        },
      },
      BuildingSummary: {
        type: "object",
        properties: {
          _id: { $ref: "#/components/schemas/ObjectId" },
          name: { type: "string" },
          address: { $ref: "#/components/schemas/Address" },
          roadType: { type: "string", enum: ["street_front", "car_alley", "motorbike_alley"] },
          hasElevator: { type: "boolean" },
          hasFireSafety: { type: "boolean" },
          petAllowed: { type: "boolean" },
          isNewOpening: { type: "boolean" },
          fees: {
            type: "object",
            properties: {
              electricity: FEE,
              water: FEE,
              wifi: FEE,
              trash: FEE,
              parking: FEE,
              management: FEE,
            },
          },
        },
      },
      BuildingDetail: {
        allOf: [
          { $ref: "#/components/schemas/BuildingSummary" },
          {
            type: "object",
            properties: {
              isDeadEnd: { type: "boolean" },
              floors: { type: "integer", minimum: 1 },
              parking: { type: "string", enum: ["basement", "garage", "none"] },
              hasSecurity: { type: "boolean" },
              cleaningPerWeek: { type: "integer", minimum: 0 },
              freeHours: { type: "boolean", description: "No curfew." },
              shortTermRental: { type: "boolean", description: "Accepts short leases." },
              foreignersAllowed: { type: "boolean" },
              description: { type: "string" },
              images: { type: "array", items: { type: "string", format: "uri" } },
            },
          },
        ],
      },
      Apartment: {
        type: "object",
        required: ["_id", "code", "price", "status", "building"],
        properties: {
          _id: { $ref: "#/components/schemas/ObjectId" },
          code: { type: "string", description: "Room code inside its building." },
          title: { type: "string" },
          description: { type: "string" },
          floor: { type: "integer", minimum: 0 },
          layout: { $ref: "#/components/schemas/Layout" },
          separateKitchen: { type: "boolean" },
          size: { type: "number", description: "Square metres." },
          maxOccupants: { type: "integer" },
          window: { type: "string", enum: ["balcony", "outside", "hallway", "none"] },
          furniture: { type: "string", enum: ["full", "basic", "empty"] },
          privateWasher: { type: "boolean" },
          price: { type: "integer", description: "Monthly rent in VND." },
          originalPrice: { type: "integer", description: "Price before discount, in VND." },
          depositMonths: { type: "number", description: "Deposit, in months of rent." },
          minLeaseMonths: { type: "integer", description: "Minimum lease length in months." },
          status: { type: "string", enum: ["available", "upcoming", "rented"] },
          availableFrom: { type: "string", format: "date-time" },
          isHot: { type: "boolean" },
          images: { type: "array", items: { type: "string", format: "uri" } },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
          building: { $ref: "#/components/schemas/BuildingSummary" },
          sameRooms: {
            type: "array",
            description: "Only with `grouped=true`: every identical unit in this group (including this one), sorted by code.",
            items: {
              type: "object",
              properties: {
                _id: { $ref: "#/components/schemas/ObjectId" },
                code: { type: "string" },
                floor: { type: "integer", minimum: 0 },
                status: { type: "string", enum: ["available", "upcoming"] },
                availableFrom: { type: "string", format: "date-time" },
              },
            },
          },
        },
      },
      ApartmentDetail: {
        allOf: [
          { $ref: "#/components/schemas/Apartment" },
          {
            type: "object",
            properties: { building: { $ref: "#/components/schemas/BuildingDetail" } },
          },
        ],
      },
      ApartmentPage: {
        type: "object",
        required: ["items", "total", "page", "totalPages"],
        properties: {
          items: { type: "array", items: { $ref: "#/components/schemas/Apartment" } },
          total: { type: "integer", description: "Number of matching apartments." },
          totalGroups: { type: "integer", description: "Only with `grouped=true`: number of groups (items across all pages)." },
          page: { type: "integer" },
          totalPages: { type: "integer" },
        },
      },
      MapPins: {
        type: "object",
        required: ["pins", "total", "unmapped"],
        properties: {
          pins: {
            type: "array",
            items: {
              type: "object",
              required: ["street", "area", "lat", "lng", "count", "minPrice"],
              properties: {
                street: { type: "string" },
                ward: { type: "string" },
                area: { type: "string" },
                lat: { type: "number", description: "Latitude of the street (not of a building)." },
                lng: { type: "number", description: "Longitude of the street." },
                count: { type: "integer", description: "Apartments on this street." },
                minPrice: { type: "integer", description: "Cheapest monthly rent on this street, VND." },
              },
            },
          },
          total: { type: "integer", description: "All matching apartments." },
          unmapped: { type: "integer", description: "Matching apartments whose street has no map position yet." },
        },
      },
      Shape: {
        type: "object",
        required: ["kind", "geometry"],
        properties: {
          kind: { type: "string", enum: ["area", "ward", "street"] },
          geometry: {
            type: "object",
            description: "GeoJSON geometry (Polygon, MultiPolygon, LineString or MultiLineString).",
            required: ["type", "coordinates"],
            properties: {
              type: { type: "string" },
              coordinates: { type: "array" },
            },
          },
          bbox: {
            type: "array",
            description: "[south, north, west, east].",
            items: { type: "number" },
            minItems: 4,
            maxItems: 4,
          },
        },
      },
    },
  },
};

// Danh sách thao tác theo thứ tự trong spec: [{ method, path, operation }], dùng cho trang /docs
export function listOperations() {
  const result = [];
  for (const path of Object.keys(OPENAPI.paths)) {
    const item = OPENAPI.paths[path];
    for (const method of Object.keys(item)) {
      result.push({ method: method.toUpperCase(), path: path, operation: item[method] });
    }
  }
  return result;
}

// Ví dụ lệnh curl cho 1 thao tác
export function exampleRequest(path) {
  if (path === "/api/v1/rooms") {
    return "curl '" + SITE_URL + "/api/v1/rooms?area=Qu%E1%BA%ADn%203&layout=studio&maxPrice=9000000&limit=5'";
  }
  if (path === "/api/v1/rooms/{id}") {
    return "curl '" + SITE_URL + "/api/v1/rooms/6b09c802f97f156e302af1ba'";
  }
  if (path === "/api/v1/rooms/map") {
    return "curl '" + SITE_URL + "/api/v1/rooms/map?layout=1br'";
  }
  if (path === "/api/v1/geo/shape") {
    return "curl '" + SITE_URL + "/api/v1/geo/shape?kind=area&area=Qu%E1%BA%ADn%203'";
  }
  return "curl '" + SITE_URL + path + "'";
}
