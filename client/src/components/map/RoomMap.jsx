import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { MapContainer, Marker, GeoJSON, Polygon, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatShort } from "../../utils/format";
import { pinKey } from "./pinKey";
import HideLeafletPrefix from "./HideLeafletPrefix";
import BaseTiles from "./BaseTiles";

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

// Ghim 1 tuyến đường: bong bóng chữ có đuôi nhọn, đầu đuôi chạm đúng điểm tọa độ.
// variant: street (xanh) | single (trắng, hiện giá) | selected (đang chọn) | highlighted (rê chuột ở danh sách)
function createPinIcon(text, variant) {
  let bubble =
    "relative rounded-full px-3 py-1 text-[13px] font-bold shadow-lg shadow-slate-900/20 transition duration-150 group-hover:scale-110 origin-bottom";
  let tail = "absolute -bottom-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45";
  if (variant === "selected") {
    bubble = bubble + " scale-110 bg-slate-900 text-white";
    tail = tail + " bg-slate-900";
  } else if (variant === "highlighted") {
    bubble = bubble + " scale-110 bg-emerald-800 text-white ring-4 ring-emerald-400/40";
    tail = tail + " bg-emerald-800";
  } else if (variant === "single") {
    bubble = bubble + " border border-emerald-600 bg-white text-slate-900";
    tail = tail + " border-b border-r border-emerald-600 bg-white";
  } else {
    bubble = bubble + " bg-emerald-600 text-white";
    tail = tail + " bg-emerald-600";
  }
  const html =
    '<div class="group absolute -translate-x-1/2 -translate-y-full cursor-pointer whitespace-nowrap pb-1.5">' +
    '<div class="' + bubble + '">' + text + '<span class="' + tail + '"></span></div>' +
    "</div>";
  return L.divIcon({ className: "", html: html, iconSize: [0, 0] });
}

// Bong bóng gộp nhiều tuyến đường: hình tròn có quầng, căn giữa điểm
function createClusterIcon(text, highlighted) {
  let cls =
    "absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-bold text-white shadow-lg transition duration-150 hover:scale-110";
  if (highlighted) {
    cls = cls + " scale-110 bg-emerald-800 ring-8 ring-emerald-400/40";
  } else {
    cls = cls + " bg-emerald-700/95 ring-8 ring-emerald-500/20";
  }
  return L.divIcon({ className: "", html: '<div class="' + cls + '">' + text + "</div>", iconSize: [0, 0] });
}

// Lớp ghim: tính lại nhóm mỗi khi zoom
function PinLayer({ pins, selectedStreet, selectedWard, highlightKey, onSelectPin }) {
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
      // Ghim tòa nhà (nhân viên): nhiều tòa cùng 1 đường nên key React phải theo id tòa
      let markerKey = key;
      let markerTitle = first.street + ", " + first.ward;
      if (first.building) {
        markerKey = first.building;
        markerTitle = first.houseNumber + " " + first.street + " (" + first.name + ")";
        if (!first.exact) {
          markerTitle = markerTitle + " - " + t("map.approximate");
        }
      }
      let text = t("map.rooms", { count: first.count });
      let variant = "street";
      if (first.count === 1) {
        // Chỉ 1 phòng thì hiện giá luôn, giống các trang thuê nhà lớn
        text = formatShort(first.minPrice);
        variant = "single";
      }
      // Ghim đang chọn / đang được làm sáng thì nằm trên các ghim khác
      let zIndex = 0;
      let isSelected = false;
      if (selectedStreet !== "" && first.street === selectedStreet) {
        isSelected = selectedWard === "" || first.ward === selectedWard;
      }
      if (isSelected) {
        variant = "selected";
        zIndex = 1000;
      } else if (key === highlightKey) {
        variant = "highlighted";
        zIndex = 900;
      }
      return (
        <Marker
          key={markerKey}
          position={[first.lat, first.lng]}
          icon={createPinIcon(text, variant)}
          zIndexOffset={zIndex}
          title={markerTitle}
          eventHandlers={{ click: () => onSelectPin(first) }}
        />
      );
    }

    // Nhiều tuyến đường gần nhau: bấm thì phóng to vào khu đó để tách ra
    const points = [];
    let containsHighlight = false;
    for (const pin of group.pins) {
      points.push([pin.lat, pin.lng]);
      if (pinKey(pin) === highlightKey) {
        containsHighlight = true;
      }
    }
    const bounds = L.latLngBounds(points);
    let clusterKey = "cluster-" + pinKey(first);
    if (first.building) {
      clusterKey = "cluster-" + first.building;
    }
    return (
      <Marker
        key={clusterKey}
        position={bounds.getCenter()}
        icon={createClusterIcon(t("map.rooms", { count: group.count }), containsHighlight)}
        title={t("map.zoomIn")}
        eventHandlers={{
          click: () => map.fitBounds(bounds, { padding: [80, 80], maxZoom: MAX_ZOOM }),
        }}
      />
    );
  });
}

// Canh bản đồ: đang lọc quận / phường / đường thì phóng tới khu đó, không thì cho thấy hết các ghim.
// Chạy lại mỗi khi có danh sách ghim mới hoặc hình dạng khu vực mới.
function FitView({ pins, shapes }) {
  const map = useMap();
  useEffect(() => {
    if (shapes.length > 0) {
      // Khung chung của mọi khu vực đang chọn. bbox = [nam, bắc, tây, đông]
      const bounds = L.latLngBounds([]);
      for (const shape of shapes) {
        const box = shape.bbox;
        bounds.extend([box[0], box[2]]);
        bounds.extend([box[1], box[3]]);
      }
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
      return;
    }
    if (pins.length === 0) {
      return;
    }
    const points = [];
    for (const pin of pins) {
      points.push([pin.lat, pin.lng]);
    }
    map.fitBounds(L.latLngBounds(points), { padding: [60, 60], maxZoom: 15 });
  }, [map, pins, shapes]);
  return null;
}

// Khung bản đồ đổi kích thước (vd thu gọn / mở danh sách bên trái) thì báo Leaflet đo lại,
// không thì phần mới lộ ra sẽ trống, không có ô bản đồ
function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

// Kiểu vẽ khu vực đang lọc: nét trắng to bên dưới (quầng) + nét xanh đậm bên trên,
// để viền nổi rõ trên mọi nền (công viên, sông cũng màu xanh)
const HALO_STYLE = { color: "#ffffff", weight: 8, opacity: 0.95, fill: false, lineCap: "round", lineJoin: "round" };
const AREA_BORDER_STYLE = { color: "#047857", weight: 3.5, opacity: 1, fill: false, lineJoin: "round" };
const STREET_HALO_STYLE = { color: "#ffffff", weight: 12, opacity: 0.95, lineCap: "round", lineJoin: "round" };
const STREET_STYLE = { color: "#059669", weight: 6, opacity: 1, lineCap: "round", lineJoin: "round" };

// Lớp phủ tối bên ngoài khu vực: 1 hình chữ nhật phủ cả thế giới, khoét lỗ đúng hình khu vực
const MASK_STYLE = { stroke: false, fillColor: "#0f172a", fillOpacity: 0.3, fillRule: "evenodd" };
const WORLD_RING = [
  [90, -180],
  [90, 180],
  [-90, 180],
  [-90, -180],
];

// Lấy vòng ngoài của từng mảnh khu vực, đổi [kinh độ, vĩ độ] (GeoJSON) sang [vĩ độ, kinh độ] (Leaflet)
function outerRings(geometry) {
  const polygons = [];
  if (geometry.type === "Polygon") {
    polygons.push(geometry.coordinates);
  } else if (geometry.type === "MultiPolygon") {
    for (const polygon of geometry.coordinates) {
      polygons.push(polygon);
    }
  }
  const rings = [];
  for (const polygon of polygons) {
    const ring = [];
    for (const point of polygon[0]) {
      ring.push([point[1], point[0]]);
    }
    rings.push(ring);
  }
  return rings;
}

// Vẽ các khu vực đang chọn (1 đường, 1 phường, hoặc nhiều quận cùng lúc)
function ShapeLayer({ shapes }) {
  if (shapes.length === 0) {
    return null;
  }

  // GeoJSON của react-leaflet không tự vẽ lại khi đổi dữ liệu, nên đổi key để tạo lớp mới.
  // interactive: false để bấm xuyên qua vẫn trúng ghim bên dưới.
  const layers = [];
  const maskPositions = [WORLD_RING];
  let maskKey = "mask";
  for (const shape of shapes) {
    const key = shape.kind + "|" + shape.bbox.join(",");
    if (shape.kind === "street") {
      layers.push(<GeoJSON key={key + "|halo"} data={shape.geometry} style={STREET_HALO_STYLE} interactive={false} />);
      layers.push(<GeoJSON key={key + "|line"} data={shape.geometry} style={STREET_STYLE} interactive={false} />);
      continue;
    }
    // Quận / phường: khoét lỗ trên lớp phủ tối + viền có quầng trắng
    for (const hole of outerRings(shape.geometry)) {
      maskPositions.push(hole);
    }
    maskKey = maskKey + "|" + key;
    layers.push(<GeoJSON key={key + "|halo"} data={shape.geometry} style={HALO_STYLE} interactive={false} />);
    layers.push(<GeoJSON key={key + "|border"} data={shape.geometry} style={AREA_BORDER_STYLE} interactive={false} />);
  }

  // 1 lớp phủ tối chung, khoét lỗ cho mọi khu vực (phải vẽ trước để nằm dưới các viền)
  let mask = null;
  if (maskPositions.length > 1) {
    mask = <Polygon key={maskKey} positions={maskPositions} pathOptions={MASK_STYLE} interactive={false} />;
  }

  return (
    <>
      {mask}
      {layers}
    </>
  );
}

export default function RoomMap({ pins, shapes, selectedStreet, selectedWard, highlightKey, onSelectPin }) {
  // Chỉ tính lại khi danh sách ghim từ server đổi (giữ cùng 1 mảng để FitView không canh lại mỗi lần vẽ)
  const spreadPins = useMemo(() => spreadDuplicates(pins), [pins]);

  return (
    <MapContainer
      center={HCMC_CENTER}
      zoom={DEFAULT_ZOOM}
      maxZoom={MAX_ZOOM}
      zoomControl={false}
      className="h-full w-full"
    >
      {/* Nền OpenStreetMap, bị chặn thì tự chuyển sang nguồn dự phòng */}
      <BaseTiles maxZoom={MAX_ZOOM} />
      <HideLeafletPrefix />
      <ResizeWatcher />
      {/* Góc dưới phải đã có nút nổi của trang, nên đặt nút zoom ở góc trên */}
      <ZoomControl position="topright" />
      <ShapeLayer shapes={shapes} />
      <FitView pins={spreadPins} shapes={shapes} />
      <PinLayer
        pins={spreadPins}
        selectedStreet={selectedStreet}
        selectedWard={selectedWard}
        highlightKey={highlightKey}
        onSelectPin={onSelectPin}
      />
    </MapContainer>
  );
}
