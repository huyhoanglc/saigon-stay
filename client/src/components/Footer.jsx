import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import Container from "./Container";

// Chân trang: link tới các trang Giới thiệu / Liên hệ / Chính sách bảo mật.
// Khách và AI agent thường tìm các trang này để biết website có đáng tin không.
export default function Footer() {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  const linkClass =
    "text-slate-500 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400";

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800">
      <Container className="flex flex-col items-center gap-3 py-6 text-sm sm:flex-row sm:justify-between">
        <p className="text-slate-500 dark:text-slate-400">{t("footer.copyright", { year: year })}</p>
        <nav aria-label={t("footer.links")} className="flex flex-wrap justify-center gap-x-5 gap-y-2">
          <Link to="/about" className={linkClass}>
            {t("footer.about")}
          </Link>
          <Link to="/contact" className={linkClass}>
            {t("footer.contact")}
          </Link>
          <Link to="/privacy" className={linkClass}>
            {t("footer.privacy")}
          </Link>
          <Link to="/docs" className={linkClass}>
            {t("footer.api")}
          </Link>
        </nav>
      </Container>
    </footer>
  );
}
