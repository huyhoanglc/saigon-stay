import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useFavorites } from "../../context/FavoritesContext";
import { HeartIcon, BuildingIcon } from "../Icons";
import { formatPrice, formatDate } from "../../utils/format";
import StaffRoomNote from "../StaffRoomNote";
import { sameRoomCodes } from "../../utils/roomGroups";

// Ảnh Cloudinary bản nhỏ (ảnh thu nhỏ trong danh sách không cần ảnh gốc vài MB)
function thumbnail(url) {
  const marker = "/image/upload/";
  if (url.indexOf("res.cloudinary.com") === -1 || url.indexOf(marker) === -1) {
    return url;
  }
  return url.replace(marker, marker + "w_320,h_240,c_fill,q_auto,f_auto/");
}

// 1 dòng phòng gọn cho trang bản đồ: ảnh nhỏ bên trái, thông tin bên phải.
// Rê chuột vào thì báo cho trang biết để làm sáng ghim tuyến đường của phòng này.
// staffInfo: thông tin nội bộ (chỉ nhân viên có). Khách không truyền.
export default function MapRoomItem({ room, highlighted, onHover, staffInfo }) {
  const { t, i18n } = useTranslation();
  const { isFavorite, toggleFavorite } = useFavorites();
  const building = room.building;

  // Thẻ gộp nhiều căn giống nhau: tiêu đề không ghi mã 1 căn, các mã ghi ở dòng riêng bên dưới
  const groupCodes = sameRoomCodes(room);
  let title = room.title;
  if (!title) {
    if (groupCodes.length > 0) {
      title = building.name;
    } else {
      title = building.name + " · " + room.code;
    }
  }
  let groupLine = null;
  if (groupCodes.length > 0) {
    groupLine = (
      <p className="truncate text-xs font-medium text-emerald-700 dark:text-emerald-400">
        {t("room.sameRooms", { count: groupCodes.length, codes: groupCodes.join(", ") })}
      </p>
    );
  }

  // Dòng "1 phòng ngủ · 30 m²"
  const metaParts = [];
  if (room.layout) {
    metaParts.push(t("layout." + room.layout));
  }
  if (room.size) {
    metaParts.push(room.size + " m²");
  }

  // Tên tòa nhập từ Excel thường đã là "Tên đường, Khu vực" (vd "Lê Văn Sỹ, Quận 3"),
  // khi đó không ghi lại tên đường ở dòng dưới nữa cho khỏi lặp.
  const street = building.address.street;
  const titleHasStreet = title.startsWith(street);
  let houseNumber = "";
  if (staffInfo && staffInfo.houseNumber) {
    houseNumber = staffInfo.houseNumber;
  }

  // Nhân viên: số nhà ghép thẳng vào đầu tiêu đề ("413/8 Lê Văn Sỹ, Quận 3 · P103"), tô vàng để biết là thông tin nội bộ
  let housePrefix = null;
  if (houseNumber !== "" && titleHasStreet) {
    housePrefix = <span className="text-amber-700 dark:text-amber-400">{houseNumber} </span>;
  }

  // Dòng địa chỉ bên dưới: chỉ còn phần tiêu đề chưa có (phường, hoặc đường nếu tên tòa không chứa đường)
  const addressParts = [];
  let addressClass = "mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400";
  if (!titleHasStreet) {
    if (houseNumber !== "") {
      addressParts.push(houseNumber + " " + street);
      addressClass = "mt-0.5 truncate text-xs font-semibold text-amber-700 dark:text-amber-400";
    } else {
      addressParts.push(street);
    }
  }
  if (building.address.ward) {
    addressParts.push(building.address.ward);
  }
  let addressLine = null;
  if (addressParts.length > 0) {
    addressLine = <p className={addressClass}>{addressParts.join(", ")}</p>;
  }

  let statusText = t("room.moveInNow");
  let statusClass = "text-emerald-700 dark:text-emerald-400";
  if (room.status === "upcoming") {
    statusText = t("room.availableFrom", { date: formatDate(room.availableFrom, i18n.language) });
    statusClass = "text-amber-600 dark:text-amber-400";
  }

  let photo = (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
      <BuildingIcon className="h-8 w-8" />
    </div>
  );
  if (room.images && room.images.length > 0) {
    photo = (
      <img src={thumbnail(room.images[0])} alt={title} loading="lazy" className="h-full w-full object-cover" />
    );
  }

  let hotBadge = null;
  if (room.isHot) {
    hotBadge = (
      <span className="absolute left-1.5 top-1.5 rounded bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
        {t("room.hot")}
      </span>
    );
  }

  const saved = isFavorite(room._id);
  let heartLabel = t("favorites.add");
  let heartClass = "text-slate-400 hover:text-rose-500 dark:text-slate-500";
  if (saved) {
    heartLabel = t("favorites.remove");
    heartClass = "text-rose-500";
  }

  function handleToggleFavorite() {
    toggleFavorite(room);
  }

  let cardClass =
    "group relative flex gap-3 rounded-2xl border bg-white p-2.5 transition hover:shadow-md dark:bg-slate-900";
  if (highlighted) {
    cardClass = cardClass + " border-emerald-500 shadow-md dark:border-emerald-500";
  } else {
    cardClass = cardClass + " border-slate-200 dark:border-slate-800";
  }

  return (
    <article className={cardClass} onMouseEnter={() => onHover(room)} onMouseLeave={() => onHover(null)}>
      <Link to={"/rooms/" + room._id} className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl sm:h-28 sm:w-36">
        {photo}
        {hotBadge}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        <Link to={"/rooms/" + room._id} className="min-w-0">
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{metaParts.join(" · ")}</p>
          <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-400">
            {housePrefix}
            {title}
          </h3>
          {addressLine}
          {groupLine}
        </Link>
        <div className="mt-1.5">
          <StaffRoomNote info={staffInfo} street={building.address.street} hideAddress={true} />
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
          <div className="min-w-0">
            <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
              {formatPrice(room.price, i18n.language)}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400"> {t("room.perMonth")}</span>
            </p>
            <p className={"truncate text-xs font-medium " + statusClass}>{statusText}</p>
          </div>
          <button
            type="button"
            onClick={handleToggleFavorite}
            aria-label={heartLabel}
            title={heartLabel}
            className={"rounded-full p-1.5 transition " + heartClass}
          >
            <HeartIcon className="h-5 w-5" filled={saved} />
          </button>
        </div>
      </div>
    </article>
  );
}
