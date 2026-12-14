import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useSearchParams } from "react-router";
import { useRooms } from "../hooks/useRooms";
import { useStaffRoomInfo } from "../hooks/useStaffRoomInfo";
import Container from "../components/Container";
import RoomSection from "../components/RoomSection";
import RoomFilters from "../components/RoomFilters";
import RoomCard from "../components/RoomCard";
import RoomCardSkeleton from "../components/RoomCardSkeleton";
import Pagination from "../components/Pagination";
import HeroCarousel from "../components/HeroCarousel";
import { DEFAULT_FILTERS, filtersFromSearchParams, filtersToSearchParams } from "../utils/homeFilters";
import { FireIcon, SparklesIcon, ClockIcon } from "../components/Icons";

const PAGE_SIZE = 8;

function scrollToList() {
  const section = document.getElementById("all-rooms");
  if (section) {
    section.scrollIntoView({ behavior: "smooth" });
  }
}

const GRID_CLASS =
  "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5";

export default function HomePage() {
  const { t } = useTranslation();
  // Bộ lọc và số trang nằm trên URL (utils/homeFilters.js): gửi link được, bấm Back không mất bộ lọc
  const [searchParams, setSearchParams] = useSearchParams();
  const current = filtersFromSearchParams(searchParams);
  const filters = current.filters;
  const page = current.page;

  const { rooms, total, totalPages, loading, error } = useRooms({
    area: filters.area,
    layout: filters.layout,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    sort: filters.sort,
    page: page,
    limit: PAGE_SIZE,
    grouped: true,
  });
  // Nhân viên: số nhà + hoa hồng trên từng thẻ (khách thì luôn rỗng)
  const staffInfo = useStaffRoomInfo(rooms);

  // Ô tìm nhanh (banner hoặc header, hooks/useQuickSearch.js) chuyển tới đây kèm state.scrollToList
  // → cuộn xuống danh sách. Phụ thuộc location.key (mỗi lần chuyển trang 1 key mới) để tìm lại cũng cuộn.
  const location = useLocation();
  let shouldScroll = false;
  if (location.state && location.state.scrollToList) {
    shouldScroll = true;
  }
  useEffect(() => {
    if (shouldScroll) {
      scrollToList();
    }
  }, [location.key, shouldScroll]);

  // Đổi bộ lọc thì về trang 1
  function handleFiltersChange(newFilters) {
    setSearchParams(filtersToSearchParams(newFilters, 1));
  }

  function handlePageChange(newPage) {
    setSearchParams(filtersToSearchParams(filters, newPage));
    scrollToList();
  }


  // ===== Phần "Tất cả căn hộ" =====
  let listContent;

  if (loading) {
    const skeletons = [];
    for (let i = 0; i < PAGE_SIZE; i++) {
      skeletons.push(<RoomCardSkeleton key={i} />);
    }
    listContent = <div className={GRID_CLASS}>{skeletons}</div>;
  } else if (error) {
    listContent = <p className="text-red-600">{t("errors." + error.code)}</p>;
  } else if (rooms.length === 0) {
    listContent = (
      <p className="rounded-2xl border border-dashed border-slate-300 py-16 text-center text-slate-500 dark:border-slate-700">
        {t("rooms.empty")}
      </p>
    );
  } else {
    listContent = (
      <div className={GRID_CLASS}>
        {rooms.map((room) => (
          <RoomCard key={room._id} room={room} staffInfo={staffInfo[room._id]} />
        ))}
      </div>
    );
  }

  let countText = null;
  if (!loading && !error) {
    countText = (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {t("rooms.count", { count: total })}
      </p>
    );
  }

  return (
    <Container className="space-y-14 py-8">
      {/* Banner: slider ảnh phòng + ô tìm kiếm đứng yên */}
      <HeroCarousel />

      {/* Slider */}
      <RoomSection
        title={t("home.hot")}
        icon={<FireIcon className="h-6 w-6 text-orange-500" />}
        params={{ hot: true, limit: 10, grouped: true }}
      />
      <RoomSection
        title={t("home.newOpening")}
        icon={<SparklesIcon className="h-6 w-6 text-sky-500" />}
        params={{ newOpening: true, limit: 10, grouped: true }}
      />
      <RoomSection
        title={t("home.latest")}
        icon={<ClockIcon className="h-6 w-6 text-emerald-600" />}
        params={{ sort: "newest", limit: 10, grouped: true }}
      />

      {/* Tất cả căn hộ */}
      <section id="all-rooms" className="scroll-mt-20 space-y-5">
        <h2 className="text-xl font-bold sm:text-2xl">{t("home.all")}</h2>

        <RoomFilters
          filters={filters}
          onChange={handleFiltersChange}
          defaults={DEFAULT_FILTERS}
        />

        {countText}
        {listContent}

        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={handlePageChange}
        />
      </section>
    </Container>
  );
}
