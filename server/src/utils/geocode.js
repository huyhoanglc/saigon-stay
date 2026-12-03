import Street from "../models/Street.js";
import Building from "../models/Building.js";
import { searchNominatim, HCMC_VIEWBOX } from "./nominatim.js";
import { cleanStreetName } from "./streetName.js";
import { getShape } from "./geoShapes.js";
import { isPointInArea, pickPointOnStreetInArea } from "./geometry.js";

// Đổi cách tra thì tăng số này: các đường đã tra bằng cách cũ sẽ tự được tra lại lúc khởi động.
//   1: tra theo tên (đường + phường / quận) → hay rơi sang quận khác vì Nominatim không hiểu tên quận cũ
//   2: đặt ghim trên đoạn đường nằm TRONG ranh giới phường / quận
//   3: tra không ra thì xoá tọa độ cũ, hiểu tên gõ nhầm ("Đuòng"), nhận đường chạy dọc ranh giới
//   4: hình dạng đường không còn lẫn hẻm, nên đặt lại ghim cho chắc ghim nằm trên đường chính
export const GEOCODE_VERSION = 4;

// Tra tọa độ ghim cho từng tuyến đường (đường + phường). Gọi Nominatim qua nominatim.js
// (đã tự giới hạn 1 request / giây). Chỉ gửi tên đường + phường + khu vực, không gửi số nhà.

// Hàng đợi tra tọa độ: chạy lần lượt từng đường
const queue = [];
let running = false;
// Số lần tra lỗi của từng đường (để thử lại có giới hạn)
const failedAttempts = new Map();

// Gọi Nominatim 1 lần. Trả về [kinh độ, vĩ độ] hoặc null.
async function searchOnce(text) {
  const results = await searchNominatim({ q: text, limit: 5, viewbox: HCMC_VIEWBOX, bounded: 1 });
  if (results.length === 0) {
    return null;
  }

  // Ưu tiên kết quả là đường (class "highway"), không có thì lấy kết quả đầu tiên
  let best = results[0];
  for (const item of results) {
    if (item.category === "highway" || item.class === "highway") {
      best = item;
      break;
    }
  }
  const lng = Number(best.lon);
  const lat = Number(best.lat);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
    return null;
  }
  return [lng, lat];
}

// Cách cũ: tra theo tên, thử lần lượt đường + phường → đường + khu vực → chỉ tên đường.
async function geocodeByName(street, ward, area) {
  const name = cleanStreetName(street);
  const attempts = [];
  if (ward !== "") {
    attempts.push(name + ", " + ward + ", Thành phố Hồ Chí Minh");
  }
  attempts.push(name + ", " + area + ", Thành phố Hồ Chí Minh");
  attempts.push(name + ", Thành phố Hồ Chí Minh");

  for (let i = 0; i < attempts.length; i++) {
    const coordinates = await searchOnce(attempts[i]);
    if (coordinates !== null) {
      return coordinates;
    }
  }
  return null;
}

// Tra tọa độ ghim cho 1 đường + phường + quận.
// 1 trục đường đi qua nhiều quận thì mỗi quận là 1 dòng Street riêng → mỗi quận 1 ghim,
// và ghim phải nằm trên đoạn đường thuộc đúng quận (phường) đó.
async function geocodeStreet(street, ward, area) {
  // Ranh giới khu vực: phường nếu có, không thì quận
  let scope = null;
  if (ward !== "") {
    scope = await getShape("ward", { ward: ward });
  }
  if (scope === null) {
    scope = await getShape("area", { area: area });
  }

  // Không có ranh giới (vd Thủ Đức chưa có phường nào): đành tra theo tên như cũ
  if (scope === null) {
    return geocodeByName(street, ward, area);
  }

  // Lấy hình dạng đường trong khung khu vực, chọn điểm giữa đoạn đường nằm trong ranh giới
  const streetShape = await getShape("street", { street: street, ward: ward, area: area });
  if (streetShape !== null) {
    const point = pickPointOnStreetInArea(streetShape.geometry.coordinates, scope.geometry);
    if (point !== null) {
      return point;
    }
  }

  // Không lấy được hình dạng đường (tên ghi khác trên bản đồ...): tra theo tên,
  // nhưng chỉ nhận khi điểm nằm trong khu vực. Nằm ngoài thì thà không có ghim còn hơn ghim sai quận.
  const byName = await geocodeByName(street, ward, area);
  if (byName !== null && isPointInArea(byName, scope.geometry)) {
    return byName;
  }
  return null;
}

async function processQueue() {
  if (running) {
    return;
  }
  running = true;
  while (queue.length > 0) {
    const streetId = queue.shift();
    try {
      const doc = await Street.findById(streetId);
      // Admin đã tự đặt tọa độ trong lúc chờ thì không ghi đè
      if (doc && doc.source !== "manual") {
        const coordinates = await geocodeStreet(doc.street, doc.ward, doc.area);
        if (coordinates !== null) {
          doc.location = { type: "Point", coordinates: coordinates };
          doc.source = "geocoded";
        } else {
          // Tra không ra: xoá tọa độ cũ (nếu có), thà không có ghim còn hơn ghim sai chỗ
          doc.source = "not_found";
          doc.location = undefined;
        }
        doc.geocodedAt = new Date();
        doc.version = GEOCODE_VERSION;
        await doc.save();
      }
    } catch (err) {
      // Lỗi mạng / Nominatim bận: giữ nguyên dữ liệu cũ, xếp lại cuối hàng đợi (tối đa 3 lần).
      // Nominatim giới hạn tốc độ thì nominatim.js đã tự tạm dừng 2 phút trước lần gọi sau.
      console.error("⚠️ Không tra được tọa độ đường:", err.message);
      let attempts = 1;
      if (failedAttempts.has(streetId)) {
        attempts = failedAttempts.get(streetId) + 1;
      }
      failedAttempts.set(streetId, attempts);
      if (attempts < 3) {
        queue.push(streetId);
      }
    }
  }
  running = false;
}

// Đảm bảo đường + phường này có trong collection Street, chưa có tọa độ thì xếp hàng tra.
// Gọi khi tạo / sửa tòa nhà. Không bao giờ ném lỗi (bản đồ hỏng không được làm hỏng việc lưu tòa).
export async function ensureStreet(street, ward, area) {
  try {
    if (!street || !area) {
      return;
    }
    let wardValue = "";
    if (ward) {
      wardValue = ward;
    }
    const doc = await Street.findOneAndUpdate(
      { street: street, ward: wardValue, area: area },
      { $setOnInsert: { source: "pending" } },
      // returnDocument "after": trả về bản ghi sau khi tạo / sửa (thay cho "new: true" đã bị Mongoose 9 khai tử)
      { upsert: true, returnDocument: "after" },
    );
    if (doc.source === "pending" && !queue.includes(String(doc._id))) {
      queue.push(String(doc._id));
      processQueue();
    }
  } catch (err) {
    console.error("⚠️ Không lưu được tuyến đường:", err.message);
  }
}

// Chạy lúc khởi động server: tạo dòng Street cho mọi đường đang có tòa nhà,
// rồi tra tọa độ những đường còn "pending" (chạy nền, không chặn server).
export async function syncStreets() {
  try {
    const addresses = await Building.aggregate([
      {
        $group: {
          _id: { street: "$address.street", ward: "$address.ward", area: "$address.area" },
        },
      },
    ]);
    for (const item of addresses) {
      await ensureStreet(item._id.street, item._id.ward, item._id.area);
    }

    // Đường đã tra bằng cách cũ (version thấp hơn) thì tra lại. Ghim admin đặt tay giữ nguyên.
    const outdated = await Street.find({
      source: { $in: ["geocoded", "not_found"] },
      $or: [{ version: { $exists: false } }, { version: { $lt: GEOCODE_VERSION } }],
    }).select("_id");
    for (const doc of outdated) {
      requeueStreet(doc._id);
    }
  } catch (err) {
    console.error("⚠️ Không đồng bộ được danh sách đường:", err.message);
  }
}

// Admin bấm "Tra lại": đưa về pending rồi xếp hàng tra
export function requeueStreet(streetId) {
  const id = String(streetId);
  if (!queue.includes(id)) {
    queue.push(id);
    processQueue();
  }
}
