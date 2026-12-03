import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SearchIcon } from "./Icons";
import { useQuickSearch } from "../hooks/useQuickSearch";
import { useRoomAreas } from "../hooks/useRoomAreas";
import { useSearchPreview } from "../hooks/useSearchPreview";
import { parseSearchText } from "../utils/searchParser";
import { buildSuggestions } from "../utils/searchSuggest";
import { formatPrice } from "../utils/format";

// Ô tìm nhanh có khung gợi ý thả xuống, dùng chung cho header (variant "header") và banner trang chủ ("hero").
// Khung gồm 2 phần:
//   1. Gợi ý tìm kiếm: đoán tiếp câu đang gõ (utils/searchSuggest.js), không gọi server
//   2. Căn hộ phù hợp: 4 căn khớp nhất, lấy từ API /api/rooms sau khi ngừng gõ 0,3 giây
// Bàn phím: ↑ ↓ chọn, Enter mở, Esc đóng. Enter khi chưa chọn dòng nào = tìm như cũ (quy tắc, rồi AI).
// AI không bao giờ được gọi lúc đang gõ (giữ hạn mức miễn phí của Gemini).
//   autoFocus: tự đặt con trỏ vào ô; onDone(): gọi sau khi đã chuyển trang (header đóng thanh thả xuống)
export default function QuickSearchBox({ variant, autoFocus, onDone }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const baseId = useId();
  const inputId = baseId + "-input";
  const listId = baseId + "-list";

  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const { search, apply, busy, hint, clearHint } = useQuickSearch();
  const areas = useRoomAreas();

  const parsed = parseSearchText(text);
  const suggestions = buildSuggestions(text, areas);
  const preview = useSearchPreview(
    parsed.filters.area,
    parsed.filters.layout,
    parsed.filters.minPrice,
    parsed.filters.maxPrice,
    parsed.found,
  );

  // ===== Danh sách các dòng chọn được (theo đúng thứ tự hiện trên màn hình, để ↑ ↓ đi lần lượt) =====
  const options = [];
  for (const filters of suggestions) {
    options.push({ type: "suggestion", filters: filters });
  }
  for (const room of preview.rooms) {
    options.push({ type: "room", room: room });
  }
  if (preview.total > 0) {
    options.push({ type: "all" });
  }

  function finish() {
    setOpen(false);
    setActiveIndex(-1);
    if (onDone) {
      onDone();
    }
  }

  function choose(option) {
    if (option.type === "suggestion") {
      apply(option.filters);
    } else if (option.type === "room") {
      navigate("/rooms/" + option.room._id);
    } else {
      apply(parsed.filters);
    }
    finish();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setOpen(false);
    const applied = await search(text);
    if (applied) {
      finish();
    }
  }

  function handleChange(event) {
    setText(event.target.value);
    setActiveIndex(-1);
    setOpen(true);
    clearHint();
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      if (activeIndex < options.length - 1) {
        setActiveIndex(activeIndex + 1);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (activeIndex > -1) {
        setActiveIndex(activeIndex - 1);
      }
    } else if (event.key === "Enter" && open && activeIndex >= 0 && activeIndex < options.length) {
      event.preventDefault();
      choose(options[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  function handleFocus() {
    setOpen(true);
  }

  function handleBlur() {
    setOpen(false);
    setActiveIndex(-1);
  }

  // Bấm vào khung gợi ý: giữ con trỏ ở ô nhập (không để ô mất focus làm khung đóng trước khi kịp chọn)
  function handleListMouseDown(event) {
    event.preventDefault();
  }

  // ===== Chữ hiển thị cho 1 bộ lọc: "Studio · Quận 3 · dưới 8.000.000 ₫" =====
  function describeFilters(filters) {
    const parts = [];
    if (filters.layout) {
      parts.push(t("layout." + filters.layout));
    }
    if (filters.area) {
      parts.push(filters.area.split(",").join(", "));
    }
    const lng = i18n.language;
    if (filters.minPrice && filters.maxPrice) {
      parts.push(
        t("search.priceBetween", {
          min: formatPrice(Number(filters.minPrice), lng),
          max: formatPrice(Number(filters.maxPrice), lng),
        }),
      );
    } else if (filters.maxPrice) {
      parts.push(t("search.priceUnder", { price: formatPrice(Number(filters.maxPrice), lng) }));
    } else if (filters.minPrice) {
      parts.push(t("search.priceOver", { price: formatPrice(Number(filters.minPrice), lng) }));
    }
    return parts.join(" · ");
  }

  function optionId(index) {
    return baseId + "-option-" + index;
  }

  function optionClass(index) {
    let cls = "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm";
    if (index === activeIndex) {
      cls = cls + " bg-emerald-50 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200";
    } else {
      cls = cls + " text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700/60";
    }
    return cls;
  }

  // ===== Khung gợi ý =====
  const sectionTitleClass =
    "px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500";

  let index = 0;
  const suggestionItems = [];
  for (const filters of suggestions) {
    const myIndex = index;
    suggestionItems.push(
      <li
        key={"s" + myIndex}
        id={optionId(myIndex)}
        role="option"
        aria-selected={myIndex === activeIndex}
        onClick={() => choose(options[myIndex])}
        className={optionClass(myIndex)}
      >
        <SearchIcon className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="truncate">{describeFilters(filters)}</span>
      </li>,
    );
    index = index + 1;
  }

  const roomItems = [];
  for (const room of preview.rooms) {
    const myIndex = index;
    let title = room.title;
    if (!title) {
      title = room.building.name + " · " + room.code;
    }
    let image = (
      <span className="h-10 w-14 shrink-0 rounded-md bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
    );
    if (room.images && room.images.length > 0) {
      image = <img src={room.images[0]} alt="" loading="lazy" className="h-10 w-14 shrink-0 rounded-md object-cover" />;
    }
    roomItems.push(
      <li
        key={room._id}
        id={optionId(myIndex)}
        role="option"
        aria-selected={myIndex === activeIndex}
        onClick={() => choose(options[myIndex])}
        className={optionClass(myIndex)}
      >
        {image}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
            {t("layout." + room.layout)} · {room.building.address.area}
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          {formatPrice(room.price, i18n.language)}
        </span>
      </li>,
    );
    index = index + 1;
  }

  let seeAllItem = null;
  if (preview.total > 0) {
    const myIndex = index;
    seeAllItem = (
      <li
        id={optionId(myIndex)}
        role="option"
        aria-selected={myIndex === activeIndex}
        onClick={() => choose(options[myIndex])}
        className={optionClass(myIndex) + " justify-center font-medium text-emerald-700 dark:text-emerald-400"}
      >
        {t("search.seeAll", { count: preview.total })}
      </li>
    );
  }

  let roomSection = null;
  if (parsed.found) {
    let roomBody;
    if (preview.rooms.length > 0) {
      roomBody = (
        <>
          {roomItems}
          {seeAllItem}
        </>
      );
    } else if (preview.loading) {
      roomBody = <li className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400">{t("search.searching")}</li>;
    } else {
      roomBody = <li className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400">{t("search.noRooms")}</li>;
    }
    roomSection = (
      <>
        <li role="presentation" className={sectionTitleClass}>
          {t("search.rooms")}
        </li>
        {roomBody}
      </>
    );
  }

  let suggestionSection = null;
  if (suggestionItems.length > 0) {
    suggestionSection = (
      <>
        <li role="presentation" className={sectionTitleClass}>
          {t("search.suggestions")}
        </li>
        {suggestionItems}
      </>
    );
  }

  let showList = false;
  if (open && text.trim() !== "" && (suggestionSection || roomSection)) {
    showList = true;
  }

  // Khung gợi ý rộng bằng ô nhập. Riêng ô trên header ở màn rộng (≥ 1760px, ô chỉ 224px) thì cho khung
  // rộng 28rem, canh theo mép phải của ô để đủ chỗ hiện ảnh + tên + giá căn hộ
  let dropdownClass =
    "absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-800";
  if (variant !== "hero") {
    dropdownClass = dropdownClass + " min-[1760px]:left-auto min-[1760px]:w-[28rem]";
  }

  let dropdown = null;
  if (showList) {
    dropdown = (
      <ul
        id={listId}
        role="listbox"
        aria-label={t("home.searchLabel")}
        onMouseDown={handleListMouseDown}
        className={dropdownClass}
      >
        {suggestionSection}
        {roomSection}
      </ul>
    );
  }

  let activeDescendant;
  if (showList && activeIndex >= 0) {
    activeDescendant = optionId(activeIndex);
  }

  // ===== Ô nhập: 2 kiểu giao diện =====
  const inputProps = {
    id: inputId,
    type: "search",
    value: text,
    onChange: handleChange,
    onKeyDown: handleKeyDown,
    onFocus: handleFocus,
    onBlur: handleBlur,
    maxLength: 200,
    autoFocus: autoFocus,
    autoComplete: "off",
    role: "combobox",
    "aria-expanded": showList,
    "aria-controls": listId,
    "aria-autocomplete": "list",
    "aria-activedescendant": activeDescendant,
    placeholder: t("home.searchPlaceholder"),
  };

  let hintBox = null;
  if (hint !== "" && !showList) {
    const hintClass =
      "absolute left-0 right-0 top-full z-50 mt-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
    hintBox = (
      <p role="status" className={hintClass}>
        {hint}
      </p>
    );
  }

  let iconClass = "h-4 w-4 shrink-0 text-slate-400";
  if (busy) {
    iconClass = iconClass + " animate-pulse text-emerald-600";
  }

  if (variant === "hero") {
    let buttonText = t("home.searchButton");
    if (busy) {
      buttonText = t("home.searchThinking");
    }
    return (
      <form onSubmit={handleSubmit} className="relative">
        <label htmlFor={inputId} className="sr-only">
          {t("home.searchLabel")}
        </label>
        <div className="flex gap-2 rounded-2xl bg-white p-1.5 shadow-lg dark:bg-slate-900">
          <div className="flex min-w-0 flex-1 items-center gap-2 pl-3">
            <SearchIcon className="h-5 w-5 shrink-0 text-slate-400" />
            <input
              {...inputProps}
              className="w-full min-w-0 bg-transparent py-2 text-base text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60 sm:px-6"
          >
            {buttonText}
          </button>
        </div>
        {dropdown}
        {hintBox}
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="relative w-full">
      <label htmlFor={inputId} className="sr-only">
        {t("home.searchLabel")}
      </label>
      <div className="flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 transition focus-within:border-emerald-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus-within:border-emerald-500 dark:focus-within:bg-slate-900">
        <SearchIcon className={iconClass} />
        <input
          {...inputProps}
          disabled={busy}
          className="w-full min-w-0 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none disabled:opacity-60 dark:text-slate-100"
        />
        {/* Nhấn Enter là tìm; nút này để trình đọc màn hình có nút "Tìm" rõ ràng */}
        <button type="submit" className="sr-only">
          {t("home.searchButton")}
        </button>
      </div>
      {dropdown}
      {hintBox}
    </form>
  );
}
