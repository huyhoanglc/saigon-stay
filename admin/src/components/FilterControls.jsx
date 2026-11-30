import { smallSelectClass } from "./adminStyles";
import { CloseIcon } from "./Icons";

// Các ô dùng chung cho khung lọc ở trang Tòa nhà và Phòng

export const fieldLabelClass =
  "mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400";

// 1 ô chọn trong khung lọc: nhãn nhỏ ở trên, ô chọn ở dưới
export function FilterSelect({ label, name, value, onChange, options }) {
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
export function FilterToggle({ label, name, checked, onChange, accentClass }) {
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


// Các thẻ bộ lọc đang bật (bấm × để bỏ từng cái) + nút "Xoá bộ lọc".
// chips: [{ name, label }]. Không có thẻ nào thì hiện dòng emptyText.
export function FilterChips({ chips, onRemove, onReset, resetLabel, removeLabel, emptyText }) {
  if (chips.length === 0) {
    return <p className="text-xs text-slate-500 dark:text-slate-400">{emptyText}</p>;
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <span
          key={chip.name}
          className="inline-flex max-w-full items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <span className="truncate">{chip.label}</span>
          <button
            type="button"
            onClick={() => onRemove(chip.name)}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            aria-label={removeLabel(chip.label)}
          >
            <CloseIcon className="h-3 w-3" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onReset}
        className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
      >
        {resetLabel}
      </button>
    </div>
  );
}
