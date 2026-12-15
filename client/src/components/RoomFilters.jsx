import { useState } from "react";
import { useTranslation } from "react-i18next";
import PriceRangeSlider from "./PriceRangeSlider";
import AreaMultiSelect from "./AreaMultiSelect";
import CityField from "./CityField";
import { ChevronDownIcon } from "./Icons";
import { LAYOUTS } from "../utils/constants";

const SORTS = ["newest", "price_asc", "price_desc"];

// Đếm số bộ lọc đang bật, để khách biết khi khung lọc đang thu gọn.
// Giá thấp nhất + cao nhất tính là 1; thành phố và sắp xếp không phải bộ lọc.
function countActiveFilters(filters) {
  let count = 0;
  for (const key of ["area", "ward", "street", "layout"]) {
    if (filters[key]) {
      count = count + 1;
    }
  }
  if (filters.minPrice || filters.maxPrice) {
    count = count + 1;
  }
  return count;
}

// Điện thoại (< 640px): khung lọc thu gọn sau nút "Bộ lọc" để thấy danh sách phòng ngay.
// Màn rộng hơn: luôn hiện đủ như cũ.
// children: ô lọc thêm của từng trang (vd phường / đường ở trang bản đồ), thu gọn chung với khung này.
export default function RoomFilters({ filters, onChange, defaults, children }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  function handleSelectChange(event) {
    const name = event.target.name;
    const value = event.target.value;

    const newFilters = { ...filters };
    newFilters[name] = value;

    onChange(newFilters);
  }

  // Đổi thành phố thì các khu vực của thành phố cũ không còn hợp, bỏ chọn
  function handleCityChange(newCity) {
    const newFilters = { ...filters };
    newFilters.city = newCity;
    newFilters.area = "";

    onChange(newFilters);
  }

  function handleAreaChange(newArea) {
    const newFilters = { ...filters };
    newFilters.area = newArea;

    onChange(newFilters);
  }

  function handlePriceChange(newMin, newMax) {
    const newFilters = { ...filters };
    newFilters.minPrice = newMin;
    newFilters.maxPrice = newMax;

    onChange(newFilters);
  }

  function handleReset() {
    onChange(defaults);
  }

  const labelClass =
    "flex flex-col gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400";
  const selectClass =
    "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";

  const activeCount = countActiveFilters(filters);
  let countBadge = null;
  if (activeCount > 0) {
    countBadge = (
      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-xs font-bold text-white">
        {activeCount}
      </span>
    );
  }

  let chevronClass = "ml-auto h-4 w-4 text-slate-500 transition-transform";
  let panelClass = "space-y-5";
  if (open) {
    chevronClass = chevronClass + " rotate-180";
  } else {
    panelClass = panelClass + " max-sm:hidden";
  }

  const filterBox = (
    <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
      {/* Thành phố: hiện chỉ có TP.HCM nên là nhãn cố định */}
      <CityField value={filters.city} onChange={handleCityChange} />

      {/* Chọn được nhiều khu vực, lưu dạng "Quận 3,Quận 10" */}
      <AreaMultiSelect
        label={t("filters.area")}
        value={filters.area}
        onChange={handleAreaChange}
      />

      <label className={labelClass}>
        {t("filters.layout")}
        <select
          name="layout"
          value={filters.layout}
          onChange={handleSelectChange}
          className={selectClass}
        >
          <option value="">{t("filters.allLayouts")}</option>
          {LAYOUTS.map((layout) => (
            <option key={layout} value={layout}>
              {t("layout." + layout)}
            </option>
          ))}
        </select>
      </label>

      <div className={labelClass + " sm:col-span-2 lg:w-80"}>
        {t("filters.priceRange")}
        <PriceRangeSlider
          minPrice={filters.minPrice}
          maxPrice={filters.maxPrice}
          onChange={handlePriceChange}
        />
      </div>

      <label className={labelClass}>
        {t("filters.sort")}
        <select
          name="sort"
          value={filters.sort}
          onChange={handleSelectChange}
          className={selectClass}
        >
          {SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {t("sort." + sort)}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={handleReset}
        className="justify-self-start py-2 text-sm text-slate-500 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 lg:ml-auto"
      >
        {t("filters.reset")}
      </button>
    </div>
  );

  return (
    <div className="space-y-3 sm:space-y-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:hidden"
      >
        {t("filters.title")}
        {countBadge}
        <ChevronDownIcon className={chevronClass} />
      </button>

      <div className={panelClass}>
        {filterBox}
        {children}
      </div>
    </div>
  );
}
