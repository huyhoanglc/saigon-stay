import { SearchIcon } from "./Icons";
import { smallSelectClass } from "./adminStyles";

// Ô tìm kiếm có kính lúp bên trong. Dùng với hook useLiveSearch: gõ tới đâu lọc tới đó,
// bấm Enter thì tìm ngay (onSubmit).
export default function SearchBox({ value, onChange, onSubmit, placeholder, label }) {
  function handleSubmit(event) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={handleSubmit} className="w-full min-w-0 sm:max-w-sm">
      <span className="relative block">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={label}
          className={smallSelectClass + " w-full py-2 pl-9"}
        />
      </span>
    </form>
  );
}
