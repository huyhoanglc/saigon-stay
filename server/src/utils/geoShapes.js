import GeoShape from "../models/GeoShape.js";
import Street from "../models/Street.js";
import { searchNominatim, HCMC_VIEWBOX } from "./nominatim.js";
import { cleanStreetName, cleanMapStreetName, normalizeVietnamese } from "./streetName.js";
import { bridgeStreetGaps, keepConnectedLines } from "./geometry.js";

// Lấy hình dạng khu vực để vẽ lên bản đồ: ranh giới quận cũ, phường mới, hoặc cả tuyến đường.
// Tra Nominatim 1 lần rồi lưu vào collection GeoShape. Tra không ra thì 7 ngày sau mới thử lại.
const RETRY_NOT_FOUND_MS = 7 * 24 * 60 * 60 * 1000;

// Đổi cách lấy hình dạng thì tăng số này: bản lưu đệm cũ bị bỏ và lấy lại 1 lần.
//   1: so tên chính xác
//   2: so tên sau khi chuẩn hoá dấu tiếng Việt và chữ "Ð" (Iceland) → "Đ"
//   3: đường lấy đủ đoạn (tắt gộp trùng tên, lấy nhiều trang) + tự nối khoảng hở ngắn ở ngã tư
//   4: không lấy nhầm hẻm ("Hẻm 112 Bùi Hữu Nghĩa") thành đường chính, nối khoảng hở chặt hơn
//   5: vẽ trọn trục đường (lan theo các đoạn nối liền), không cắt ngang ranh giới quận
const SHAPE_VERSION = 5;

// Độ đơn giản hoá đường viền (độ): càng lớn càng ít điểm, file nhẹ hơn nhưng kém chi tiết
const POLYGON_THRESHOLD = 0.0003;
const STREET_THRESHOLD = 0.00005;
const MAX_STREET_PAGES = 8;
// Nới khung tìm đường thêm ~3 km mỗi phía, để vẽ trọn trục đường đi qua nhiều quận
const STREET_EXTEND = 0.03;
// Khoảng hở tối đa được tự nối giữa 2 đoạn đường (~60 m, đủ cho 1 ngã tư)
const MAX_STREET_GAP = 0.00055;

// So 2 tên không phân biệt hoa thường, sau khi đưa dấu tiếng Việt / chữ "Đ" về cùng kiểu mã
function sameName(a, b) {
  const left = normalizeVietnamese(String(a)).trim().toLowerCase();
  const right = normalizeVietnamese(String(b)).trim().toLowerCase();
  return left === right;
}

function isPolygon(geometry) {
  if (!geometry) {
    return false;
  }
  return geometry.type === "Polygon" || geometry.type === "MultiPolygon";
}

// boundingbox của Nominatim là chuỗi [nam, bắc, tây, đông] → đổi sang số
function readBbox(item) {
  const box = item.boundingbox;
  if (!Array.isArray(box) || box.length !== 4) {
    return undefined;
  }
  const result = [];
  for (const value of box) {
    result.push(Number(value));
  }
  return result;
}

// [nam, bắc, tây, đông] → viewbox của Nominatim "tây,bắc,đông,nam" (nới rộng thêm 1 chút)
function bboxToViewbox(bbox) {
  const pad = 0.003;
  return [bbox[2] - pad, bbox[1] + pad, bbox[3] + pad, bbox[0] - pad].join(",");
}

// Tìm ranh giới hành chính có đúng tên. Trả về { geometry, bbox } hoặc null.
async function findBoundary(name) {
  const results = await searchNominatim({
    q: name + ", Thành phố Hồ Chí Minh",
    limit: 5,
    viewbox: HCMC_VIEWBOX,
    bounded: 1,
    polygon_geojson: 1,
    polygon_threshold: POLYGON_THRESHOLD,
  });
  for (const item of results) {
    if (item.category === "boundary" && isPolygon(item.geojson) && sameName(item.name, name)) {
      return { geometry: item.geojson, bbox: readBbox(item) };
    }
  }
  return null;
}

// Quận cũ: dữ liệu ghi "Quận 3", "Bình Thạnh", "Thủ Đức"... Sau 2025 không còn quận,
// nhưng OpenStreetMap vẫn giữ ranh giới cũ (loại "historic"), tra được bằng tên đầy đủ.
async function fetchAreaShape(area) {
  const names = [];
  if (/^(quận|huyện|thành phố|thị xã)\s/i.test(area)) {
    names.push(area);
  } else {
    names.push("Quận " + area);
    names.push("Thành phố " + area);
    names.push("Huyện " + area);
  }
  for (const name of names) {
    const shape = await findBoundary(name);
    if (shape !== null) {
      return shape;
    }
  }
  return null;
}

async function fetchWardShape(ward) {
  return findBoundary(ward);
}

// Tuyến đường: Nominatim trả mỗi đoạn đường 1 kết quả, gom lại thành MultiLineString.
// scopeBbox: khung của phường (hoặc quận) có phòng. Tìm trong khung rộng hơn ~3 km rồi chỉ giữ các đoạn
// NỐI LIỀN với đoạn trong khung đó → vẽ trọn cả trục đường (không bị cắt ngang ranh giới quận),
// nhưng không lấy nhầm đường trùng tên ở nơi khác.
async function fetchStreetShape(street, scopeBbox) {
  let viewbox = HCMC_VIEWBOX;
  if (scopeBbox) {
    const wide = [
      scopeBbox[0] - STREET_EXTEND,
      scopeBbox[1] + STREET_EXTEND,
      scopeBbox[2] - STREET_EXTEND,
      scopeBbox[3] + STREET_EXTEND,
    ];
    viewbox = bboxToViewbox(wide);
  }

  const name = cleanStreetName(street);

  // Nominatim trả tối đa 40 kết quả mỗi lần và mặc định gộp các đoạn trùng tên (dedupe) → đường bị gãy.
  // Tắt gộp (dedupe: 0) và lấy thêm "trang sau" bằng exclude_place_ids (bỏ các đoạn đã có), tối đa 6 lần.
  const results = [];
  const seenIds = [];
  for (let page = 0; page < MAX_STREET_PAGES; page++) {
    const params = {
      q: name,
      limit: 40,
      viewbox: viewbox,
      bounded: 1,
      dedupe: 0,
      polygon_geojson: 1,
      polygon_threshold: STREET_THRESHOLD,
    };
    if (seenIds.length > 0) {
      params.exclude_place_ids = seenIds.join(",");
    }
    const pageResults = await searchNominatim(params);
    for (const item of pageResults) {
      seenIds.push(item.place_id);
      results.push(item);
    }
    if (pageResults.length < 40) {
      break;
    }
  }

  const lines = [];
  for (const item of results) {
    // Tên trên OpenStreetMap thường có chữ "Đường" phía trước ("Đường Lê Văn Sỹ"), bỏ đi rồi mới so.
    // Hẻm ("Hẻm 112 Bùi Hữu Nghĩa") giữ nguyên tên nên không bị lấy nhầm thành đường chính.
    if (item.category !== "highway" || !item.geojson || !sameName(cleanMapStreetName(item.name || ""), name)) {
      continue;
    }
    if (item.geojson.type === "LineString") {
      lines.push(item.geojson.coordinates);
    } else if (item.geojson.type === "MultiLineString") {
      for (const line of item.geojson.coordinates) {
        lines.push(line);
      }
    }
  }
  // Chỉ giữ các đoạn nối liền với khu vực có phòng
  let connected = lines;
  if (scopeBbox) {
    connected = keepConnectedLines(lines, scopeBbox, MAX_STREET_GAP);
  }
  if (connected.length === 0) {
    return null;
  }

  // Nối các khoảng hở ngắn (đoạn ngã tư thiếu tên trên bản đồ) để đường liền mạch
  const joinedLines = bridgeStreetGaps(connected, MAX_STREET_GAP);

  // Tự tính khung bao từ các điểm của đường
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  for (const line of connected) {
    for (const point of line) {
      west = Math.min(west, point[0]);
      east = Math.max(east, point[0]);
      south = Math.min(south, point[1]);
      north = Math.max(north, point[1]);
    }
  }
  return {
    geometry: { type: "MultiLineString", coordinates: joinedLines },
    bbox: [south, north, west, east],
  };
}

// Tra thẳng Nominatim, không đọc / ghi DB (getShape mới lưu đệm). Trả về { geometry, bbox } hoặc null.
export async function fetchShape(kind, params, scopeBbox) {
  if (kind === "area") {
    return fetchAreaShape(params.area);
  }
  if (kind === "ward") {
    return fetchWardShape(params.ward);
  }
  return fetchStreetShape(params.street, scopeBbox);
}

// Ghép ranh giới các phường thuộc 1 khu vực thành 1 MultiPolygon. Không có phường nào thì null.
async function combineWardShapes(area) {
  const wards = await Street.distinct("ward", { area: area, ward: { $ne: "" } });
  const polygons = [];
  let bbox = null;
  for (const ward of wards) {
    const wardShape = await getShape("ward", { ward: ward });
    if (wardShape === null) {
      continue;
    }
    if (wardShape.geometry.type === "Polygon") {
      polygons.push(wardShape.geometry.coordinates);
    } else {
      for (const polygon of wardShape.geometry.coordinates) {
        polygons.push(polygon);
      }
    }
    // Khung bao chung: lấy rộng nhất của các phường
    const box = wardShape.bbox;
    if (bbox === null) {
      bbox = box.slice();
    } else {
      bbox = [Math.min(bbox[0], box[0]), Math.max(bbox[1], box[1]), Math.min(bbox[2], box[2]), Math.max(bbox[3], box[3])];
    }
  }
  if (polygons.length === 0) {
    return null;
  }
  return { geometry: { type: "MultiPolygon", coordinates: polygons }, bbox: bbox };
}

function buildKey(kind, params) {
  if (kind === "area") {
    return "area|" + params.area;
  }
  if (kind === "ward") {
    return "ward|" + params.ward;
  }
  return "street|" + params.street + "|" + params.ward + "|" + params.area;
}

// Lấy hình dạng (có lưu đệm). kind: "area" | "ward" | "street".
// params: { area } | { ward } | { street, ward, area }. Trả về { kind, geometry, bbox } hoặc null.
export async function getShape(kind, params) {
  const key = buildKey(kind, params);

  const cached = await GeoShape.findOne({ key: key });
  // Bản lưu bằng cách cũ (version thấp hơn) thì coi như chưa có
  if (cached && cached.version >= SHAPE_VERSION) {
    if (cached.found) {
      return { kind: kind, geometry: cached.geometry, bbox: cached.bbox };
    }
    // Lần trước tra không ra: chưa đủ 7 ngày thì thôi, khỏi gọi Nominatim lại
    if (Date.now() - cached.fetchedAt.getTime() < RETRY_NOT_FOUND_MS) {
      return null;
    }
  }

  // Đường: lấy khung của phường (hoặc quận) trước để giới hạn vùng tìm
  let scopeBbox = null;
  if (kind === "street") {
    let scope = null;
    if (params.ward !== "") {
      scope = await getShape("ward", { ward: params.ward });
    }
    if (scope === null && params.area !== "") {
      scope = await getShape("area", { area: params.area });
    }
    if (scope !== null) {
      scopeBbox = scope.bbox;
    }
  }

  let shape = await fetchShape(kind, params, scopeBbox);

  // Khu vực không còn ranh giới trên bản đồ (vd Thủ Đức sau sáp nhập):
  // ghép ranh giới các phường có phòng trong khu vực đó để vẽ thay
  if (shape === null && kind === "area") {
    shape = await combineWardShapes(params.area);
  }

  const update = { kind: kind, found: false, fetchedAt: new Date(), version: SHAPE_VERSION };
  if (shape !== null) {
    update.found = true;
    update.geometry = shape.geometry;
    update.bbox = shape.bbox;
  }
  await GeoShape.findOneAndUpdate({ key: key }, update, { upsert: true });

  if (shape === null) {
    return null;
  }
  return { kind: kind, geometry: shape.geometry, bbox: shape.bbox };
}
