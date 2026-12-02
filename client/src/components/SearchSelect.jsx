import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, CheckIcon, SearchIcon } from "./Icons";
import { matchesSearch } from "../utils/search";

// Ô chọn 1 giá trị có ô tìm kiếm (thay <select> gốc của trình duyệt cho gọn, có dark mode).
//   label: chữ phía trên, value: giá trị đang chọn ("" = tất cả)
//   options: mảng chuỗi, allLabel: chữ của lựa chọn "tất cả"
//   searchPlaceholder: gợi ý trong ô tìm, emptyText: chữ khi tìm không ra
//   disabled: khoá ô (vd chưa có dữ liệu)
// Bàn phím: ↑ ↓ để di chuyển, Enter để chọn, Esc để đóng.
export default function SearchSelect({
  label,
  value,
  options,
  onChange,
  allLabel,
  searchPlaceholder,
  emptyText,
  disabled,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // Vị trí dòng đang được trỏ tới bằng bàn phím
  const [activeIndex, setActiveIndex] = useState(0);
  const boxRef = useRef(null);
  const listRef = useRef(null);

  // Lọc theo từ khoá (không dấu). Chưa gõ gì thì dòng đầu là "tất cả" (giá trị ""),
  // đang tìm thì chỉ hiện kết quả.
  const items = [];
  if (query === "") {
    items.push("");
  }
  for (const option of options) {
    if (query === "" || matchesSearch(option, query)) {
      items.push(option);
    }
  }

  // Bấm ra ngoài khung thì đóng
  useEffect(() => {
    if (!open) {
      return;
    }
    function handleClickOutside(event) {
      if (boxRef.current && !boxRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  // Dòng được trỏ bằng bàn phím luôn nằm trong vùng nhìn thấy
  useEffect(() => {
    if (!open || !listRef.current) {
      return;
    }
    const row = listRef.current.children[activeIndex];
    if (row) {
      row.scrollIntoView({ block: "nearest" });
    }
  }, [open, activeIndex]);

  function handleToggleOpen() {
    if (open) {
      setOpen(false);
      return;
    }
    // Mở ra thì xoá từ khoá cũ và trỏ vào dòng đang chọn
    setQuery("");
    let index = options.indexOf(value) + 1;
    if (value === "" || index < 1) {
      index = 0;
    }
    setActiveIndex(index);
    setOpen(true);
  }

  function handleSelect(option) {
    onChange(option);
    setOpen(false);
  }

  function handleQueryChange(event) {
    setQuery(event.target.value);
    // Gõ tìm thì trỏ vào kết quả đầu tiên
    setActiveIndex(0);
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(Math.min(activeIndex + 1, items.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(Math.max(activeIndex - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (activeIndex < items.length) {
        handleSelect(items[activeIndex]);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  let buttonText = allLabel;
  let buttonTextClass = "truncate";
  if (value !== "") {
    buttonText = value;
    buttonTextClass = buttonTextClass + " font-medium text-slate-900 dark:text-white";
  }

  let buttonClass =
    "flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm text-slate-800 transition dark:bg-slate-800 dark:text-slate-100";
  if (open) {
    buttonClass = buttonClass + " border-emerald-500 ring-2 ring-emerald-500/20";
  } else {
    buttonClass = buttonClass + " border-slate-300 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-600";
  }
  if (disabled) {
    buttonClass = buttonClass + " cursor-not-allowed opacity-50";
  }

  let chevronClass = "h-4 w-4 shrink-0 text-slate-400 transition";
  if (open) {
    chevronClass = chevronClass + " rotate-180";
  }

  let panel = null;
  if (open) {
    let listContent;
    if (items.length === 0) {
      listContent = <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{emptyText}</p>;
    } else {
      listContent = (
        <ul ref={listRef} role="listbox" className="max-h-64 overflow-y-auto py-1">
          {items.map((option, index) => {
            const isSelected = option === value;
            let rowClass = "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm";
            if (index === activeIndex) {
              rowClass = rowClass + " bg-slate-100 dark:bg-slate-700/60";
            }
            if (isSelected) {
              rowClass = rowClass + " font-semibold text-emerald-700 dark:text-emerald-400";
            } else {
              rowClass = rowClass + " text-slate-700 dark:text-slate-200";
            }
            let text = option;
            if (option === "") {
              text = allLabel;
            }
            return (
              <li key={option === "" ? "__all" : option} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => handleSelect(option)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={rowClass}
                >
                  <span className="truncate">{text}</span>
                  {isSelected ? <CheckIcon className="h-4 w-4 shrink-0" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      );
    }

    panel = (
      <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-700">
          <SearchIcon className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={handleQueryChange}
            onKeyDown={handleKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
        </div>
        {listContent}
      </div>
    );
  }

  return (
    <div ref={boxRef} className="relative flex flex-col gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
      {label}
      <button
        type="button"
        onClick={handleToggleOpen}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={buttonClass}
      >
        <span className={buttonTextClass}>{buttonText}</span>
        <ChevronDownIcon className={chevronClass} />
      </button>
      {panel}
    </div>
  );
}
