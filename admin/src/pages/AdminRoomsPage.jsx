import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAdminRooms } from "../hooks/useAdminRooms";
import { useAdminBuildings } from "../hooks/useAdminBuildings";
import { patchRoom, deleteRoom, setRoomGroupImages, cleanupUploads } from "../api/client";
import {
  PageHeader,
  StateMessage,
  TableWrapper,
} from "../components/AdminUI";
import { ErrorMessage } from "../components/FormFields";
import {
  thClass,
  tdClass,
  smallSelectClass,
  iconButtonClass,
  rowClass,
  dangerIconButtonClass,
} from "../components/adminStyles";
import Pagination from "../components/Pagination";
import ConfirmDialog from "../components/ConfirmDialog";
import { useConfirm } from "../hooks/useConfirm";
import { useLiveSearch } from "../hooks/useLiveSearch";
import {
  PencilIcon,
  TrashIcon,
  SearchIcon,
  FilterIcon,
  ChevronDownIcon,
  AlertIcon,
  ImagesIcon,
} from "../components/Icons";
import DriveImagePicker from "../components/DriveImagePicker";
import BulkDriveImageDialog from "../components/BulkDriveImageDialog";
import {
  FilterSelect,
  FilterToggle,
  FilterChips,
  fieldLabelClass,
} from "../components/FilterControls";
import { ROOM_STATUSES, LAYOUTS } from "../utils/constants";
import { formatPrice, formatBuildingLabel, layoutLabel } from "../utils/format";

// Số phòng mỗi trang, khớp với mặc định ở server (readPaging(query, 10, 100))
const PAGE_SIZE = 10;

const SORTS = ["newest", "oldest", "price_asc", "price_desc"];

// Khoảng giá (VNĐ/tháng). Mốc trên trừ 1 đồng để 2 khoảng liền nhau không trùng nhau.
const PRICE_RANGES = [
  { value: "under5", min: 0, max: 4999999 },
  { value: "5to7", min: 5000000, max: 6999999 },
  { value: "7to10", min: 7000000, max: 9999999 },
  { value: "10to15", min: 10000000, max: 14999999 },
  { value: "over15", min: 15000000, max: 0 },
];

// Các bộ lọc nằm trong phần "Bộ lọc" mở/đóng được (không tính ô tìm kiếm và sắp xếp)
const SELECT_FILTERS = ["area", "street", "building", "layout", "status", "price"];
const CHECKBOX_FILTERS = ["hot", "needsInfo", "noImages"];

// Nhãn vàng cảnh báo, vd "Chưa có ảnh"
function WarningBadge({ children }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
      <AlertIcon className="h-3 w-3" />
      {children}
    </span>
  );
}

// Công tắc bật/tắt Hot
function HotSwitch({ checked, onToggle, label }) {
  let trackClass =
    "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition";
  let thumbClass =
    "inline-block h-5 w-5 transform rounded-full bg-white shadow transition";
  if (checked) {
    trackClass = trackClass + " bg-orange-500";
    thumbClass = thumbClass + " translate-x-5";
  } else {
    trackClass = trackClass + " bg-slate-300 dark:bg-slate-600";
    thumbClass = thumbClass + " translate-x-0.5";
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={trackClass}
    >
      <span className={thumbClass} />
    </button>
  );
}

// Danh sách không trùng, xếp theo tiếng Việt
function uniqueSorted(values) {
  const result = [];
  for (const value of values) {
    if (value && !result.includes(value)) {
      result.push(value);
    }
  }
  result.sort((a, b) => a.localeCompare(b, "vi"));
  return result;
}

export default function AdminRoomsPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [reloadKey, setReloadKey] = useState(0);
  const { askConfirm, dialogProps } = useConfirm();
  const [actionError, setActionError] = useState("");
  // Các nhóm phòng đang mở ra xem từng phòng: { "khoá nhóm": true }
  const [expandedGroups, setExpandedGroups] = useState({});
  // Popup "Lấy ảnh tự động" (nhiều nhóm) và popup lấy ảnh Drive cho 1 nhóm
  const [showBulkImages, setShowBulkImages] = useState(false);
  const [pickerGroup, setPickerGroup] = useState(null);

  // Bộ lọc lưu trên URL: F5 không mất, gửi link cho người khác vẫn đúng bộ lọc
  const q = searchParams.get("q") || "";
  const area = searchParams.get("area") || "";
  const street = searchParams.get("street") || "";
  const building = searchParams.get("building") || "";
  const layout = searchParams.get("layout") || "";
  const status = searchParams.get("status") || "";
  const price = searchParams.get("price") || "";
  const hot = searchParams.get("hot") === "true";
  const needsInfo = searchParams.get("needsInfo") === "true";
  const noImages = searchParams.get("noImages") === "true";
  let sort = searchParams.get("sort") || "newest";
  if (!SORTS.includes(sort)) {
    sort = "newest";
  }
  let page = Number(searchParams.get("page"));
  if (!Number.isInteger(page) || page < 1) {
    page = 1;
  }

  // Khoảng giá đang chọn → minPrice / maxPrice gửi lên server
  let minPrice = 0;
  let maxPrice = 0;
  for (const range of PRICE_RANGES) {
    if (range.value === price) {
      minPrice = range.min;
      maxPrice = range.max;
    }
  }

  // Đếm số bộ lọc đang bật trong phần "Bộ lọc" để hiện trên nút
  let activeFilterCount = 0;
  for (const name of SELECT_FILTERS) {
    if (searchParams.get(name)) {
      activeFilterCount = activeFilterCount + 1;
    }
  }
  for (const name of CHECKBOX_FILTERS) {
    if (searchParams.get(name) === "true") {
      activeFilterCount = activeFilterCount + 1;
    }
  }

  // Phần bộ lọc: màn hình rộng thì mở sẵn, điện thoại thì đóng cho gọn (trừ khi đang có bộ lọc)
  const [filtersOpen, setFiltersOpen] = useState(() => {
    if (activeFilterCount > 0) {
      return true;
    }
    return window.matchMedia("(min-width: 1024px)").matches;
  });

  // Chữ đang gõ trong ô tìm kiếm. Khác với q (đang dùng để lọc) cho tới khi ngừng gõ.
  const [keyword, setKeyword] = useLiveSearch(q, setSearchParams);

  const { rooms: groups, total, totalPages, totalGroups, loading, error } = useAdminRooms({
    building: building,
    status: status,
    q: q,
    hot: hot,
    area: area,
    street: street,
    layout: layout,
    minPrice: minPrice,
    maxPrice: maxPrice,
    needsInfo: needsInfo,
    noImages: noImages,
    sort: sort,
    grouped: true,
    page: page,
    reloadKey: reloadKey,
  });
  const buildingsResult = useAdminBuildings(0);


  // Cập nhật 1 tham số trên URL, đổi bộ lọc thì quay về trang 1
  function updateParam(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(name, value);
    } else {
      next.delete(name);
    }
    if (name !== "page") {
      next.delete("page");
    }
    setSearchParams(next);
  }

  function handleFilterChange(event) {
    updateParam(event.target.name, event.target.value);
  }

  // Đổi khu vực thì bỏ chọn tên đường và tòa nhà, vì có thể không thuộc khu vực mới
  function handleAreaChange(event) {
    const next = new URLSearchParams(searchParams);
    if (event.target.value) {
      next.set("area", event.target.value);
    } else {
      next.delete("area");
    }
    next.delete("street");
    next.delete("building");
    next.delete("page");
    setSearchParams(next);
  }

  // Đổi tên đường thì bỏ chọn tòa nhà
  function handleStreetChange(event) {
    const next = new URLSearchParams(searchParams);
    if (event.target.value) {
      next.set("street", event.target.value);
    } else {
      next.delete("street");
    }
    next.delete("building");
    next.delete("page");
    setSearchParams(next);
  }

  function handleCheckboxChange(event) {
    let value = "";
    if (event.target.checked) {
      value = "true";
    }
    updateParam(event.target.name, value);
  }

  // "Mới thêm gần đây" là mặc định nên không cần ghi lên URL
  function handleSortChange(event) {
    let value = event.target.value;
    if (value === "newest") {
      value = "";
    }
    updateParam("sort", value);
  }

  function handleToggleGroup(key) {
    const next = { ...expandedGroups };
    if (next[key]) {
      delete next[key];
    } else {
      next[key] = true;
    }
    setExpandedGroups(next);
  }

  function handleOpenBulkImages() {
    setShowBulkImages(true);
  }

  // changed = true: đã gắn ảnh cho ít nhất 1 nhóm → tải lại danh sách
  function handleCloseBulkImages(changed) {
    setShowBulkImages(false);
    if (changed) {
      setReloadKey((key) => key + 1);
    }
  }

  function handleOpenGroupPicker(group) {
    setPickerGroup(group);
  }

  function handleCloseGroupPicker() {
    setPickerGroup(null);
  }

  // Ảnh vừa lấy từ Drive cho 1 nhóm: thêm vào sau các ảnh đang có rồi gắn cho cả nhóm
  async function handleGroupImagesAdded(urls) {
    const first = pickerGroup.rooms[0];
    const images = [];
    for (const url of first.images) {
      images.push(url);
    }
    for (const url of urls) {
      if (!images.includes(url)) {
        images.push(url);
      }
    }

    setActionError("");
    try {
      await setRoomGroupImages(first._id, images);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionError(t("errors." + err.code));
      // Không gắn được thì xoá ảnh vừa upload, tránh rác trên Cloudinary
      try {
        await cleanupUploads(urls);
      } catch {
        // Bỏ qua: dọn không được thì thôi
      }
    }
  }

  function handleToggleFilters() {
    setFiltersOpen(!filtersOpen);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    updateParam("q", keyword.trim());
  }

  // Bấm dấu × trên 1 thẻ bộ lọc
  function handleRemoveFilter(name) {
    if (name === "q") {
      setKeyword("");
    }
    updateParam(name, "");
  }

  function handleResetFilters() {
    setKeyword("");
    setSearchParams(new URLSearchParams());
  }

  function handlePageChange(newPage) {
    updateParam("page", String(newPage));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleQuickChange(room, changes) {
    setActionError("");
    try {
      await patchRoom(room._id, changes);
      setReloadKey(reloadKey + 1);
    } catch (err) {
      setActionError(t("errors." + err.code));
    }
  }

  function handleDelete(room) {
    askConfirm({
      title: t("admin.rooms.deleteTitle"),
      message: t("admin.rooms.confirmDelete", { code: room.code }),
      confirmLabel: t("admin.common.delete"),
      action: async () => {
        setActionError("");
        try {
          await deleteRoom(room._id);
          setReloadKey((key) => key + 1);
        } catch (err) {
          setActionError(t("errors." + err.code));
        }
      },
    });
  }

  // ----- Các lựa chọn cho ô lọc -----

  const statusOptions = [];
  for (const item of ROOM_STATUSES) {
    statusOptions.push({ value: item, label: t("roomStatus." + item) });
  }

  // Khu vực, tên đường lấy từ danh sách tòa nhà (đã tải sẵn cho ô chọn tòa)
  const allBuildings = buildingsResult.buildings;
  const areaValues = [];
  const streetValues = [];
  for (const item of allBuildings) {
    areaValues.push(item.address.area);
    // Đã chọn khu vực thì chỉ hiện đường trong khu vực đó
    if (area === "" || item.address.area === area) {
      streetValues.push(item.address.street);
    }
  }

  const areaOptions = [{ value: "", label: t("admin.buildings.allAreas") }];
  for (const item of uniqueSorted(areaValues)) {
    areaOptions.push({ value: item, label: item });
  }

  const streetOptions = [{ value: "", label: t("admin.buildings.allStreets") }];
  for (const item of uniqueSorted(streetValues)) {
    streetOptions.push({ value: item, label: item });
  }

  // Ô tòa nhà chỉ hiện các tòa thuộc khu vực / đường đang chọn
  const buildingOptions = [{ value: "", label: t("admin.rooms.allBuildings") }];
  for (const item of allBuildings) {
    if (area !== "" && item.address.area !== area) {
      continue;
    }
    if (street !== "" && item.address.street !== street) {
      continue;
    }
    buildingOptions.push({ value: item._id, label: formatBuildingLabel(item) });
  }

  const layoutOptions = [{ value: "", label: t("admin.rooms.filters.all") }];
  for (const item of LAYOUTS) {
    layoutOptions.push({ value: item, label: t("layout." + item) });
  }

  const statusFilterOptions = [{ value: "", label: t("admin.rooms.allStatuses") }];
  for (const option of statusOptions) {
    statusFilterOptions.push(option);
  }

  const priceOptions = [{ value: "", label: t("admin.rooms.filters.all") }];
  for (const range of PRICE_RANGES) {
    priceOptions.push({ value: range.value, label: t("admin.rooms.priceRanges." + range.value) });
  }

  const sortOptions = [];
  for (const item of SORTS) {
    sortOptions.push({ value: item, label: t("admin.rooms.sort." + item) });
  }

  // Tìm chữ hiển thị của giá trị đang chọn trong 1 danh sách lựa chọn
  function findOptionLabel(options, value) {
    for (const option of options) {
      if (option.value === value) {
        return option.label;
      }
    }
    return value;
  }

  // Các thẻ bộ lọc đang bật, bấm × để bỏ từng cái
  const chips = [];
  if (q) {
    chips.push({ name: "q", label: t("admin.rooms.filters.keyword") + ": \"" + q + "\"" });
  }
  if (area) {
    chips.push({ name: "area", label: t("admin.buildings.area") + ": " + area });
  }
  if (street) {
    chips.push({ name: "street", label: t("admin.buildings.street") + ": " + street });
  }
  if (building) {
    chips.push({ name: "building", label: t("admin.rooms.building") + ": " + findOptionLabel(buildingOptions, building) });
  }
  if (layout) {
    chips.push({ name: "layout", label: findOptionLabel(layoutOptions, layout) });
  }
  if (status) {
    chips.push({ name: "status", label: findOptionLabel(statusFilterOptions, status) });
  }
  if (price) {
    chips.push({ name: "price", label: t("admin.rooms.filters.price") + ": " + findOptionLabel(priceOptions, price) });
  }
  if (hot) {
    chips.push({ name: "hot", label: t("admin.rooms.hotOnly") });
  }
  if (needsInfo) {
    chips.push({ name: "needsInfo", label: t("admin.rooms.filters.needsInfo") });
  }
  if (noImages) {
    chips.push({ name: "noImages", label: t("admin.rooms.noImages") });
  }

  // ----- Bảng phòng (đã gộp nhóm) -----

  // 1 dòng cho 1 phòng. isSubRow = dòng con khi mở 1 nhóm ra (thụt vào, không lặp lại tòa nhà).
  function renderRoomRow(room, isSubRow) {
    let titleLine = null;
    if (room.title) {
      titleLine = (
        <p className="max-w-[220px] truncate text-xs text-slate-500 dark:text-slate-400">
          {room.title}
        </p>
      );
    }

    let sizeText = "— m²";
    if (room.size) {
      sizeText = room.size + " m²";
    }

    // Phòng chưa có ảnh: nhắc admin bổ sung (trang khách sẽ không có ảnh để hiện)
    let noImagesBadge = null;
    if (room.images.length === 0) {
      noImagesBadge = (
        <span className="ml-2 align-middle">
          <WarningBadge>{t("admin.rooms.noImages")}</WarningBadge>
        </span>
      );
    }

    let trClass = rowClass;
    let codeCellClass = tdClass;
    let buildingCell = formatBuildingLabel(room.building);
    if (isSubRow) {
      trClass = "bg-emerald-50/40 dark:bg-emerald-950/10";
      codeCellClass = tdClass + " pl-12";
      buildingCell = null;
    }

    return (
      <tr key={room._id} className={trClass}>
        <td className={codeCellClass}>
          <Link
            to={"/rooms/" + room._id}
            className="font-semibold text-slate-800 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
          >
            {room.code}
          </Link>
          {noImagesBadge}
          {titleLine}
        </td>
        <td className={tdClass + " text-slate-700 dark:text-slate-200"}>{buildingCell}</td>
        <td className={tdClass + " whitespace-nowrap text-slate-600 dark:text-slate-300"}>
          {layoutLabel(t, room.layout)} · {sizeText}
        </td>
        <td className={tdClass + " whitespace-nowrap font-medium text-slate-800 dark:text-slate-100"}>
          {formatPrice(room.price, i18n.language)}
        </td>
        <td className={tdClass}>
          <select
            value={room.status}
            onChange={(e) => handleQuickChange(room, { status: e.target.value })}
            aria-label={t("admin.rooms.status") + " " + room.code}
            className={smallSelectClass}
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </td>
        <td className={tdClass}>
          <HotSwitch
            checked={room.isHot}
            onToggle={() => handleQuickChange(room, { isHot: !room.isHot })}
            label={t("admin.rooms.isHot") + " " + room.code}
          />
        </td>
        <td className={tdClass + " text-right"}>
          <div className="inline-flex gap-1">
            <Link
              to={"/rooms/" + room._id}
              className={iconButtonClass}
              aria-label={t("admin.common.edit") + " " + room.code}
              title={t("admin.common.edit")}
            >
              <PencilIcon className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => handleDelete(room)}
              className={dangerIconButtonClass}
              aria-label={t("admin.common.delete") + " " + room.code}
              title={t("admin.common.delete")}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        </td>
      </tr>
    );
  }

  // 1 dòng tóm tắt cho nhóm nhiều phòng: các mã phòng, giá, đếm theo trạng thái. Bấm để mở từng phòng.
  function renderGroupRow(group, isOpen) {
    const first = group.rooms[0];

    const codes = [];
    let minPrice = first.price;
    let maxPrice = first.price;
    let hotCount = 0;
    let noImagesCount = 0;
    const statusCounts = {};
    for (const room of group.rooms) {
      codes.push(room.code);
      if (room.price < minPrice) {
        minPrice = room.price;
      }
      if (room.price > maxPrice) {
        maxPrice = room.price;
      }
      if (room.images.length === 0) {
        noImagesCount = noImagesCount + 1;
      }
      if (room.isHot) {
        hotCount = hotCount + 1;
      }
      if (!statusCounts[room.status]) {
        statusCounts[room.status] = 0;
      }
      statusCounts[room.status] = statusCounts[room.status] + 1;
    }

    let priceText = formatPrice(minPrice, i18n.language);
    if (maxPrice !== minPrice) {
      priceText = priceText + " – " + formatPrice(maxPrice, i18n.language);
    }

    let sizeText = "— m²";
    if (first.size) {
      sizeText = first.size + " m²";
    }

    // "3 Còn trống", "1 Đã cho thuê"... theo đúng thứ tự trạng thái
    const statusLines = [];
    for (const item of ROOM_STATUSES) {
      if (statusCounts[item]) {
        statusLines.push({ status: item, count: statusCounts[item] });
      }
    }

    let hotText = null;
    if (hotCount > 0) {
      hotText = (
        <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
          {hotCount}/{group.rooms.length}
        </span>
      );
    }

    // Cả nhóm chưa có ảnh → "Chưa có ảnh". Chỉ vài phòng thiếu → "2/4 phòng chưa có ảnh".
    let groupWarning = null;
    if (noImagesCount === group.rooms.length) {
      groupWarning = (
        <span className="mt-1 block">
          <WarningBadge>{t("admin.rooms.noImages")}</WarningBadge>
        </span>
      );
    } else if (noImagesCount > 0) {
      groupWarning = (
        <span className="mt-1 block">
          <WarningBadge>
            {t("admin.rooms.someNoImages", { count: noImagesCount, total: group.rooms.length })}
          </WarningBadge>
        </span>
      );
    }

    let chevronClass = "h-4 w-4 transition-transform";
    if (isOpen) {
      chevronClass = chevronClass + " rotate-180";
    }
    let toggleLabel = t("admin.rooms.group.expand");
    if (isOpen) {
      toggleLabel = t("admin.rooms.group.collapse");
    }

    return (
      <tr key={group.key} className={rowClass}>
        <td className={tdClass}>
          <button
            type="button"
            onClick={() => handleToggleGroup(group.key)}
            aria-expanded={isOpen}
            aria-label={toggleLabel + " " + codes.join(", ")}
            className="flex items-start gap-2 text-left"
          >
            <ChevronDownIcon className={chevronClass + " mt-0.5 shrink-0 text-slate-400"} />
            <span>
              <span className="flex flex-wrap gap-1">
                {codes.map((code) => (
                  <span
                    key={code}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {code}
                  </span>
                ))}
              </span>
              <span className="mt-1 block text-xs text-emerald-700 dark:text-emerald-400">
                {t("admin.rooms.group.sameRooms", { count: group.rooms.length })}
              </span>
              {groupWarning}
            </span>
          </button>
        </td>
        <td className={tdClass + " text-slate-700 dark:text-slate-200"}>
          {formatBuildingLabel(first.building)}
        </td>
        <td className={tdClass + " whitespace-nowrap text-slate-600 dark:text-slate-300"}>
          {layoutLabel(t, first.layout)} · {sizeText}
        </td>
        <td className={tdClass + " whitespace-nowrap font-medium text-slate-800 dark:text-slate-100"}>
          {priceText}
        </td>
        <td className={tdClass}>
          <div className="flex flex-col gap-0.5 text-xs">
            {statusLines.map((line) => (
              <span key={line.status} className="whitespace-nowrap text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-800 dark:text-slate-100">{line.count}</span>{" "}
                {t("roomStatus." + line.status)}
              </span>
            ))}
          </div>
        </td>
        <td className={tdClass}>{hotText}</td>
        <td className={tdClass + " text-right"}>
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleOpenGroupPicker(group)}
              className={iconButtonClass}
              aria-label={t("admin.rooms.group.addImages", { codes: codes.join(", ") })}
              title={t("admin.rooms.group.addImages", { codes: codes.join(", ") })}
            >
              <ImagesIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleToggleGroup(group.key)}
              className="whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {toggleLabel}
            </button>
          </div>
        </td>
      </tr>
    );
  }

  // Chỉ hiện "Đang tải" ở lần đầu. Những lần sau vẫn giữ bảng cũ và làm mờ đi, đỡ bị nháy.
  let isFirstLoad = false;
  if (loading && groups.length === 0) {
    isFirstLoad = true;
  }

  // Dựng các dòng của bảng: nhóm 1 phòng thì như cũ, nhóm nhiều phòng thì 1 dòng tóm tắt
  // (+ các dòng con nếu đang mở)
  const tableRows = [];
  for (const group of groups) {
    if (group.rooms.length === 1) {
      tableRows.push(renderRoomRow(group.rooms[0], false));
      continue;
    }
    const isOpen = expandedGroups[group.key] === true;
    tableRows.push(renderGroupRow(group, isOpen));
    if (isOpen) {
      for (const room of group.rooms) {
        tableRows.push(renderRoomRow(room, true));
      }
    }
  }

  let content;
  if (isFirstLoad) {
    content = <StateMessage>{t("common.loading")}</StateMessage>;
  } else if (error) {
    content = <StateMessage isError>{t("errors." + error.code)}</StateMessage>;
  } else if (groups.length === 0) {
    content = <StateMessage>{t("rooms.empty")}</StateMessage>;
  } else {
    content = (
      <TableWrapper>
        <thead>
          <tr>
            <th className={thClass}>{t("admin.rooms.code")}</th>
            <th className={thClass}>{t("admin.rooms.building")}</th>
            <th className={thClass}>{t("admin.rooms.layout")}</th>
            <th className={thClass}>{t("admin.rooms.price")}</th>
            <th className={thClass}>{t("admin.rooms.status")}</th>
            <th className={thClass}>{t("room.hot")}</th>
            <th className={thClass + " text-right"}>{t("admin.common.actions")}</th>
          </tr>
        </thead>
        <tbody>{tableRows}</tbody>
      </TableWrapper>
    );
  }

  // Đang tải kết quả mới (không phải lần đầu) → làm mờ bảng cũ
  let contentClass = "transition-opacity";
  if (loading && !isFirstLoad) {
    contentClass = contentClass + " pointer-events-none opacity-60";
  }

  let pagination = null;
  if (!isFirstLoad && !error && groups.length > 0) {
    pagination = (
      <Pagination page={page} totalPages={totalPages} onChange={handlePageChange} />
    );
  }

  // ----- Khung lọc -----

  // Nút mở/đóng bộ lọc: có số bộ lọc đang bật thì hiện thêm số tròn
  let filterCountBadge = null;
  if (activeFilterCount > 0) {
    filterCountBadge = (
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-xs font-semibold text-white">
        {activeFilterCount}
      </span>
    );
  }
  let filterButtonClass =
    "inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition";
  if (filtersOpen) {
    filterButtonClass =
      filterButtonClass +
      " border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-300";
  } else {
    filterButtonClass =
      filterButtonClass +
      " border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";
  }

  let filterPanel = null;
  if (filtersOpen) {
    filterPanel = (
      <div id="room-filters" className="border-t border-slate-200 p-3 dark:border-slate-800 sm:p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <FilterSelect
            label={t("admin.buildings.area")}
            name="area"
            value={area}
            onChange={handleAreaChange}
            options={areaOptions}
          />
          <FilterSelect
            label={t("admin.buildings.street")}
            name="street"
            value={street}
            onChange={handleStreetChange}
            options={streetOptions}
          />
          <FilterSelect
            label={t("admin.rooms.building")}
            name="building"
            value={building}
            onChange={handleFilterChange}
            options={buildingOptions}
          />
          <FilterSelect
            label={t("admin.rooms.layout")}
            name="layout"
            value={layout}
            onChange={handleFilterChange}
            options={layoutOptions}
          />
          <FilterSelect
            label={t("admin.rooms.status")}
            name="status"
            value={status}
            onChange={handleFilterChange}
            options={statusFilterOptions}
          />
          <FilterSelect
            label={t("admin.rooms.filters.price")}
            name="price"
            value={price}
            onChange={handleFilterChange}
            options={priceOptions}
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <FilterToggle
            label={t("admin.rooms.hotOnly")}
            name="hot"
            checked={hot}
            onChange={handleCheckboxChange}
            accentClass="border-orange-400 bg-orange-50 text-orange-700 dark:border-orange-600 dark:bg-orange-900/30 dark:text-orange-300"
          />
          <FilterToggle
            label={t("admin.rooms.filters.needsInfo")}
            name="needsInfo"
            checked={needsInfo}
            onChange={handleCheckboxChange}
            accentClass="border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-900/30 dark:text-amber-300"
          />
          <FilterToggle
            label={t("admin.rooms.noImages")}
            name="noImages"
            checked={noImages}
            onChange={handleCheckboxChange}
            accentClass="border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-900/30 dark:text-amber-300"
          />
        </div>
      </div>
    );
  }

  let rangeText = "";
  if (total > 0 && groups.length > 0) {
    // Phân trang theo nhóm: "Hiển thị 1–10 / 134 nhóm (247 phòng)"
    const from = (page - 1) * PAGE_SIZE + 1;
    const to = (page - 1) * PAGE_SIZE + groups.length;
    rangeText = t("admin.rooms.filters.range", { from: from, to: to, total: totalGroups, rooms: total });
  }

  // Bộ lọc đang dùng, gửi cho "Lấy ảnh tự động" để chỉ chạy trên các phòng đang lọc
  const bulkFilters = {};
  if (q) {
    bulkFilters.q = q;
  }
  if (building) {
    bulkFilters.building = building;
  }
  if (area) {
    bulkFilters.area = area;
  }
  if (street) {
    bulkFilters.street = street;
  }
  if (layout) {
    bulkFilters.layout = layout;
  }
  if (status) {
    bulkFilters.status = status;
  }
  if (minPrice) {
    bulkFilters.minPrice = minPrice;
  }
  if (maxPrice) {
    bulkFilters.maxPrice = maxPrice;
  }
  if (hot) {
    bulkFilters.hot = true;
  }

  // Link "Thêm phòng" mang theo tòa đang lọc để chọn sẵn trong form
  let addTo = "/rooms/new";
  if (building) {
    addTo = addTo + "?building=" + building;
  }

  return (
    <div>
      <PageHeader
        title={t("admin.nav.rooms")}
        subtitle={t("rooms.count", { count: total })}
        addTo={addTo}
        addLabel={t("admin.rooms.add")}
      />

      <section className="mb-4 rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Hàng 1: tìm kiếm + sắp xếp + nút mở bộ lọc */}
        <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-end sm:p-4">
          <form onSubmit={handleSearchSubmit} className="min-w-0 flex-1">
            <label className="block">
              <span className={fieldLabelClass}>{t("admin.common.search")}</span>
              <span className="relative block">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder={t("admin.rooms.searchPlaceholder")}
                  className={smallSelectClass + " w-full py-2 pl-9"}
                />
              </span>
            </label>
          </form>

          <div className="flex items-end gap-2">
            <label className="block min-w-0 flex-1 sm:w-48 sm:flex-none">
              <span className={fieldLabelClass}>{t("admin.rooms.sort.label")}</span>
              <select
                value={sort}
                onChange={handleSortChange}
                className={smallSelectClass + " w-full py-2"}
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleToggleFilters}
              className={filterButtonClass}
              aria-expanded={filtersOpen}
              aria-controls="room-filters"
            >
              <FilterIcon className="h-4 w-4" />
              {t("admin.rooms.filters.title")}
              {filterCountBadge}
            </button>

            <button
              type="button"
              onClick={handleOpenBulkImages}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              title={t("admin.rooms.bulkImages.buttonHint")}
            >
              <ImagesIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{t("admin.rooms.bulkImages.button")}</span>
              <span className="sr-only sm:hidden">{t("admin.rooms.bulkImages.button")}</span>
            </button>
          </div>
        </div>

        {filterPanel}

        <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-2.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <FilterChips
            chips={chips}
            onRemove={handleRemoveFilter}
            onReset={handleResetFilters}
            resetLabel={t("admin.buildings.resetFilters")}
            removeLabel={(label) => t("admin.rooms.filters.remove", { name: label })}
            emptyText={t("admin.rooms.filters.none")}
          />
          <p className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{rangeText}</p>
        </div>
      </section>

      <div className="space-y-4">
        <ErrorMessage message={actionError} />
        <div className={contentClass} aria-busy={loading}>
          {content}
        </div>
        {pagination}
      </div>
      <ConfirmDialog {...dialogProps} />
      {showBulkImages ? (
        <BulkDriveImageDialog filters={bulkFilters} onClose={handleCloseBulkImages} />
      ) : null}
      {pickerGroup ? (
        <DriveImagePicker
          roomId={pickerGroup.rooms[0]._id}
          onClose={handleCloseGroupPicker}
          onAdd={handleGroupImagesAdded}
        />
      ) : null}
    </div>
  );
}
