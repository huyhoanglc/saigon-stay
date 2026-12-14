import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import Container from "./Container";
import BrandLogo from "./BrandLogo";
import { MapPinIcon } from "./Icons";

// Chân trang: thương hiệu + 2 cột link (Khám phá / Về SaiGon Stay) + dòng bản quyền.
// Các trang Giới thiệu, Liên hệ, Chính sách là chỗ khách và AI agent tìm để biết website có đáng tin không.
// (Tài liệu API /docs không để ở đây: chỉ dành cho lập trình viên / AI agent, đã có link trong
// HTML dựng sẵn của trang chủ, llms.txt và /.well-known/api-catalog.)
export default function Footer() {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  const columns = [
    {
      key: "explore",
      title: t("footer.explore"),
      links: [
        { to: "/", label: t("nav.rooms") },
        { to: "/map", label: t("nav.map") },
        { to: "/favorites", label: t("nav.favorites") },
        // Tạm ẩn "Tuyển dụng" (trang chưa có nội dung). Làm xong thì thêm lại:
        // { to: "/jobs", label: t("nav.jobs") },
      ],
    },
    {
      key: "company",
      title: t("footer.company"),
      links: [
        { to: "/about", label: t("footer.about") },
        { to: "/contact", label: t("footer.contact") },
        { to: "/privacy", label: t("footer.privacy") },
        { to: "/delete-account", label: t("footer.deleteAccount") },
      ],
    },
  ];

  const linkClass =
    "text-sm text-slate-600 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400";

  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]">
        {/* Thương hiệu */}
        <div className="sm:col-span-2 lg:col-span-1 lg:pr-8">
          <Link to="/" className="inline-flex items-center gap-2 leading-tight">
            <BrandLogo className="h-9 w-9 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              <span className="block text-lg font-bold text-emerald-700 dark:text-emerald-400">
                SaiGon Stay
              </span>
              <span className="block text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400">
                {t("app.slogan")}
              </span>
            </span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {t("footer.description")}
          </p>
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
            <MapPinIcon className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {t("footer.city")}
          </p>
        </div>

        {/* Các cột link */}
        {columns.map((column) => (
          <nav key={column.key} aria-label={column.title}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {column.title}
            </h2>
            <ul className="mt-4 space-y-3">
              {column.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>

      {/* Dòng bản quyền. Chừa chỗ (dưới trên điện thoại, bên phải trên máy tính) để nút nổi không che chữ */}
      <div className="border-t border-slate-200 dark:border-slate-800">
        <Container className="flex flex-col gap-1 pb-24 pt-5 text-xs text-slate-500 sm:flex-row sm:justify-between sm:pb-5 sm:pr-24 lg:pr-24 dark:text-slate-400">
          <p>{t("footer.copyright", { year: year })}</p>
          <p>{t("footer.tagline")}</p>
        </Container>
      </div>
    </footer>
  );
}
