import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { parseSearchText } from "../utils/searchParser";
import { parseSearchWithAi } from "../api/client";
import { filtersFromSearchParams, filtersToSearchParams } from "../utils/homeFilters";

// Tìm nhanh bằng câu tự nhiên, dùng chung cho ô trên banner trang chủ (HeroSearch) và trên header (HeaderSearch):
// 1. Đọc bằng quy tắc ngay trên trình duyệt (utils/searchParser.js): nhanh, miễn phí.
// 2. Không đọc được gì thì nhờ AI ở server (POST /api/search/parse).
// 3. AI cũng không được (chưa bật, hết hạn mức, lỗi mạng) thì trả gợi ý cách gõ, không báo lỗi kỹ thuật.
// Tìm được thì chuyển về trang chủ với bộ lọc trên URL và cuộn tới danh sách (HomePage đọc state.scrollToList).
export function useQuickSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  function apply(found) {
    // Đang ở trang chủ thì giữ cách sắp xếp hiện tại, còn lại dùng mặc định
    let base = filtersFromSearchParams(new URLSearchParams("")).filters;
    if (location.pathname === "/") {
      base = filtersFromSearchParams(new URLSearchParams(location.search)).filters;
    }
    const filters = {
      ...base,
      area: found.area,
      layout: found.layout,
      minPrice: found.minPrice,
      maxPrice: found.maxPrice,
    };
    const query = new URLSearchParams(filtersToSearchParams(filters, 1)).toString();
    let url = "/";
    if (query !== "") {
      url = "/?" + query;
    }
    navigate(url, { state: { scrollToList: true } });
  }

  // Trả true nếu đã tìm được và chuyển trang
  async function search(text) {
    const query = text.trim();
    if (query === "" || busy) {
      return false;
    }
    setHint("");

    const parsed = parseSearchText(query);
    if (parsed.found) {
      apply(parsed.filters);
      return true;
    }

    setBusy(true);
    let applied = false;
    try {
      const result = await parseSearchWithAi(query);
      const filters = result.filters;
      if (filters.area || filters.layout || filters.minPrice || filters.maxPrice) {
        apply(filters);
        applied = true;
      }
    } catch {
      applied = false;
    }
    setBusy(false);

    if (!applied) {
      setHint(t("home.searchNotUnderstood"));
    }
    return applied;
  }

  function clearHint() {
    setHint("");
  }

  // apply: dùng khi khách chọn thẳng 1 gợi ý (đã có sẵn bộ lọc, không cần đọc câu)
  return { search: search, apply: apply, busy: busy, hint: hint, clearHint: clearHint };
}
