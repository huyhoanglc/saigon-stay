import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useTheme } from "../context/ThemeContext";
import { useFavorites } from "../context/FavoritesContext";
import { useAuth } from "../hooks/useAuth";
import LanguageSwitcher from "./LanguageSwitcher";
import {
  HeartIcon,
  SunIcon,
  MoonIcon,
  MenuIcon,
  CloseIcon,
  LogOutIcon,
  DashboardIcon,
  SearchIcon,
} from "./Icons";
import HeaderSearch from "./HeaderSearch";
import Avatar from "./Avatar";
import UserMenu from "./UserMenu";
import ConfirmDialog from "./ConfirmDialog";
import { useConfirm } from "../hooks/useConfirm";
import { ADMIN_SITE_URL } from "../utils/sites";
import { canUseAdminSite } from "../utils/roles";
import BrandLogo from "./BrandLogo";

export default function Header() {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const { count } = useFavorites();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  // Thanh tìm kiếm thả xuống dưới header (màn hẹp hơn 1760px, nơi không đủ chỗ đặt ô cố định bên phải)
  const [searchOpen, setSearchOpen] = useState(false);
  // Đang gõ ô tìm kiếm cố định bên phải (màn ≥ 1760px): làm mờ phần còn lại của header để tập trung vào ô
  const [searchFocused, setSearchFocused] = useState(false);
  const { askConfirm, dialogProps } = useConfirm();

  // Dùng chung cho menu dropdown (máy tính) và menu hamburger (điện thoại)
  function handleLogout() {
    setMenuOpen(false);
    askConfirm({
      title: t("auth.logoutTitle"),
      message: t("auth.logoutMessage"),
      confirmLabel: t("auth.logout"),
      tone: "neutral",
      action: async () => {
        await logout();
        navigate("/");
      },
    });
  }

  const navItems = [
    { to: "/", label: t("nav.rooms"), end: true },
    { to: "/map", label: t("nav.map"), end: false },
    { to: "/favorites", label: t("nav.favorites"), end: false },
    // Tạm ẩn "Tuyển dụng" (trang chưa có nội dung). Làm xong thì thêm lại:
    // { to: "/jobs", label: t("nav.jobs"), end: false },
  ];

  function handleToggleMenu() {
    setMenuOpen(!menuOpen);
    setSearchOpen(false);
  }

  function handleToggleSearch() {
    setSearchOpen(!searchOpen);
    setMenuOpen(false);
  }

  function handleCloseSearch() {
    setSearchOpen(false);
  }

  function handleSearchFocus() {
    setSearchFocused(true);
  }

  // Focus chuyển sang phần tử khác vẫn nằm trong ô tìm kiếm thì vẫn tính là đang gõ
  function handleSearchBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setSearchFocused(false);
    }
  }

  // Nhấn Esc trong thanh tìm kiếm thả xuống thì đóng lại
  function handleSearchKeyDown(event) {
    if (event.key === "Escape") {
      setSearchOpen(false);
    }
  }

  function handleCloseMenu() {
    setMenuOpen(false);
  }

  function getNavClass({ isActive }) {
    const baseClass = "rounded-lg px-4 py-2 text-sm font-medium transition";

    if (isActive) {
      return (
        baseClass +
        " bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
      );
    }
    return (
      baseClass +
      " text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
    );
  }

  function getMobileNavClass({ isActive }) {
    const baseClass = "block rounded-lg px-4 py-3 text-sm font-medium";

    if (isActive) {
      return (
        baseClass +
        " bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
      );
    }
    return (
      baseClass +
      " text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
    );
  }

  const iconButtonClass =
    "relative flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800";

  let themeIcon;
  let themeLabel;
  if (theme === "dark") {
    themeIcon = <SunIcon className="h-5 w-5" />;
    themeLabel = t("theme.light");
  } else {
    themeIcon = <MoonIcon className="h-5 w-5" />;
    themeLabel = t("theme.dark");
  }

  let countBadge = null;
  if (count > 0) {
    let countText = String(count);
    if (count > 99) {
      countText = "99+";
    }
    countBadge = (
      <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white">
        {countText}
      </span>
    );
  }

  let menuIcon;
  if (menuOpen) {
    menuIcon = <CloseIcon className="h-5 w-5" />;
  } else {
    menuIcon = <MenuIcon className="h-5 w-5" />;
  }

  // Phần tài khoản: chưa đăng nhập thì hiện nút Đăng nhập / Đăng ký.
  // Đã đăng nhập: máy tính dùng menu dropdown (UserMenu),
  // điện thoại thì các mục nằm trong menu hamburger.
  let desktopAccount;
  let mobileAccount;

  if (user) {
    let mobileAdminLink = null;
    if (canUseAdminSite(user.role)) {
      mobileAdminLink = (
        <a
          href={ADMIN_SITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleCloseMenu}
          className="flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-900/30"
        >
          <DashboardIcon className="h-4 w-4" />
          {t("auth.admin")}
        </a>
      );
    }

    desktopAccount = <UserMenu onLogout={handleLogout} />;

    mobileAccount = (
      <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800 sm:hidden">
        <Link
          to="/profile"
          onClick={handleCloseMenu}
          className="flex items-center gap-3 rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Avatar src={user.avatar} name={user.name} className="h-8 w-8 text-sm" />
          <span className="min-w-0">
            <span className="block truncate">{user.name}</span>
            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
              {t("profile.title")}
            </span>
          </span>
        </Link>
        {mobileAdminLink}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <LogOutIcon className="h-4 w-4" />
          {t("auth.logout")}
        </button>
      </div>
    );
  } else {
    desktopAccount = (
      <>
        <Link
          to="/login"
          className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 sm:inline-block"
        >
          {t("nav.login")}
        </Link>

        <Link
          to="/register"
          className="hidden rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 sm:inline-block"
        >
          {t("nav.register")}
        </Link>
      </>
    );

    mobileAccount = (
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 dark:border-slate-800 sm:hidden">
        <Link
          to="/login"
          onClick={handleCloseMenu}
          className="rounded-lg border border-slate-300 px-4 py-2 text-center text-sm font-medium dark:border-slate-700"
        >
          {t("nav.login")}
        </Link>
        <Link
          to="/register"
          onClick={handleCloseMenu}
          className="rounded-lg bg-slate-900 px-4 py-2 text-center text-sm font-medium text-white dark:bg-emerald-600"
        >
          {t("nav.register")}
        </Link>
      </div>
    );
  }

  let mobileMenu = null;
  if (menuOpen) {
    mobileMenu = (
      <div className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={handleCloseMenu}
              className={getMobileNavClass}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800 sm:hidden">
          <span className="px-4 text-sm font-medium text-slate-700 dark:text-slate-200">{t("language.label")}</span>
          <LanguageSwitcher />
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="mt-1 flex w-full items-center justify-between rounded-lg px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 sm:hidden"
        >
          {themeLabel}
          {themeIcon}
        </button>

        {mobileAccount}
      </div>
    );
  }

  let searchRow = null;
  if (searchOpen) {
    searchRow = (
      <div
        onKeyDown={handleSearchKeyDown}
        className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6 min-[1760px]:hidden"
      >
        <HeaderSearch autoFocus={true} onDone={handleCloseSearch} />
      </div>
    );
  }

  // Đang gõ ô tìm kiếm thì logo, menu và các nút khác mờ đi (vẫn bấm được: bấm vào là ô mất focus, sáng lại)
  let dimClass = " transition-opacity duration-300";
  if (searchFocused) {
    dimClass = dimClass + " opacity-30";
  }

  let searchButtonClass = iconButtonClass + " min-[1760px]:hidden";
  if (searchOpen) {
    searchButtonClass = searchButtonClass + " bg-slate-100 dark:bg-slate-800";
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex h-16 items-center gap-4 px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-10">
        <Link
          to="/"
          onClick={handleCloseMenu}
          className={"flex shrink-0 items-center gap-2 leading-tight lg:justify-self-start" + dimClass}
        >
          <BrandLogo className="h-9 w-9 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            <span className="block text-lg font-bold text-emerald-700 dark:text-emerald-400">
              SaiGon Stay
            </span>
            <span className="hidden text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400 sm:block">
              {t("app.slogan")}
            </span>
          </span>
        </Link>

        <nav className={"hidden items-center gap-1 lg:flex" + dimClass}>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={getNavClass}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2 lg:ml-0 lg:justify-self-end">
          {/* Màn rất rộng (≥ 1760px): ô tìm kiếm luôn hiện ở đầu nhóm nút bên phải.
              Hẹp hơn thì nhóm bên phải không đủ chỗ (sẽ lấn menu giữa) nên dùng nút kính lúp */}
          {/* Bấm vào ô (focus) thì ô giãn rộng sang trái, nổi lên trên menu giữa (absolute) thay vì đẩy
              các nút khác: khung giữ chỗ luôn rộng 224px nên header không bị xô lệch. Bấm ra ngoài thì thu lại */}
          <div
            className="relative mr-2 hidden h-10 w-56 min-[1760px]:block"
            onFocus={handleSearchFocus}
            onBlur={handleSearchBlur}
          >
            <div className="absolute right-0 top-0 z-40 w-56 transition-[width] duration-300 ease-out focus-within:w-[28rem]">
              <HeaderSearch />
            </div>
          </div>

          {/* Các nút còn lại: bọc chung để cùng mờ đi khi đang gõ ô tìm kiếm */}
          <div className={"flex items-center gap-1 sm:gap-2" + dimClass}>
            {/* Màn < sm: đổi ngôn ngữ nằm trong menu, nhường chỗ cho nút tìm kiếm */}
            <div className="hidden sm:block">
              <LanguageSwitcher />
            </div>

            <button
              type="button"
              onClick={handleToggleSearch}
              className={searchButtonClass}
              aria-label={t("home.searchLabel")}
              aria-expanded={searchOpen}
              title={t("home.searchLabel")}
            >
              <SearchIcon className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="relative hidden h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 sm:flex"
              aria-label={themeLabel}
              title={themeLabel}
            >
              {themeIcon}
            </button>

            <Link
              to="/favorites"
              onClick={handleCloseMenu}
              className={iconButtonClass}
              aria-label={t("nav.favorites")}
              title={t("nav.favorites")}
            >
              <HeartIcon className="h-5 w-5" />
              {countBadge}
            </Link>

            {desktopAccount}

            <button
              type="button"
              onClick={handleToggleMenu}
              className={iconButtonClass + " lg:hidden"}
              aria-label={t("nav.menu")}
            >
              {menuIcon}
            </button>
          </div>
        </div>
      </div>

      {searchRow}
      {mobileMenu}
      <ConfirmDialog {...dialogProps} />
    </header>
  );
}
