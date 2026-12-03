import { useTranslation } from "react-i18next";
import Container from "./Container";

// Khung chung cho các trang chữ: Giới thiệu, Liên hệ, Chính sách bảo mật.
// Nội dung nằm trong bản dịch <group>.title, <group>.intro, <group>.updated (nếu có)
// và <group>.sections.<mục> (title + items là danh sách gạch đầu dòng).
// HTML dựng sẵn cho AI crawler (client/seo/pages.js) đọc cùng các key này, nên chỉ cần sửa 1 chỗ.
export default function InfoArticle({ group, sections }) {
  const { t, i18n } = useTranslation();

  let updated = null;
  if (i18n.exists(group + ".updated")) {
    updated = (
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t(group + ".updated")}</p>
    );
  }

  return (
    <Container className="py-8">
      <article className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-50">
          {t(group + ".title")}
        </h1>
        {updated}
        <p className="mt-6 text-slate-700 dark:text-slate-300">{t(group + ".intro")}</p>

        {sections.map((key) => {
          // returnObjects: lấy nguyên mảng các dòng trong bản dịch
          const items = t(group + ".sections." + key + ".items", { returnObjects: true });
          let list = null;
          if (Array.isArray(items)) {
            list = (
              <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          }

          return (
            <section key={key} className="mt-8">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {t(group + ".sections." + key + ".title")}
              </h2>
              {list}
            </section>
          );
        })}
      </article>
    </Container>
  );
}
