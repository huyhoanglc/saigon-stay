import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useRooms } from "../hooks/useRooms";
import { useRoomMap } from "../hooks/useRoomMap";
import Container from "../components/Container";
import RoomFilters from "../components/RoomFilters";
import RoomCard from "../components/RoomCard";
import RoomCardSkeleton from "../components/RoomCardSkeleton";
import Pagination from "../components/Pagination";
import RoomMap from "../components/map/RoomMap";
import { pinKey } from "../components/map/pinKey";
import { CloseIcon, MapPinIcon } from "../components/Icons";

const DEFAULT_FILTERS = {
  area: "",
  layout: "",
  minPrice: "",
  maxPrice: "",
  sort: "newest",
};

const PAGE_SIZE = 6;

// Bản đồ căn hộ: mỗi ghim là 1 tuyến đường (không phải vị trí thật của căn hộ).
// Bấm ghim thì danh sách bên cạnh chỉ còn phòng trên đường đó.
export default function MapPage() {
  const { t } = useTranslation();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1);

  const mapData = useRoomMap({
    area: filters.area,
    layout: filters.layout,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
  });

  let selectedStreet = "";
  let selectedWard = "";
  let selectedKey = "";
  if (selected) {
    selectedStreet = selected.street;
    selectedWard = selected.ward;
    selectedKey = pinKey(selected);
  }

  const { rooms, total, totalPages, loading, error } = useRooms({
    area: filters.area,
    layout: filters.layout,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    sort: filters.sort,
    street: selectedStreet,
    ward: selectedWard,
    page: page,
    limit: PAGE_SIZE,
  });

  function handleFiltersChange(newFilters) {
    setFilters(newFilters);
    // Đổi bộ lọc thì ghim cũ có thể không còn, bỏ chọn cho chắc
    setSelected(null);
    setPage(1);
  }

  function handleSelectPin(pin) {
    setSelected(pin);
    setPage(1);
  }

  function handleClearSelection() {
    setSelected(null);
    setPage(1);
  }

  // ===== Tiêu đề khung danh sách =====
  let panelTitle = t("map.allRooms");
  let panelSubtitle = t("map.selectHint");
  let clearButton = null;
  if (selected) {
    panelTitle = selected.street;
    const parts = [];
    if (selected.ward) {
      parts.push(selected.ward);
    }
    parts.push(selected.area);
    panelSubtitle = parts.join(", ");
    clearButton = (
      <button
        type="button"
        onClick={handleClearSelection}
        aria-label={t("map.clearSelection")}
        title={t("map.clearSelection")}
        className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <CloseIcon className="h-5 w-5" />
      </button>
    );
  }

  // ===== Danh sách phòng =====
  let listContent;
  if (loading) {
    const skeletons = [];
    for (let i = 0; i < 2; i++) {
      skeletons.push(<RoomCardSkeleton key={i} />);
    }
    listContent = <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">{skeletons}</div>;
  } else if (error) {
    listContent = <p className="text-red-600 dark:text-red-400">{t("errors." + error.code)}</p>;
  } else if (rooms.length === 0) {
    listContent = (
      <p className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-slate-500 dark:border-slate-700 dark:text-slate-400">
        {t("rooms.empty")}
      </p>
    );
  } else {
    listContent = (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
        {rooms.map((room) => (
          <RoomCard key={room._id} room={room} />
        ))}
      </div>
    );
  }

  let countText = null;
  if (!loading && !error) {
    countText = (
      <p className="text-sm text-slate-500 dark:text-slate-400">{t("rooms.count", { count: total })}</p>
    );
  }

  // Phòng thuộc đường chưa tra được tọa độ: báo để khách biết bản đồ chưa đủ
  let unmappedNote = null;
  if (!mapData.loading && mapData.unmapped > 0) {
    unmappedNote = (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t("map.unmapped", { count: mapData.unmapped })}
      </p>
    );
  }

  let mapOverlay = null;
  if (mapData.loading) {
    mapOverlay = (
      <div className="pointer-events-none absolute inset-x-0 top-3 z-1000 flex justify-center">
        <span className="rounded-full bg-white px-4 py-1.5 text-sm font-medium text-slate-700 shadow dark:bg-slate-800 dark:text-slate-200">
          {t("common.loading")}
        </span>
      </div>
    );
  } else if (mapData.error) {
    mapOverlay = (
      <div className="absolute inset-x-0 top-3 z-1000 flex justify-center">
        <span className="rounded-full bg-red-50 px-4 py-1.5 text-sm font-medium text-red-700 shadow dark:bg-red-950 dark:text-red-300">
          {t("errors." + mapData.error.code)}
        </span>
      </div>
    );
  }

  return (
    <Container className="space-y-5 py-8">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("map.title")}</h1>
        <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-500 dark:text-slate-400">
          <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" />
          {t("map.privacyNote")}
        </p>
      </div>

      <RoomFilters filters={filters} onChange={handleFiltersChange} defaults={DEFAULT_FILTERS} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_460px]">
        {/* isolate: gom các lớp z-index của Leaflet lại, để bản đồ không đè lên header */}
        <div className="space-y-2 lg:sticky lg:top-20 lg:self-start">
          <div className="relative isolate h-[60vh] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 lg:h-[calc(100vh-7rem)]">
            <RoomMap pins={mapData.pins} selectedKey={selectedKey} onSelectPin={handleSelectPin} />
            {mapOverlay}
          </div>
          {unmappedNote}
        </div>

        <aside className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold">{panelTitle}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{panelSubtitle}</p>
            </div>
            {clearButton}
          </div>
          {countText}
          {listContent}
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </aside>
      </div>
    </Container>
  );
}
