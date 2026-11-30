import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAdminBuildingList } from "../hooks/useAdminBuildingList";
import { deleteBuilding } from "../api/client";
import {
  PageHeader,
  StateMessage,
  TableWrapper,
} from "../components/AdminUI";
import { ErrorMessage } from "../components/FormFields";
import {
  thClass,
  tdClass,
  iconButtonClass,
  smallSelectClass,
  rowClass,
  dangerIconButtonClass,
} from "../components/adminStyles";
import {
  PencilIcon,
  TrashIcon,
  SparklesIcon,
  AlertIcon,
  SearchIcon,
  FilterIcon,
  CloseIcon,
} from "../components/Icons";
import Pagination from "../components/Pagination";
import { ROAD_TYPES, PARKING_TYPES } from "../utils/constants";
import ConfirmDialog from "../components/ConfirmDialog";
import { useConfirm } from "../hooks/useConfirm";

// Ngừng gõ bao lâu thì mới tìm (mili giây)
const SEARCH_DELAY_MS = 400;

// Số tòa mỗi trang, khớp với mặc định ở server (readPaging(query, 10, 100))
const PAGE_SIZE = 10;

const SORTS = ["newest", "oldest", "address", "rooms_desc"];

// Các bộ lọc nằm trong phần "Bộ lọc" mở/đóng được (không tính ô tìm kiếm và sắp xếp)
const SELECT_FILTERS = ["area", "street", "roadType", "hasRooms", "elevator", "parking"];
const CHECKBOX_FILTERS = ["needsInfo", "pet", "newOpening"];

const fieldLabelClass =
  "mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400";

// 1 ô chọn trong khung lọc: nhãn nhỏ ở trên, ô chọn ở dưới
function FilterSelect({ label, name, value, onChange, options }) {
  return (
    <label className="block min-w-0">
      <span className={fieldLabelClass}>{label}</span>
      <select
        name={name}
        value={value}
        onChange={onChange}
        className={smallSelectClass + " w-full py-2"}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

// Ô tick dạng nút bo tròn, tick rồi thì đổi màu
function FilterToggle({ label, name, checked, onChange, accentClass }) {
  let cls =
    "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition";
  if (checked) {
    cls = cls + " " + accentClass;
  } else {
    cls =
      cls +
      " border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";
  }

  return (
    <label className={cls}>
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 accent-emerald-600"
      />
      {label}
    </label>
  );
}

export default function AdminBuildingsPage() {
  const { t } = useTranslation();
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();

  // Bộ lọc lưu trên URL: F5 không mất, gửi link cho người khác vẫn đúng bộ lọc
  const q = searchParams.get("q") || "";
  const area = searchParams.get("area") || "";
  const street = searchParams.get("street") || "";
  const roadType = searchParams.get("roadType") || "";
  const needsInfo = searchParams.get("needsInfo") === "true";
  const hasRooms = searchParams.get("hasRooms") || "";
  const elevator = searchParams.get("elevator") || "";
  const parking = searchParams.get("parking") || "";
  const pet = searchParams.get("pet") === "true";
  const newOpening = searchParams.get("newOpening") === "true";
  let sort = searchParams.get("sort") || "newest";
  if (!SORTS.includes(sort)) {
    sort = "newest";
  }
  let page = Number(searchParams.get("page"));
  if (!Number.isInteger(page) || page < 1) {
    page = 1;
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

  let hasFilter = false;
  if (q !== "" || activeFilterCount > 0) {
    hasFilter = true;
  }

  // Phần bộ lọc: màn hình rộng thì mở sẵn, điện thoại thì đóng cho gọn (trừ khi đang có bộ lọc)
  const [filtersOpen, setFiltersOpen] = useState(() => {
    if (activeFilterCount > 0) {
      return true;
    }
    return window.matchMedia("(min-width: 1024px)").matches;
  });

  // Chữ đang gõ trong ô tìm kiếm. Khác với q (đang dùng để lọc) cho tới khi ngừng gõ.
  const [keyword, setKeyword] = useState(q);

  const { buildings, total, totalPages, areas, streets, loading, error } =
    useAdminBuildingList({
      q: q,
      area: area,
      street: street,
      roadType: roadType,
      needsInfo: needsInfo,
      hasRooms: hasRooms,
      elevator: elevator,
      parking: parking,
      pet: pet,
      newOpening: newOpening,
      sort: sort,
      page: page,
      reloadKey: reloadKey,
    });
  const { askConfirm, dialogProps } = useConfirm();

  // Tìm khi đang gõ: ngừng gõ 0.4 giây mới đưa từ khoá lên URL (để hook gọi API).
  // Gõ tiếp trước 0.4 giây thì huỷ hẹn giờ cũ → gõ cả chữ dài cũng chỉ gọi server 1-2 lần.
  useEffect(() => {
    const trimmed = keyword.trim();
    if (trimmed === q) {
      return;
    }

    const timer = setTimeout(() => {
      // Dạng hàm: lấy URL mới nhất, không ghi đè bộ lọc khác vừa đổi trong lúc chờ
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (trimmed) {
          next.set("q", trimmed);
        } else {
          next.delete("q");
        }
        next.delete("page");
        return next;
      });
    }, SEARCH_DELAY_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [keyword, q, setSearchParams]);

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

  // Đổi khu vực thì bỏ chọn tên đường, vì đường cũ có thể không thuộc khu vực mới
  function handleAreaChange(event) {
    const next = new URLSearchParams(searchParams);
    if (event.target.value) {
      next.set("area", event.target.value);
    } else {
      next.delete("area");
    }
    next.delete("street");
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

  function handleToggleFilters() {
    setFiltersOpen(!filtersOpen);
  }

  // Bấm dấu × trên 1 thẻ bộ lọc
  function handleRemoveFilter(name) {
    if (name === "q") {
      setKeyword("");
    }
    updateParam(name, "");
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    updateParam("q", keyword.trim());
  }

  function handleResetFilters() {
    setKeyword("");
    setSearchParams(new URLSearchParams());
  }

  function handlePageChange(newPage) {
    updateParam("page", String(newPage));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleDelete(building) {
    // Tòa còn phòng: báo rõ sẽ xoá luôn bao nhiêu phòng, admin đồng ý mới xoá
    const roomCount = building.roomCount || 0;
    let message = t("admin.buildings.confirmDelete", { name: building.name });
    let confirmLabel = t("admin.common.delete");
    if (roomCount > 0) {
      message = t("admin.buildings.confirmDeleteWithRooms", { name: building.name, count: roomCount });
      confirmLabel = t("admin.buildings.deleteWithRooms", { count: roomCount });
    }

    askConfirm({
      title: t("admin.buildings.deleteTitle"),
      message: message,
      confirmLabel: confirmLabel,
      action: async () => {
        setActionError("");
        try {
          await deleteBuilding(building._id, roomCount > 0);
          // Xoá tòa cuối cùng của trang (không phải trang 1) thì lùi về trang trước, tránh trang trống
          if (buildings.length === 1 && page > 1) {
            updateParam("page", String(page - 1));
          } else {
            setReloadKey((key) => key + 1);
          }
        } catch (err) {
          setActionError(t("errors." + err.code));
        }
      },
    });
  }

  // Chỉ hiện "Đang tải" ở lần đầu. Những lần sau (đang gõ tìm, đổi bộ lọc) vẫn giữ bảng cũ
  // và làm mờ đi, để danh sách không bị nháy sau mỗi phím gõ.
  let isFirstLoad = false;
  if (loading && buildings.length === 0) {
    isFirstLoad = true;
  }

  let content;
  if (isFirstLoad) {
    content = <StateMessage>{t("common.loading")}</StateMessage>;
  } else if (error) {
    content = <StateMessage isError>{t("errors." + error.code)}</StateMessage>;
  } else if (buildings.length === 0) {
    content = <StateMessage>{t("admin.buildings.empty")}</StateMessage>;
  } else {
    content = (
      <TableWrapper>
        <thead>
          <tr>
            <th className={thClass}>{t("admin.buildings.name")}</th>
            <th className={thClass}>{t("admin.buildings.address")}</th>
            <th className={thClass}>{t("admin.buildings.roadType")}</th>
            <th className={thClass}>{t("admin.buildings.roomCount")}</th>
            <th className={thClass + " text-right"}>{t("admin.common.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {buildings.map((building) => {
            // Admin thấy đủ địa chỉ, kể cả số nhà
            const address = building.address;
            let fullAddress = address.houseNumber + " " + address.street;
            if (address.ward) {
              fullAddress = fullAddress + ", " + address.ward;
            }

            // Tòa nhập từ Excel chưa có phường / tọa độ → nhắc admin bổ sung
            let needsInfoBadge = null;
            const hasLocation = building.location && building.location.coordinates && building.location.coordinates.length === 2;
            if (!address.ward || !hasLocation) {
              needsInfoBadge = (
                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                  <AlertIcon className="h-3 w-3" />
                  {t("admin.buildings.needsInfo")}
                </span>
              );
            }

            let projectCodeLine = null;
            if (building.projectCode) {
              projectCodeLine = (
                <p className="text-xs text-slate-500 dark:text-slate-400">{building.projectCode}</p>
              );
            }

            let newBadge = null;
            if (building.isNewOpening) {
              newBadge = (
                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                  <SparklesIcon className="h-3 w-3" />
                  {t("room.newOpening")}
                </span>
              );
            }

            return (
              <tr key={building._id} className={rowClass}>
                <td className={tdClass}>
                  <Link
                    to={"/buildings/" + building._id}
                    className="font-medium text-slate-800 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                  >
                    {building.name}
                  </Link>
                  {newBadge}
                  {needsInfoBadge}
                  {projectCodeLine}
                </td>
                <td className={tdClass}>
                  <p className="text-slate-700 dark:text-slate-200">{fullAddress}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {address.area}
                  </p>
                </td>
                <td className={tdClass + " text-slate-600 dark:text-slate-300"}>
                  {building.roadType ? t("road." + building.roadType) : "-"}
                </td>
                <td className={tdClass}>
                  <Link
                    to={"/rooms?building=" + building._id}
                    className="text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    {t("rooms.count", { count: building.roomCount })}
                  </Link>
                </td>
                <td className={tdClass + " text-right"}>
                  <div className="inline-flex gap-1">
                    <Link
                      to={"/buildings/" + building._id}
                      className={iconButtonClass}
                      aria-label={t("admin.common.edit")}
                      title={t("admin.common.edit")}
                    >
                      <PencilIcon className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(building)}
                      className={dangerIconButtonClass}
                      aria-label={t("admin.common.delete")}
                      title={t("admin.common.delete")}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </TableWrapper>
    );
  }

  // Có lọc mà không ra kết quả thì nói rõ là "không có tòa phù hợp", khác với "chưa có tòa nào"
  if (!loading && !error && buildings.length === 0 && hasFilter) {
    content = <StateMessage>{t("admin.buildings.noMatch")}</StateMessage>;
  }

  // Đang tải kết quả mới (không phải lần đầu) → làm mờ bảng cũ
  let contentClass = "transition-opacity";
  if (loading && !isFirstLoad) {
    contentClass = contentClass + " pointer-events-none opacity-60";
  }

  let pagination = null;
  if (!isFirstLoad && !error && buildings.length > 0) {
    pagination = (
      <Pagination page={page} totalPages={totalPages} onChange={handlePageChange} />
    );
  }

  const roadOptions = [
    { value: "", label: t("admin.buildings.allRoadTypes") },
  ];
  for (const road of ROAD_TYPES) {
    roadOptions.push({ value: road, label: t("road." + road) });
  }
  roadOptions.push({ value: "none", label: t("admin.buildings.roadTypeMissing") });

  const areaOptions = [{ value: "", label: t("admin.buildings.allAreas") }];
  for (const item of areas) {
    areaOptions.push({ value: item, label: item });
  }

  // Tên đường: đã chọn khu vực thì server chỉ trả các đường trong khu vực đó
  const streetOptions = [{ value: "", label: t("admin.buildings.allStreets") }];
  for (const item of streets) {
    streetOptions.push({ value: item, label: item });
  }

  const hasRoomsOptions = [
    { value: "", label: t("admin.buildings.filters.all") },
    { value: "yes", label: t("admin.buildings.filters.hasRoomsYes") },
    { value: "no", label: t("admin.buildings.filters.hasRoomsNo") },
  ];

  const elevatorOptions = [
    { value: "", label: t("admin.buildings.filters.all") },
    { value: "yes", label: t("admin.buildings.filters.elevatorYes") },
    { value: "no", label: t("admin.buildings.filters.elevatorNo") },
  ];

  const parkingOptions = [{ value: "", label: t("admin.buildings.filters.all") }];
  for (const item of PARKING_TYPES) {
    parkingOptions.push({ value: item, label: t("parking." + item) });
  }

  const sortOptions = [];
  for (const item of SORTS) {
    sortOptions.push({ value: item, label: t("admin.buildings.sort." + item) });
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
    chips.push({ name: "q", label: t("admin.buildings.filters.keyword") + ": \"" + q + "\"" });
  }
  if (area) {
    chips.push({ name: "area", label: t("admin.buildings.area") + ": " + area });
  }
  if (street) {
    chips.push({ name: "street", label: t("admin.buildings.street") + ": " + street });
  }
  if (roadType) {
    chips.push({ name: "roadType", label: t("admin.buildings.roadType") + ": " + findOptionLabel(roadOptions, roadType) });
  }
  if (hasRooms) {
    chips.push({ name: "hasRooms", label: findOptionLabel(hasRoomsOptions, hasRooms) });
  }
  if (elevator) {
    chips.push({ name: "elevator", label: findOptionLabel(elevatorOptions, elevator) });
  }
  if (parking) {
    chips.push({ name: "parking", label: t("admin.buildings.parking") + ": " + findOptionLabel(parkingOptions, parking) });
  }
  if (needsInfo) {
    chips.push({ name: "needsInfo", label: t("admin.buildings.needsInfo") });
  }
  if (pet) {
    chips.push({ name: "pet", label: t("admin.buildings.filters.pet") });
  }
  if (newOpening) {
    chips.push({ name: "newOpening", label: t("room.newOpening") });
  }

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
      <div id="building-filters" className="border-t border-slate-200 p-3 dark:border-slate-800 sm:p-4">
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
            onChange={handleFilterChange}
            options={streetOptions}
          />
          <FilterSelect
            label={t("admin.buildings.roadType")}
            name="roadType"
            value={roadType}
            onChange={handleFilterChange}
            options={roadOptions}
          />
          <FilterSelect
            label={t("admin.buildings.roomCount")}
            name="hasRooms"
            value={hasRooms}
            onChange={handleFilterChange}
            options={hasRoomsOptions}
          />
          <FilterSelect
            label={t("admin.buildings.filters.elevator")}
            name="elevator"
            value={elevator}
            onChange={handleFilterChange}
            options={elevatorOptions}
          />
          <FilterSelect
            label={t("admin.buildings.parking")}
            name="parking"
            value={parking}
            onChange={handleFilterChange}
            options={parkingOptions}
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <FilterToggle
            label={t("admin.buildings.needsInfoOnly")}
            name="needsInfo"
            checked={needsInfo}
            onChange={handleCheckboxChange}
            accentClass="border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-900/30 dark:text-amber-300"
          />
          <FilterToggle
            label={t("admin.buildings.filters.pet")}
            name="pet"
            checked={pet}
            onChange={handleCheckboxChange}
            accentClass="border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300"
          />
          <FilterToggle
            label={t("room.newOpening")}
            name="newOpening"
            checked={newOpening}
            onChange={handleCheckboxChange}
            accentClass="border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-600 dark:bg-sky-900/30 dark:text-sky-300"
          />
        </div>
      </div>
    );
  }

  // Dòng cuối khung lọc: các thẻ đang lọc + "Xoá bộ lọc" + đang xem tòa thứ mấy
  let chipList;
  if (chips.length > 0) {
    chipList = (
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {chips.map((chip) => (
          <span
            key={chip.name}
            className="inline-flex max-w-full items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <span className="truncate">{chip.label}</span>
            <button
              type="button"
              onClick={() => handleRemoveFilter(chip.name)}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              aria-label={t("admin.buildings.filters.remove", { name: chip.label })}
            >
              <CloseIcon className="h-3 w-3" />
            </button>
          </span>
        ))}
        <button
          type="button"
          onClick={handleResetFilters}
          className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
        >
          {t("admin.buildings.resetFilters")}
        </button>
      </div>
    );
  } else {
    chipList = (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t("admin.buildings.filters.none")}
      </p>
    );
  }

  let rangeText = "";
  if (total > 0 && buildings.length > 0) {
    const from = (page - 1) * PAGE_SIZE + 1;
    const to = (page - 1) * PAGE_SIZE + buildings.length;
    rangeText = t("admin.buildings.filters.range", { from: from, to: to, total: total });
  }

  return (
    <div>
      <PageHeader
        title={t("admin.nav.buildings")}
        subtitle={t("admin.buildings.count", { count: total })}
        addTo="/buildings/new"
        addLabel={t("admin.buildings.add")}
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
                  placeholder={t("admin.buildings.searchPlaceholder")}
                  className={smallSelectClass + " w-full py-2 pl-9"}
                />
              </span>
            </label>
          </form>

          <div className="flex items-end gap-2">
            <label className="block min-w-0 flex-1 sm:w-48 sm:flex-none">
              <span className={fieldLabelClass}>{t("admin.buildings.sort.label")}</span>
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
              aria-controls="building-filters"
            >
              <FilterIcon className="h-4 w-4" />
              {t("admin.buildings.filters.title")}
              {filterCountBadge}
            </button>
          </div>
        </div>

        {filterPanel}

        <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-2.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          {chipList}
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
    </div>
  );
}
