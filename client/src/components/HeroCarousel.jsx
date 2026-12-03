import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import HeroSearch from "./HeroSearch";
import BrandLogo from "./BrandLogo";
import { PauseIcon, PlayIcon } from "./Icons";
import { useRoomAreas } from "../hooks/useRoomAreas";

// Banner trang chủ: nền là slider nội dung thương hiệu tự trượt (tự viết, không dùng thư viện),
// ô tìm kiếm đứng yên ở lớp trên. Không dùng ảnh: nền gradient tông emerald + logo vẽ to làm hoạ tiết.
// - Tự trượt mỗi 4 giây, lặp vòng liền mạch: cuối dải có bản sao slide đầu, trượt tới bản sao xong thì
//   nhảy (không hiệu ứng) về slide đầu thật nên mắt không thấy giật ngược.
// - Vẫn trượt khi rê chuột lên banner. Chỉ dừng khi đang thao tác bên trong (vd gõ ô tìm kiếm, để khung gợi ý
//   không trượt đi giữa lúc gõ). Có nút tạm dừng và chấm chuyển slide
//   (nội dung tự chuyển động phải cho người dùng dừng được).
// - Luôn trượt ngang, kể cả máy bật "giảm chuyển động" (Windows tắt "Animation effects"): chủ web muốn
//   hiệu ứng trượt thống nhất trên mọi máy. Người cần dừng chuyển động có nút tạm dừng.
// - Chữ của slide vừa tới hiện lên mờ dần + trượt nhẹ từ dưới lên.

const AUTOPLAY_MS = 4000;
// Số khu vực tối đa ghi trong slide số liệu
const MAX_AREA_NAMES = 4;

export default function HeroCarousel() {
  const { t } = useTranslation();
  const areas = useRoomAreas();

  const [index, setIndex] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);
  // Đang gõ ô tìm kiếm trong banner (khi đó tạm dừng trượt)
  const [focusInside, setFocusInside] = useState(false);

  // ===== Danh sách slide =====
  // gradient: màu nền riêng từng slide, cùng tông emerald của thương hiệu
  const slides = [{ key: "brand", gradient: "from-emerald-700 to-emerald-500" }];

  // Slide số liệu thật (từ GET /api/rooms/areas): chỉ có khi đã tải xong
  let roomCount = 0;
  const areaNames = [];
  const sortedAreas = areas.slice().sort((a, b) => b.count - a.count);
  for (const item of sortedAreas) {
    roomCount = roomCount + item.count;
    if (areaNames.length < MAX_AREA_NAMES) {
      areaNames.push(item.area);
    }
  }
  if (roomCount > 0) {
    slides.push({ key: "stats", gradient: "from-teal-700 to-emerald-500" });
  }

  slides.push({ key: "free", gradient: "from-emerald-800 to-teal-600" });
  slides.push({ key: "clear", gradient: "from-teal-800 to-emerald-600" });
  slides.push({ key: "map", gradient: "from-emerald-700 to-teal-500" });
  const count = slides.length;

  // Số slide đổi (slide số liệu xuất hiện sau khi tải xong): chỉ số cũ vượt quá thì quay về đầu
  let current = index;
  if (current > count) {
    current = 0;
  }
  // Đang ở bản sao cuối dải thì chấm sáng là slide đầu
  let activeDot = current;
  if (current === count) {
    activeDot = 0;
  }

  let running = true;
  if (paused || focusInside || count < 2) {
    running = false;
  }

  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = setTimeout(() => {
      setAnimate(true);
      setIndex(current + 1);
    }, AUTOPLAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [running, current]);

  // Trượt tới bản sao slide đầu xong → nhảy về slide đầu thật, không hiệu ứng.
  // Bỏ qua sự kiện nổi bọt từ nút bên trong slide (hiệu ứng rê chuột cũng phát transitionend)
  function handleTransitionEnd(event) {
    if (event.target !== event.currentTarget || event.propertyName !== "transform") {
      return;
    }
    if (current === count) {
      setAnimate(false);
      setIndex(0);
    }
  }

  function handleGoTo(target) {
    setAnimate(true);
    setIndex(target);
  }

  function handleTogglePause() {
    setPaused(!paused);
  }

  // Chỉ dừng khi con trỏ nằm trong ô nhập tìm kiếm. Bấm chấm chuyển slide / nút khác thì vẫn trượt tiếp
  // (nếu tính cả nút, bấm 1 chấm xong slider sẽ đứng luôn cho tới khi bấm ra ngoài)
  function handleFocus(event) {
    if (event.target.tagName === "INPUT") {
      setFocusInside(true);
    }
  }

  function handleBlur(event) {
    const next = event.relatedTarget;
    if (!next || next.tagName !== "INPUT" || !event.currentTarget.contains(next)) {
      setFocusInside(false);
    }
  }

  // ===== Nội dung từng slide =====
  const titleClass = "mt-2 max-w-2xl text-3xl font-bold sm:text-4xl lg:text-5xl";
  const eyebrowClass = "text-sm uppercase tracking-widest text-emerald-100";
  const textClass = "mt-3 max-w-xl text-base text-emerald-50 sm:text-lg";
  const ctaClass =
    "mt-5 inline-flex items-center rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/25";

  function renderContent(slide, position) {
    if (slide.key === "brand") {
      // Chỉ slide giới thiệu gốc mới là <h1> (bản sao cuối dải dùng <p>) để trang có đúng 1 thẻ h1
      let title = <p className={titleClass}>{t("home.heroTitle")}</p>;
      if (position === 0) {
        title = <h1 className={titleClass}>{t("home.heroTitle")}</h1>;
      }
      return (
        <>
          <p className={eyebrowClass}>{t("home.tagline")}</p>
          {title}
          <p className={textClass}>{t("hero.brandText")}</p>
        </>
      );
    }

    if (slide.key === "stats") {
      return (
        <>
          <p className={eyebrowClass}>{t("hero.statsEyebrow")}</p>
          <p className={titleClass}>{t("hero.statsTitle", { count: roomCount })}</p>
          <p className={textClass}>{t("hero.statsText", { areas: areaNames.join(", ") })}</p>
        </>
      );
    }

    if (slide.key === "map") {
      return (
        <>
          <p className={eyebrowClass}>{t("hero.mapEyebrow")}</p>
          <p className={titleClass}>{t("hero.mapTitle")}</p>
          <p className={textClass}>{t("hero.mapText")}</p>
          <Link to="/map" className={ctaClass}>
            {t("hero.mapCta")}
          </Link>
        </>
      );
    }

    // "free" và "clear": chữ lấy từ hero.<key>Eyebrow / <key>Title / <key>Text
    return (
      <>
        <p className={eyebrowClass}>{t("hero." + slide.key + "Eyebrow")}</p>
        <p className={titleClass}>{t("hero." + slide.key + "Title")}</p>
        <p className={textClass}>{t("hero." + slide.key + "Text")}</p>
      </>
    );
  }

  function renderSlide(slide, position) {
    // Chỉ slide đang hiện mới cho bấm / đọc (inert: trình đọc màn hình và phím Tab bỏ qua slide ẩn)
    // Bản sao cuối dải và slide đầu tính là cùng 1 slide: lúc nhảy từ bản sao về slide đầu,
    // chữ của slide đầu đã hiện sẵn nên không bị nháy lại
    const isActive = position % count === activeDot;

    const slideClass = "relative h-full w-full shrink-0 overflow-hidden bg-linear-to-br " + slide.gradient;

    // Chữ của slide vừa tới: mờ dần + trượt nhẹ từ dưới lên, trễ 0,2 giây cho khớp nhịp trượt ngang
    let contentClass = "relative px-6 pt-10 transition duration-700 ease-out sm:px-10 sm:pt-14";
    if (isActive) {
      contentClass = contentClass + " translate-y-0 opacity-100 delay-200";
    } else {
      contentClass = contentClass + " translate-y-6 opacity-0";
    }

    return (
      <div
        key={slide.key + "-" + position}
        className={slideClass}
        inert={!isActive}
        aria-roledescription="slide"
        aria-label={t("hero.slideOf", { number: (position % count) + 1, total: count })}
      >
        {/* Hoạ tiết: logo + chữ SaiGon Stay vẽ to, mờ, bên phải (trang trí nên aria-hidden).
            Chỉ hiện từ lg: màn nhỏ hơn tiêu đề slide chiếm gần hết chiều ngang, hiện thêm sẽ đè chữ */}
        <div
          className="pointer-events-none absolute right-12 top-1/2 hidden -translate-y-1/2 flex-col items-center text-white opacity-15 lg:flex xl:right-20"
          aria-hidden="true"
        >
          <BrandLogo className="h-56 w-56 xl:h-64 xl:w-64" />
          <span className="mt-3 text-5xl font-bold tracking-tight xl:text-6xl">SaiGon Stay</span>
          <span className="mt-2 text-sm uppercase tracking-[0.35em]">{t("app.slogan")}</span>
        </div>
        <div className={contentClass}>{renderContent(slide, position)}</div>
      </div>
    );
  }

  // Dải slide + bản sao slide đầu ở cuối (để lặp vòng liền mạch)
  const trackItems = [];
  for (let i = 0; i < slides.length; i++) {
    trackItems.push(renderSlide(slides[i], i));
  }
  if (count > 1) {
    trackItems.push(renderSlide(slides[0], count));
  }

  let trackClass = "flex h-full";
  if (animate) {
    trackClass = trackClass + " transition-transform duration-700 ease-in-out";
  }
  // motion-reduce:transition-none của Tailwind KHÔNG dùng ở đây: luôn trượt (xem ghi chú đầu file)
  const track = (
    <div
      className={trackClass}
      style={{ transform: "translateX(-" + current * 100 + "%)" }}
      onTransitionEnd={handleTransitionEnd}
    >
      {trackItems}
    </div>
  );

  // ===== Nút điều khiển: chấm chuyển slide + tạm dừng =====
  let controls = null;
  if (count > 1) {
    let pauseLabel = t("hero.pause");
    let pauseIcon = <PauseIcon className="h-4 w-4" />;
    if (paused) {
      pauseLabel = t("hero.play");
      pauseIcon = <PlayIcon className="h-4 w-4" />;
    }

    controls = (
      <div className="absolute right-4 top-4 z-10 flex items-center gap-2 rounded-full bg-black/20 px-2 py-1">
        {slides.map((slide, position) => {
          let dotClass = "h-2 rounded-full transition-all";
          if (position === activeDot) {
            dotClass = dotClass + " w-5 bg-white";
          } else {
            dotClass = dotClass + " w-2 bg-white/50 hover:bg-white/80";
          }
          return (
            <button
              key={slide.key}
              type="button"
              onClick={() => handleGoTo(position)}
              className={dotClass}
              aria-label={t("hero.goTo", { number: position + 1 })}
              aria-current={position === activeDot}
            />
          );
        })}
        <button
          type="button"
          onClick={handleTogglePause}
          className="ml-1 flex h-7 w-7 items-center justify-center rounded-full text-white hover:bg-white/20"
          aria-label={pauseLabel}
          title={pauseLabel}
        >
          {pauseIcon}
        </button>
      </div>
    );
  }

  return (
    <section
      className="relative h-120 text-white sm:h-110"
      aria-roledescription="carousel"
      aria-label={t("hero.label")}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      {/* Lớp slide: overflow-hidden chỉ ở lớp này, để khung gợi ý của ô tìm kiếm không bị cắt */}
      <div className="absolute inset-0 overflow-hidden rounded-3xl bg-emerald-700">
        {track}
      </div>

      {controls}

      {/* Ô tìm kiếm đứng yên ở đáy banner */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-6 pb-6 sm:px-10 sm:pb-8">
        <HeroSearch />
      </div>
    </section>
  );
}
