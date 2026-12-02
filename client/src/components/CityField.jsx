import { useTranslation } from "react-i18next";
import { CITIES, DEFAULT_CITY } from "../utils/constants";
import { MapPinIcon } from "./Icons";

// Ô "Thành phố" trong bộ lọc. Hiện dữ liệu chỉ có 1 thành phố (TP.HCM) nên chỉ hiện nhãn cố định,
// không bấm được. Khi CITIES có từ 2 thành phố trở lên thì tự thành ô chọn.
//   value: mã thành phố đang chọn, onChange(code): đổi thành phố (chỉ dùng khi có nhiều thành phố)
export default function CityField({ value, onChange }) {
  const { t } = useTranslation();

  let current = DEFAULT_CITY;
  if (value) {
    current = value;
  }

  const labelClass = "flex flex-col gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400";

  if (CITIES.length <= 1) {
    return (
      <div className={labelClass}>
        {t("filters.city")}
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100">
          <MapPinIcon className="h-4 w-4 shrink-0 text-emerald-600" />
          {t("cities." + current)}
        </div>
      </div>
    );
  }

  function handleChange(event) {
    onChange(event.target.value);
  }

  return (
    <label className={labelClass}>
      {t("filters.city")}
      <select
        value={current}
        onChange={handleChange}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      >
        {CITIES.map((city) => (
          <option key={city} value={city}>
            {t("cities." + city)}
          </option>
        ))}
      </select>
    </label>
  );
}
