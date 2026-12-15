import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MapContainer, Marker, Circle, GeoJSON, ZoomControl } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getRoomMap, getGeoShape } from "../../api/client";
import { MapPinIcon } from "../Icons";
import HideLeafletPrefix from "../map/HideLeafletPrefix";
import BaseTiles from "../map/BaseTiles";

// Bản đồ nhỏ ở trang chi tiết phòng.
// KHÔNG dùng tọa độ thật của tòa nhà (API công khai không trả): chỉ hiện ghim của TUYẾN ĐƯỜNG
// (giống trang /map), tô đường đó và 1 vòng tròn mờ để khách hiểu đây là khu vực, không phải địa chỉ.
const STREET_HALO_STYLE = { color: "#ffffff", weight: 10, opacity: 0.95, lineCap: "round", lineJoin: "round" };
const STREET_STYLE = { color: "#059669", weight: 5, opacity: 1, lineCap: "round", lineJoin: "round" };
const AREA_CIRCLE_STYLE = { color: "#059669", weight: 1.5, opacity: 0.6, fillColor: "#10b981", fillOpacity: 0.12 };

// Bán kính vòng tròn khu vực (mét)
const AREA_RADIUS = 300;

const PIN_ICON = L.divIcon({
  className: "",
  html:
    '<div class="absolute -translate-x-1/2 -translate-y-full pb-1">' +
    '<div class="relative flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg ring-4 ring-white">' +
    '<svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>' +
    '<span class="absolute -bottom-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-emerald-600"></span>' +
    "</div></div>",
  iconSize: [0, 0],
});

// exactLocation: { lat, lng } thật của tòa, CHỈ nhân viên có (lấy từ API /api/staff). Khách truyền null.
export default function LocationMap({ street, ward, area, exactLocation }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState(null);
  const [shape, setShape] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);

      // Ghim của đường: lấy danh sách ghim trong quận rồi tìm đúng đường + phường
      let foundPin = null;
      try {
        const result = await getRoomMap({ area: area });
        for (const item of result.pins) {
          if (item.street === street && item.ward === ward) {
            foundPin = item;
            break;
          }
        }
      } catch {
        foundPin = null;
      }

      // Hình dạng đường (không có cũng được, chỉ thiếu phần tô đường)
      let foundShape = null;
      try {
        const params = { kind: "street", street: street, area: area };
        if (ward) {
          params.ward = ward;
        }
        foundShape = await getGeoShape(params);
      } catch {
        // Không có hình dạng đường thì giữ null
      }

      if (!ignore) {
        setPin(foundPin);
        setShape(foundShape);
        setLoading(false);
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, [street, ward, area]);

  // Link sang trang bản đồ, lọc sẵn đường này
  const mapLink = "/map?area=" + encodeURIComponent(area) + "&street=" + encodeURIComponent(street);

  // Nhân viên có tọa độ thật thì ghim đúng tòa nhà, bỏ vòng tròn khu vực
  let center = pin;
  let areaCircle = null;
  if (exactLocation) {
    center = exactLocation;
  } else if (pin !== null) {
    areaCircle = (
      <Circle center={[pin.lat, pin.lng]} radius={AREA_RADIUS} pathOptions={AREA_CIRCLE_STYLE} interactive={false} />
    );
  }

  let content;
  if (loading) {
    content = <div className="h-72 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 sm:h-80" />;
  } else if (center === null) {
    content = (
      <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        {t("detail.mapUnavailable")}
      </div>
    );
  } else {
    let streetLayers = null;
    if (shape && shape.geometry) {
      streetLayers = (
        <>
          <GeoJSON data={shape.geometry} style={STREET_HALO_STYLE} interactive={false} />
          <GeoJSON data={shape.geometry} style={STREET_STYLE} interactive={false} />
        </>
      );
    }
    // isolate: gom các lớp z-index của Leaflet lại để bản đồ không đè lên header
    content = (
      <div className="relative isolate h-72 overflow-hidden rounded-xl sm:h-80">
        {/* MapContainer chỉ đọc center lúc tạo: tọa độ thật (nhân viên) về sau thì đổi key để tạo lại */}
        <MapContainer
          key={center.lat + "," + center.lng}
          center={[center.lat, center.lng]}
          zoom={16}
          maxZoom={18}
          scrollWheelZoom={false}
          // Điện thoại: 1 ngón để cuộn trang (không bị kẹt trong bản đồ), 2 ngón vẫn phóng to được
          dragging={!L.Browser.mobile}
          zoomControl={false}
          className="h-full w-full"
        >
          <BaseTiles maxZoom={18} />
          <ZoomControl position="topright" />
          <HideLeafletPrefix />
          {areaCircle}
          {streetLayers}
          <Marker position={[center.lat, center.lng]} icon={PIN_ICON} title={street} interactive={false} />
        </MapContainer>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-lg font-bold">{t("detail.location")}</h2>
        <Link
          to={mapLink}
          className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
          {t("detail.viewOnMap")}
        </Link>
      </div>
      {content}
      <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <MapPinIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {t("detail.locationNote")}
      </p>
    </section>
  );
}
