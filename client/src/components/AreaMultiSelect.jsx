import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AREAS } from "../utils/constants";
import { ChevronDownIcon, CheckIcon } from "./Icons";
import { splitAreas } from "../utils/areas";

// Ô chọn nhiều khu vực: bấm mở danh sách có ô tick, bấm ra ngoài hoặc Esc thì đóng.
//   value: chuỗi các khu vực cách nhau bằng dấu phẩy ("" = tất cả)
//   onChange(newValue): trả về chuỗi mới
export default function AreaMultiSelect({ value, onChange, label }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  const selected = splitAreas(value);

  // Bấm ra ngoài khung / nhấn Esc thì đóng danh sách
  useEffect(() => {
    if (!open) {
      return;
    }
    function handleClickOutside(event) {
      if (boxRef.current && !boxRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleToggleOpen() {
    setOpen(!open);
  }

  // Tick / bỏ tick 1 khu vực, giữ đúng thứ tự trong AREAS
  function handleToggleArea(area) {
    const next = [];
    for (const item of AREAS) {
      const isSelected = selected.includes(item);
      if (item === area) {
        if (!isSelected) {
          next.push(item);
        }
      } else if (isSelected) {
        next.push(item);
      }
    }
    onChange(next.join(","));
  }

  function handleClear() {
    onChange("");
  }

  // Chữ trên nút: tất cả / tên 1-2 khu vực / "3 khu vực"
  let buttonText = t("filters.allAreas");
  if (selected.length > 0 && selected.length <= 2) {
    buttonText = selected.join(", ");
  } else if (selected.length > 2) {
    buttonText = t("filters.areaCount", { count: selected.length });
  }

  let panel = null;
  if (open) {
    panel = (
      <div className="absolute left-0 top-full z-40 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-800">
        <ul className="max-h-72 overflow-y-auto">
          {AREAS.map((area) => {
            const isSelected = selected.includes(area);
            let boxClass = "flex h-4 w-4 shrink-0 items-center justify-center rounded border";
            if (isSelected) {
              boxClass = boxClass + " border-emerald-600 bg-emerald-600 text-white";
            } else {
              boxClass = boxClass + " border-slate-300 dark:border-slate-600";
            }
            return (
              <li key={area}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isSelected}
                  onClick={() => handleToggleArea(area)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <span className={boxClass}>{isSelected ? <CheckIcon className="h-3 w-3" /> : null}</span>
                  {area}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-1 flex justify-between border-t border-slate-200 px-1 pt-2 dark:border-slate-700">
          <button
            type="button"
            onClick={handleClear}
            className="px-1.5 py-1 text-sm text-slate-500 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
          >
            {t("filters.clearAreas")}
          </button>
          <button
            type="button"
            onClick={handleToggleOpen}
            className="rounded-lg bg-emerald-600 px-3 py-1 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {t("filters.done")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={boxRef} className="relative flex flex-col gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
      {label}
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex min-w-40 items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      >
        <span className="truncate">{buttonText}</span>
        <ChevronDownIcon className="h-4 w-4 shrink-0 text-slate-500" />
      </button>
      {panel}
    </div>
  );
}
