import { useTranslation } from "react-i18next";
import QuickSearchBox from "./QuickSearchBox";
import { useQuickSearch } from "../hooks/useQuickSearch";

// Ô tìm nhanh trên banner trang chủ (bản lớn) + vài câu mẫu bấm thử.
// Ô nhập và khung gợi ý dùng chung với header: QuickSearchBox.jsx
export default function HeroSearch() {
  const { t } = useTranslation();
  const { search } = useQuickSearch();

  // Bấm 1 câu mẫu thì tìm luôn (câu mẫu luôn đọc được bằng quy tắc, có test kiểm tra)
  function handleExample(example) {
    search(example);
  }

  const examples = t("home.searchExamples", { returnObjects: true });
  let exampleList = null;
  if (Array.isArray(examples)) {
    exampleList = (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-emerald-100">{t("home.searchTry")}</span>
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => handleExample(example)}
            className="rounded-full bg-white/15 px-3 py-1 text-white transition hover:bg-white/25"
          >
            {example}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <QuickSearchBox variant="hero" />
      {exampleList}
    </div>
  );
}
