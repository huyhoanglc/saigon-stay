import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatShort } from "../../utils/format";
import { pinKey } from "./pinKey";

// Trung tâm TP.HCM (chợ Bến Thành), dùng khi chưa có ghim nào
const HCMC_CENTER = [10.7769, 106.7009];
const DEFAULT_ZOOM = 13;
const MAX_ZOOM = 18;

// 2 ghim cách nhau dưới khoảng này (pixel trên màn hình) thì gộp thành 1 bong bóng
const CLUSTER_RADIUS = 56;

// Nhiều đường tra ra cùng 1 điểm (vd cùng tên đường, khác phường nhưng phường chưa có trên bản đồ)
// thì đẩy lệch nhẹ để không chồng khít lên nhau, phóng to hết cỡ vẫn bấm được từng ghim.
function spreadDuplicates(pins) {
  const seen = new Map();
  const result = [];
  for (const pin of pins) {
    const key = pin.lat.toFixed(5) + "," + pin.lng.toFixed(5);
    let index = 0;
    if (seen.has(key)) {
      index = seen.get(key) + 1;
    }
    seen.set(key, index);
    result.push({ ...pin, lng: pin.lng + index * 0.0006 });
  }
  return result;
}

// Gộp các ghim gần nhau theo mức zoom hiện tại.
// Đổi tọa độ sang pixel ở mức zoom đó, ghim nào nằm trong CLUSTER_RADIUS của nhóm trước thì vào nhóm đó.
function clusterPins(map, pins, zoom) {
  const groups = [];
  for (const pin of pins) {
    const point = map.project([pin.lat, pin.lng], zoom);
    let found = null;
    for (const group of groups) {
      const dx = group.x - point.x;
      const dy = group.y - point.y;
      if (Math.sqrt(dx * dx + dy * dy) < CLUSTER_RADIUS) {
        found = group;
        break;
      }
    }
    if (found) {
      found.pins.push(pin);
      found.count = found.count + pin.count;
    } else {
      groups.push({ x: point.x, y: point.y, pins: [pin], count: pin.count });
    }
  }
  return groups;
}

// Ghim dạng bong bóng chữ (HTML), căn giữa đúng điểm tọa độ
function createIcon(text, variant) {
  let cls =
    "absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-3 py-1 text-sm font-bold shadow-md transition";
  if (variant === "selected") {
    cls = cls + " bg-slate-900 text-white ring-4 ring-emerald-400/60";
  } else if (variant === "cluster") {
    cls = cls + " bg-emerald-700 px-4 py-1.5 text-white ring-4 ring-emerald-600/30";
  } else if (variant === "single") {
    cls = cls + " border-2 border-emerald-600 bg-white text-slate-900";
  } else {
    cls = cls + " bg-emerald-600 text-white";
  }
  return L.divIcon({
    className: "",
    html: '<div class="' + cls + '">' + text + "</div>",
    iconSize: [0, 0],
  });
}

// Lớp ghim: tính lại nhóm mỗi khi zoom / kéo bản đồ
function PinLayer({ pins, selectedKey, onSelectPin }) {
  const { t } = useTranslation();
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
  });

  const groups = clusterPins(map, pins, zoom);

  return groups.map((group) => {
    const first = group.pins[0];

    // 1 tuyến đường: bấm để xem phòng trên đường đó
    if (group.pins.length === 1) {
      const key = pinKey(first);
      let text = t("map.rooms", { count: first.count });
      let variant = "street";
      if (first.count === 1) {
        // Chỉ 1 phòng thì hiện giá luôn, giống các trang thuê nhà lớn
        text = formatShort(first.minPrice);
        variant = "single";
      }
      if (key === selectedKey) {
        variant = "selected";
      }
      return (
        <Marker
          key={key}
          position={[first.lat, first.lng]}
          icon={createIcon(text, variant)}
          title={first.street + ", " + first.ward}
          eventHandlers={{ click: () => onSelectPin(first) }}
        />
      );
    }

    // Nhiều tuyến đường gần nhau: bấm thì phóng to vào khu đó để tách ra
    const points = [];
    for (const pin of group.pins) {
      points.push([pin.lat, pin.lng]);
    }
    const bounds = L.latLngBounds(points);
    return (
      <Marker
        key={"cluster-" + pinKey(first)}
        position={bounds.getCenter()}
        icon={createIcon(t("map.rooms", { count: group.count }), "cluster")}
        title={t("map.zoomIn")}
        eventHandlers={{
          click: () => map.fitBounds(bounds, { padding: [80, 80], maxZoom: MAX_ZOOM }),
        }}
      />
    );
  });
}

// Mỗi lần có danh sách ghim mới (đổi bộ lọc) thì canh bản đồ cho thấy hết các ghim
function FitToPins({ pins }) {
  const map = useMap();
  useEffect(() => {
    if (pins.length === 0) {
      return;
    }
    const points = [];
    for (const pin of pins) {
      points.push([pin.lat, pin.lng]);
    }
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
  }, [map, pins]);
  return null;
}

export default function RoomMap({ pins, selectedKey, onSelectPin }) {
  // Chỉ tính lại khi danh sách ghim từ server đổi (giữ cùng 1 mảng để FitToPins không canh lại mỗi lần vẽ)
  const spreadPins = useMemo(() => spreadDuplicates(pins), [pins]);

  return (
    <MapContainer center={HCMC_CENTER} zoom={DEFAULT_ZOOM} maxZoom={MAX_ZOOM} className="h-full w-full">
      {/* Bản đồ nền miễn phí của OpenStreetMap, bắt buộc ghi nguồn */}
      <TileLayer
        className="map-tiles"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={MAX_ZOOM}
      />
      <FitToPins pins={spreadPins} />
      <PinLayer pins={spreadPins} selectedKey={selectedKey} onSelectPin={onSelectPin} />
    </MapContainer>
  );
}
