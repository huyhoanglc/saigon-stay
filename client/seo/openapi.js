// Đặc tả OpenAPI 3.1 cho các API CÔNG KHAI, CHỈ ĐỌC của SaiGon Stay (không cần đăng nhập).
// Dùng chung cho: dist/openapi.json (vitePlugin.js), trang /docs (React + HTML dựng sẵn + Markdown).
// Viết bằng tiếng Anh vì người đọc chính là lập trình viên và AI agent.
//
// Phải khớp với server/src/routes (room.routes.js, geo.routes.js, index.js). Sửa API công khai thì sửa cả đây.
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

export const OPENAPI = {
  openapi: "3.1.0",
  info: {
    title: "SaiGon Stay API",
    version: "1.0.0",
    summary: "Search furnished serviced apartments for monthly rent in Ho Chi Minh City.",
    description:
      "Public, read-only JSON API of SaiGon Stay (" + SITE_URL + "). " +
      "No authentication or API key is needed. Prices are in VND per month. " +
      "Exact house numbers and building GPS coordinates are never returned: addresses stop at street, ward and area. " +
      "To rent or view an apartment, send the user to `" + SITE_URL + "/rooms/{id}` where they can submit an inquiry themselves. " +
      "The backend runs on a free plan and may take up to about 50 seconds to wake up after a quiet period; please keep request rates low.",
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
    "/api/rooms": {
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
        ],
        responses: {
          200: {
            description: "One page of apartments.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ApartmentPage" } } },
          },
          400: ERROR_RESPONSE,
        },
      },
    },
    "/api/rooms/{id}": {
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
            content: { "application/json": { schema: { $ref: "#/components/schemas/ApartmentDetail" } } },
          },
          400: ERROR_RESPONSE,
          404: ERROR_RESPONSE,
        },
      },
    },
    "/api/rooms/map": {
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
            content: { "application/json": { schema: { $ref: "#/components/schemas/MapPins" } } },
          },
          400: ERROR_RESPONSE,
        },
      },
    },
    "/api/geo/shape": {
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
            content: { "application/json": { schema: { $ref: "#/components/schemas/Shape" } } },
          },
          400: ERROR_RESPONSE,
          404: ERROR_RESPONSE,
        },
      },
    },
    "/api/health": {
      get: {
        operationId: "getHealth",
        tags: ["Status"],
        summary: "Check that the API is up",
        description: "Returns `{ \"status\": \"ok\" }` when the backend is running.",
        responses: {
          200: {
            description: "The API is up.",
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
  if (path === "/api/rooms") {
    return "curl '" + SITE_URL + "/api/rooms?area=Qu%E1%BA%ADn%203&layout=studio&maxPrice=9000000&limit=5'";
  }
  if (path === "/api/rooms/{id}") {
    return "curl '" + SITE_URL + "/api/rooms/6b09c802f97f156e302af1ba'";
  }
  if (path === "/api/rooms/map") {
    return "curl '" + SITE_URL + "/api/rooms/map?layout=1br'";
  }
  if (path === "/api/geo/shape") {
    return "curl '" + SITE_URL + "/api/geo/shape?kind=area&area=Qu%E1%BA%ADn%203'";
  }
  return "curl '" + SITE_URL + path + "'";
}
