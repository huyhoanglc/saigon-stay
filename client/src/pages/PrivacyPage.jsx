import { useTranslation } from "react-i18next";
import Container from "../components/Container";

// Thứ tự các mục trong trang. Nội dung từng mục nằm trong bản dịch privacy.sections.<mục>
// (title + items là danh sách gạch đầu dòng).
const SECTIONS = ["collect", "use", "share", "storage", "rights", "contact"];

// Trang Chính sách bảo mật: Google yêu cầu khi web có "Đăng nhập bằng Google",
// và người dùng cũng nên biết web lưu những gì về mình.
export default function PrivacyPage() {
  const { t } = useTranslation();

  return (
    <Container className="py-8">
      <article className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-50">
          {t("privacy.title")}
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("privacy.updated")}</p>
        <p className="mt-6 text-slate-700 dark:text-slate-300">{t("privacy.intro")}</p>

        {SECTIONS.map((key) => {
          // returnObjects: lấy nguyên mảng các dòng trong bản dịch
          const items = t("privacy.sections." + key + ".items", { returnObjects: true });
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
                {t("privacy.sections." + key + ".title")}
              </h2>
              {list}
            </section>
          );
        })}
      </article>
    </Container>
  );
}
