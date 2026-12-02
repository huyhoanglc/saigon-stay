import Street from "../models/Street.js";
import Building from "../models/Building.js";

// Tra tọa độ tuyến đường bằng Nominatim (dịch vụ tìm địa chỉ miễn phí của OpenStreetMap).
// Quy định của Nominatim: tối đa 1 request / giây và phải có User-Agent riêng.
// Chỉ gửi TÊN ĐƯỜNG + phường + khu vực, không bao giờ gửi số nhà.
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "SaiGonStay/1.0";
const DELAY_MS = 1100;

// Khung bao quanh TP.HCM (sau sáp nhập 2025): chỉ nhận kết quả trong khung này
const HCMC_VIEWBOX = "106.30,11.50,107.60,10.30";

// Hàng đợi tra tọa độ: chạy lần lượt từng đường, cách nhau hơn 1 giây
const queue = [];
let running = false;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// "Hẻm 499 Cách Mạng Tháng Tám" → "Cách Mạng Tháng Tám" (bản đồ không có tên hẻm)
export function cleanStreetName(street) {
  let name = street.trim();
  name = name.replace(/^(hẻm xe hơi|hxh|hẻm|hem|kiệt|ngõ|ngách)\s*[\d/]*\s*/i, "");
  // "Đường Lê Văn Sỹ" → "Lê Văn Sỹ"
  name = name.replace(/^đường\s+/i, "");
  return name.trim();
}

// Gọi Nominatim 1 lần. Trả về [kinh độ, vĩ độ] hoặc null.
async function searchOnce(text) {
  const params = new URLSearchParams({
    q: text,
    format: "jsonv2",
    limit: "5",
    countrycodes: "vn",
    viewbox: HCMC_VIEWBOX,
    bounded: "1",
    "accept-language": "vi",
  });

  const response = await fetch(NOMINATIM_URL + "?" + params.toString(), {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    throw new Error("Nominatim HTTP " + response.status);
  }
  const results = await response.json();
  if (!Array.isArray(results) || results.length === 0) {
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

// Thử lần lượt từ cụ thể tới chung chung: đường + phường → đường + khu vực → chỉ tên đường.
// Phường mới (sau 2025) có thể chưa có trên bản đồ nên cần các lần thử sau.
async function geocodeStreet(street, ward, area) {
  const name = cleanStreetName(street);
  const attempts = [];
  if (ward !== "") {
    attempts.push(name + ", " + ward + ", Thành phố Hồ Chí Minh");
  }
  attempts.push(name + ", " + area + ", Thành phố Hồ Chí Minh");
  attempts.push(name + ", Thành phố Hồ Chí Minh");

  for (let i = 0; i < attempts.length; i++) {
    if (i > 0) {
      await wait(DELAY_MS);
    }
    const coordinates = await searchOnce(attempts[i]);
    if (coordinates !== null) {
      return coordinates;
    }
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
          doc.source = "not_found";
        }
        doc.geocodedAt = new Date();
        await doc.save();
      }
    } catch (err) {
      // Lỗi mạng / Nominatim bận: để "pending", lần khởi động server sau sẽ thử lại
      console.error("⚠️ Không tra được tọa độ đường:", err.message);
    }
    await wait(DELAY_MS);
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
      { upsert: true, new: true },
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
