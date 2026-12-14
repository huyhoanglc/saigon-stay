import { useRef, useState } from "react";
import { TileLayer } from "react-leaflet";

// Nền bản đồ. Mặc định dùng OpenStreetMap; một số mạng wifi / nhà mạng chặn DNS của
// tile.openstreetmap.org làm bản đồ trắng trơn, nên ô nền tải lỗi liên tục mà chưa ô nào
// tải được thì tự chuyển sang CARTO (cũng là dữ liệu OpenStreetMap, khác máy chủ).
const PROVIDERS = {
  osm: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    subdomains: "abc",
    attribution: "&copy; OpenStreetMap",
  },
  carto: {
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    subdomains: "abcd",
    attribution: "&copy; OpenStreetMap &copy; CARTO",
  },
};

// Lỗi bấy nhiêu ô liền mà chưa có ô nào tải được thì coi như máy chủ bị chặn
const ERRORS_BEFORE_FALLBACK = 3;
// Nhớ lựa chọn trong phiên, để bản đồ mở sau (trang chi tiết, trang bản đồ) vào thẳng CARTO
const STORAGE_KEY = "mapTileProvider";

function readSavedProvider() {
  try {
    if (sessionStorage.getItem(STORAGE_KEY) === "carto") {
      return "carto";
    }
  } catch {
    // sessionStorage bị tắt thì thôi, dùng mặc định
  }
  return "osm";
}

export default function BaseTiles({ maxZoom }) {
  const [provider, setProvider] = useState(readSavedProvider);
  const stats = useRef({ errors: 0, loaded: 0 });

  function handleTileLoad() {
    stats.current.loaded = stats.current.loaded + 1;
  }

  function handleTileError() {
    if (provider !== "osm" || stats.current.loaded > 0) {
      return;
    }
    stats.current.errors = stats.current.errors + 1;
    if (stats.current.errors >= ERRORS_BEFORE_FALLBACK) {
      try {
        sessionStorage.setItem(STORAGE_KEY, "carto");
      } catch {
        // không lưu được cũng không sao
      }
      setProvider("carto");
    }
  }

  const config = PROVIDERS[provider];
  // Đổi key để Leaflet tạo lớp nền mới với máy chủ mới.
  // Lớp "map-tiles" làm dịu màu bằng CSS (index.css) để ghim nổi bật hơn.
  return (
    <TileLayer
      key={provider}
      className="map-tiles"
      url={config.url}
      subdomains={config.subdomains}
      attribution={config.attribution}
      maxZoom={maxZoom}
      eventHandlers={{ tileload: handleTileLoad, tileerror: handleTileError }}
    />
  );
}
