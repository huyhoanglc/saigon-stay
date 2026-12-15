import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { useRooms } from "../hooks/useRooms";
import { useAuth } from "../hooks/useAuth";
import { useStaffRoomInfo } from "../hooks/useStaffRoomInfo";
import { isStaff } from "../utils/roles";
import { useRoomMap } from "../hooks/useRoomMap";
import { useGeoShapes } from "../hooks/useGeoShapes";
import { splitAreas } from "../utils/areas";
import RoomFilters from "../components/RoomFilters";
import SearchSelect from "../components/SearchSelect";
import Pagination from "../components/Pagination";
import RoomMap from "../components/map/RoomMap";
import MapRoomItem from "../components/map/MapRoomItem";
import PrivacyNote from "../components/map/PrivacyNote";
import { pinKey } from "../components/map/pinKey";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, MapPinIcon } from "../components/Icons";

const DEFAULT_FILTERS = {
  city: "hcm",
  area: "",
  ward: "",
  street: "",
  layout: "",
  minPrice: "",
  maxPrice: "",
  sort: "newest",
};

const PAGE_SIZE = 10;

// Key ghim của 1 phòng (đường + phường + khu vực của tòa), để làm sáng ghim khi rê chuột
function roomPinKey(room) {
  const address = room.building.address;
  let ward = "";
  if (address.ward) {
    ward = address.ward;
  }
  return pinKey({ street: address.street, ward: ward, area: address.area });
}

function sortVietnamese(list) {
  list.sort((a, b) => a.localeCompare(b, "vi"));
  return list;
}

// Bản đồ căn hộ: bộ lọc nằm ngang trên cùng, danh sách bên trái (cuộn riêng), bản đồ bên phải.
// Dưới 1024px thì xếp dọc: bộ lọc, bản đồ, danh sách.
// Mỗi ghim là 1 tuyến đường (không phải vị trí thật của căn hộ).
// Lọc quận / phường / đường thì bản đồ vẽ viền khu đó và phóng tới. Bấm ghim = chọn đường đó.
export default function MapPage() {
  const { t } = useTranslation();
  // Mở từ link (vd nút "Xem trên bản đồ" ở trang chi tiết: /map?area=Quận 5&street=Bùi Hữu Nghĩa)
  // thì lọc sẵn theo link. Chỉ đọc 1 lần lúc mở trang.
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => {
    const initial = { ...DEFAULT_FILTERS };
    for (const key of ["area", "ward", "street"]) {
      const value = searchParams.get(key);
      if (value) {
        initial[key] = value;
      }
    }
    return initial;
  });
  const [hoveredKey, setHoveredKey] = useState("");
  const [page, setPage] = useState(1);
  // Máy tính: thu gọn cột danh sách bên trái để xem bản đồ toàn màn hình
  const [listOpen, setListOpen] = useState(true);
  const listTitleRef = useRef(null);
  const listScrollRef = useRef(null);

  // Đổi bộ lọc / sang trang thì danh sách về lại đầu (máy tính: danh sách có thanh cuộn riêng)
  useEffect(() => {
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
  }, [filters, page]);

  // Nhân viên (sale / editor / admin): ghim theo từng tòa nhà ở vị trí thật + số nhà, hoa hồng trong danh sách.
  // Khách: ghim theo tuyến đường như cũ.
  const { user } = useAuth();
  let staff = false;
  if (user && isStaff(user.role)) {
    staff = true;
  }

  // Ghim lấy theo quận + loại phòng + giá. Phường / đường lọc ngay trên máy,
  // để danh sách phường / đường trong ô chọn vẫn đủ khi đã chọn 1 phường.
  const mapData = useRoomMap({
    area: filters.area,
    layout: filters.layout,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    staff: staff,
  });

  const { rooms, total, totalPages, loading, error } = useRooms({
    area: filters.area,
    ward: filters.ward,
    street: filters.street,
    layout: filters.layout,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    sort: filters.sort,
    page: page,
    limit: PAGE_SIZE,
    grouped: true,
  });
  const staffInfo = useStaffRoomInfo(rooms);

  // Ghim hiện trên bản đồ: chỉ những ghim thuộc phường / đường đang chọn.
  // useMemo để giữ cùng 1 mảng giữa các lần vẽ (bản đồ chỉ canh lại khi ghim thật sự đổi).
  const allPins = mapData.pins;
  const visiblePins = useMemo(() => {
    const result = [];
    for (const pin of allPins) {
      if (filters.ward !== "" && pin.ward !== filters.ward) {
        continue;
      }
      if (filters.street !== "" && pin.street !== filters.street) {
        continue;
      }
      result.push(pin);
    }
    return result;
  }, [allPins, filters.ward, filters.street]);

  // Hình dạng để vẽ viền.
  // Chọn đường thì lấy hình dạng đường trong TỪNG quận mà đường đó có phòng (các ghim đang hiện),
  // để không vẽ lan sang đoạn đường trùng tên ở nơi khác (vd Cách Mạng Tháng Tám ở Lái Thiêu).
  // Cả đường chỉ nằm trong 1 phường thì vẽ theo phường đó cho sát hơn.
  const selectedAreas = splitAreas(filters.area);
  let shapeWard = filters.ward;
  const streetAreaList = [];
  if (filters.street !== "") {
    const wards = [];
    for (const pin of visiblePins) {
      if (!wards.includes(pin.ward)) {
        wards.push(pin.ward);
      }
      if (!streetAreaList.includes(pin.area)) {
        streetAreaList.push(pin.area);
      }
    }
    if (shapeWard === "" && wards.length === 1 && wards[0] !== "") {
      shapeWard = wards[0];
    }
  }
  const shapes = useGeoShapes({
    area: filters.area,
    ward: shapeWard,
    street: filters.street,
    streetAreas: streetAreaList.join(","),
  });

  // Lựa chọn cho ô Phường / Đường lấy từ các ghim đang có (đã lọc theo quận)
  const wardOptions = [];
  const streetOptions = [];
  for (const pin of allPins) {
    if (pin.ward !== "" && !wardOptions.includes(pin.ward)) {
      wardOptions.push(pin.ward);
    }
    if (filters.ward !== "" && pin.ward !== filters.ward) {
      continue;
    }
    if (!streetOptions.includes(pin.street)) {
      streetOptions.push(pin.street);
    }
  }
  sortVietnamese(wardOptions);
  sortVietnamese(streetOptions);

  // Đổi quận thì GIỮ phường / đường đang chọn (vd đang xem Cách Mạng Tháng Tám, chọn thêm Quận 1
  // để chỉ xem đoạn ở Quận 1). Khi ghim của quận mới tải xong mà phường / đường đó không còn
  // phòng nào thì mới bỏ chọn.
  let validWard = filters.ward;
  let validStreet = filters.street;
  const pinsMatchArea = !mapData.loading && !mapData.error && mapData.loadedArea === filters.area;
  if (pinsMatchArea) {
    if (validWard !== "" && !wardOptions.includes(validWard)) {
      validWard = "";
      validStreet = "";
    }
    if (validStreet !== "") {
      let found = false;
      for (const pin of allPins) {
        if (pin.street !== validStreet) {
          continue;
        }
        if (validWard !== "" && pin.ward !== validWard) {
          continue;
        }
        found = true;
        break;
      }
      if (!found) {
        validStreet = "";
      }
    }
  }
  // Cập nhật state ngay khi render (cách React khuyên dùng thay cho useEffect,
  // https://react.dev/learn/you-might-not-need-an-effect). Có điều kiện nên không lặp vô hạn:
  // lần render sau phường / đường đã hợp lệ, locationOutdated = false.
  const locationOutdated = validWard !== filters.ward || validStreet !== filters.street;
  if (locationOutdated) {
    setFilters({ ...filters, ward: validWard, street: validStreet });
  }

  function handleFiltersChange(newFilters) {
    setFilters(newFilters);
    setPage(1);
  }

  function handleWardChange(ward) {
    setFilters({ ...filters, ward: ward, street: "" });
    setPage(1);
  }

  function handleStreetChange(street) {
    setFilters({ ...filters, street: street });
    setPage(1);
  }

  // Điện thoại / máy tính bảng: danh sách nằm dưới bản đồ nên phải cuộn tới thì khách mới thấy.
  // Màn máy tính thì danh sách nằm cạnh bản đồ, không cần cuộn trang.
  function scrollToListOnSmallScreen() {
    if (window.matchMedia("(min-width: 1024px)").matches || !listTitleRef.current) {
      return;
    }
    listTitleRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Bấm ghim = chọn đúng đường + phường của ghim đó.
  // Danh sách đang thu gọn thì mở ra để thấy các căn hộ trên đường vừa chọn.
  function handleSelectPin(pin) {
    setFilters({ ...filters, street: pin.street, ward: pin.ward });
    setPage(1);
    setListOpen(true);
    scrollToListOnSmallScreen();
  }

  // Nút X trên bản đồ: bỏ đường trước, chưa chọn đường thì bỏ phường
  function handleClearLocation() {
    if (filters.street !== "") {
      setFilters({ ...filters, street: "" });
    } else {
      setFilters({ ...filters, ward: "" });
    }
    setPage(1);
  }

  function handleHoverRoom(room) {
    if (room) {
      setHoveredKey(roomPinKey(room));
    } else {
      setHoveredKey("");
    }
  }

  function handlePageChange(newPage) {
    setPage(newPage);
    scrollToListOnSmallScreen();
  }

  // ===== Danh sách phòng =====
  let listContent;
  if (loading) {
    const skeletons = [];
    for (let i = 0; i < 5; i++) {
      skeletons.push(
        <div
          key={i}
          className="flex animate-pulse gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="h-24 w-32 shrink-0 rounded-xl bg-slate-200 dark:bg-slate-800 sm:h-28 sm:w-36" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-5 w-2/5 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>,
      );
    }
    listContent = <div className="space-y-3">{skeletons}</div>;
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
      <div className="space-y-3">
        {rooms.map((room) => (
          <MapRoomItem
            key={room._id}
            room={room}
            highlighted={filters.street === "" && roomPinKey(room) === hoveredKey}
            onHover={handleHoverRoom}
            staffInfo={staffInfo[room._id]}
          />
        ))}
      </div>
    );
  }

  // ===== Tiêu đề danh sách: tên đường / phường / quận đang chọn =====
  let listTitle = t("map.allRooms");
  let listSubtitle = t("map.selectHint");
  let chipText = "";
  if (filters.street !== "") {
    listTitle = filters.street;
    chipText = filters.street;
  } else if (filters.ward !== "") {
    listTitle = filters.ward;
    chipText = filters.ward;
  } else if (selectedAreas.length > 0) {
    listTitle = selectedAreas.join(", ");
  }
  if (filters.street !== "" || filters.ward !== "" || filters.area !== "") {
    const parts = [];
    if (filters.street !== "" && filters.ward !== "") {
      parts.push(filters.ward);
    }
    if (selectedAreas.length > 0 && (filters.street !== "" || filters.ward !== "")) {
      parts.push(selectedAreas.join(", "));
    }
    listSubtitle = parts.join(", ");
  }

  let countText = null;
  if (!loading && !error) {
    countText = (
      <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
        {t("rooms.count", { count: total })}
      </span>
    );
  }

  // Phòng thuộc đường chưa tra được tọa độ: báo để khách biết bản đồ chưa đủ
  let unmappedNote = null;
  if (!mapData.loading && mapData.unmapped > 0) {
    unmappedNote = (
      <p className="text-xs text-slate-500 dark:text-slate-400">{t("map.unmapped", { count: mapData.unmapped })}</p>
    );
  }

  // ===== Các lớp nổi trên bản đồ =====
  let locationChip = null;
  if (chipText !== "") {
    locationChip = (
      <div className="absolute inset-x-0 top-4 z-1000 flex justify-center px-4">
        <div className="flex max-w-full items-center gap-2 rounded-full bg-white py-1.5 pl-4 pr-1.5 shadow-lg dark:bg-slate-800">
          <MapPinIcon className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{chipText}</span>
          <button
            type="button"
            onClick={handleClearLocation}
            aria-label={t("map.clearSelection")}
            title={t("map.clearSelection")}
            className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  let statusChip = null;
  if (mapData.loading) {
    statusChip = (
      <div className="pointer-events-none absolute inset-x-0 top-4 z-1000 flex justify-center">
        <span className="rounded-full bg-white px-4 py-1.5 text-sm font-medium text-slate-700 shadow-lg dark:bg-slate-800 dark:text-slate-200">
          {t("common.loading")}
        </span>
      </div>
    );
  } else if (mapData.error) {
    statusChip = (
      <div className="absolute inset-x-0 top-4 z-1000 flex justify-center">
        <span className="rounded-full bg-red-50 px-4 py-1.5 text-sm font-medium text-red-700 shadow-lg dark:bg-red-950 dark:text-red-300">
          {t("errors." + mapData.error.code)}
        </span>
      </div>
    );
  }

  // Nút thu gọn / mở danh sách: mép trái bản đồ, chỉ có trên máy tính
  // (điện thoại thì bản đồ nằm trên, danh sách nằm dưới, không cần)
  let listToggle;
  if (listOpen) {
    listToggle = (
      <button
        type="button"
        onClick={() => setListOpen(false)}
        aria-label={t("map.hideList")}
        title={t("map.hideList")}
        className="absolute left-0 top-1/2 z-1000 hidden -translate-y-1/2 items-center rounded-r-xl border border-l-0 border-slate-200 bg-white py-4 pl-1 pr-1.5 text-slate-600 shadow-lg hover:bg-slate-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 lg:flex"
      >
        <ChevronLeftIcon className="h-5 w-5" />
      </button>
    );
  } else {
    listToggle = (
      <button
        type="button"
        onClick={() => setListOpen(true)}
        className="absolute left-4 top-4 z-1000 hidden items-center gap-1.5 rounded-full bg-white py-2 pl-3 pr-4 text-sm font-semibold text-slate-700 shadow-lg hover:text-emerald-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-emerald-300 lg:flex"
      >
        <ChevronRightIcon className="h-4 w-4" />
        {t("map.showList")}
        {!loading && !error ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            {total}
          </span>
        ) : null}
      </button>
    );
  }

  // Hiệu ứng thu gọn (chỉ máy tính): khung ngoài co chiều rộng về 0 trong 300ms,
  // còn danh sách bên trong giữ nguyên chiều rộng nên chữ không bị dồn lại lúc đang co.
  // invisible: chờ co xong mới ẩn hẳn, để phím Tab không nhảy vào danh sách đã thu gọn.
  // Bản đồ tự giãn theo (RoomMap có ResizeObserver gọi invalidateSize).
  let listPanelClass =
    "lg:shrink-0 lg:overflow-hidden lg:border-slate-200 lg:transition-[width,opacity,visibility] lg:duration-300 lg:ease-in-out lg:dark:border-slate-800";
  if (listOpen) {
    listPanelClass = listPanelClass + " lg:w-110 lg:border-r lg:opacity-100 2xl:w-130";
  } else {
    listPanelClass = listPanelClass + " lg:invisible lg:w-0 lg:opacity-0";
  }

  return (
    // Máy tính: cả trang vừa đúng 1 màn hình (trừ header 4rem), phần dưới thanh lọc tự lấp chỗ còn lại
    <div className="flex flex-col lg:h-[calc(100dvh-4rem)] lg:min-h-128">
      <h1 className="sr-only">{t("map.title")}</h1>

      {/* z-20: danh sách xổ xuống của các ô lọc phải nằm trên bản đồ */}
      <div className="relative z-20 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <RoomFilters filters={filters} onChange={handleFiltersChange} defaults={DEFAULT_FILTERS} bar>
          {/* Lọc sâu hơn quận: phường mới và tuyến đường.
              Dữ liệu chưa có phường (nhập từ Excel thiếu phường) thì khoá ô phường lại */}
          <div className="min-w-0 lg:w-44">
            <SearchSelect
              label={t("map.ward")}
              value={filters.ward}
              options={wardOptions}
              onChange={handleWardChange}
              allLabel={wardOptions.length === 0 ? t("map.noWards") : t("map.allWards")}
              searchPlaceholder={t("map.searchWard")}
              emptyText={t("map.noMatch")}
              disabled={wardOptions.length === 0}
            />
          </div>
          <div className="min-w-0 lg:w-48">
            <SearchSelect
              label={t("map.street")}
              value={filters.street}
              options={streetOptions}
              onChange={handleStreetChange}
              allLabel={t("map.allStreets")}
              searchPlaceholder={t("map.searchStreet")}
              emptyText={t("map.noMatch")}
            />
          </div>
        </RoomFilters>
      </div>

      <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
        {/* Bản đồ: điện thoại nằm trên danh sách, máy tính nằm bên phải.
            isolate: gom các lớp z-index của Leaflet lại để bản đồ không đè lên header */}
        <div className="relative isolate order-first h-[55vh] lg:order-last lg:h-auto lg:min-w-0 lg:flex-1">
          <RoomMap
            pins={visiblePins}
            shapes={shapes}
            selectedStreet={filters.street}
            selectedWard={filters.ward}
            highlightKey={hoveredKey}
            onSelectPin={handleSelectPin}
          />
          {statusChip}
          {locationChip}
          {listToggle}
          {/* Chú thích: ghim là tuyến đường, không phải vị trí căn hộ */}
          <PrivacyNote staff={staff} />
        </div>

        <div className={listPanelClass}>
          <section
            ref={listScrollRef}
            className="space-y-4 px-4 py-5 lg:h-full lg:w-110 lg:overflow-y-auto 2xl:w-130"
          >
            <div ref={listTitleRef} className="scroll-mt-20 space-y-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{listTitle}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{listSubtitle}</p>
                </div>
                {countText}
              </div>
              {unmappedNote}
            </div>

            {listContent}
            <Pagination page={page} totalPages={totalPages} onChange={handlePageChange} />
          </section>
        </div>
      </div>
    </div>
  );
}
