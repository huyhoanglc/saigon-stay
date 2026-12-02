// Gọi Nominatim (dịch vụ tìm địa chỉ miễn phí của OpenStreetMap), dùng chung cho
// tra tọa độ đường (geocode.js) và lấy ranh giới quận / phường / hình dạng đường (geoShapes.js).
// Quy định của Nominatim: tối đa 1 request / giây và phải có User-Agent riêng.
// Chỉ gửi tên đường / phường / khu vực, không bao giờ gửi số nhà.
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "SaiGonStay/1.0";
const DELAY_MS = 1100;
const COOLDOWN_MS = 2 * 60 * 1000;

// Khung bao quanh TP.HCM (sau sáp nhập 2025): "tây,bắc,đông,nam"
export const HCMC_VIEWBOX = "106.30,11.50,107.60,10.30";

// Thời điểm sớm nhất được gửi request tiếp theo.
// Nhiều chỗ gọi cùng lúc thì mỗi lần gọi "giữ chỗ" 1 lượt, xếp nối đuôi nhau cách 1,1 giây.
let nextAllowedAt = 0;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForTurn() {
  const now = Date.now();
  let start = now;
  if (nextAllowedAt > now) {
    start = nextAllowedAt;
  }
  nextAllowedAt = start + DELAY_MS;
  if (start > now) {
    await wait(start - now);
  }
}

// Tìm kiếm. params là object query của Nominatim (q, limit, viewbox, polygon_geojson...).
// Trả về mảng kết quả (có thể rỗng). Lỗi mạng / HTTP thì ném lỗi.
export async function searchNominatim(params) {
  await waitForTurn();

  const query = new URLSearchParams({
    format: "jsonv2",
    countrycodes: "vn",
    "accept-language": "vi",
  });
  for (const key of Object.keys(params)) {
    query.set(key, String(params[key]));
  }

  const response = await fetch(NOMINATIM_URL + "?" + query.toString(), {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    // Bị giới hạn tốc độ (429 / 629) hoặc máy chủ quá tải (503): tạm ngưng mọi lần gọi trong 2 phút,
    // để không bị Nominatim chặn hẳn vì gọi dồn
    if (response.status === 429 || response.status === 629 || response.status === 503) {
      nextAllowedAt = Date.now() + COOLDOWN_MS;
      console.error("⚠️ Nominatim đang giới hạn tốc độ (HTTP " + response.status + "), tạm dừng 2 phút");
    }
    throw new Error("Nominatim HTTP " + response.status);
  }
  const results = await response.json();
  if (!Array.isArray(results)) {
    return [];
  }
  return results;
}
