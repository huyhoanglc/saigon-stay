import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useAdminRooms } from "../hooks/useAdminRooms";
import { StateMessage } from "./AdminUI";
import { thClass, tdClass, rowClass, iconButtonClass } from "./adminStyles";
import Pagination from "./Pagination";
import { PencilIcon, PlusIcon } from "./Icons";
import { formatPrice, layoutLabel } from "../utils/format";

// Màu chữ cho từng trạng thái phòng, để nhìn lướt là biết phòng nào còn trống
const STATUS_CLASSES = {
  available: "text-emerald-700 dark:text-emerald-400",
  upcoming: "text-sky-600 dark:text-sky-400",
  rented: "text-slate-500 dark:text-slate-400",
  hidden: "text-slate-400 dark:text-slate-500",
};

// Danh sách phòng của 1 tòa, hiện ở trang sửa tòa nhà.
// Admin vào tòa nào là thấy ngay các phòng của tòa đó, bấm vào phòng để sửa.
export default function BuildingRoomsSection({ buildingId }) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);

  const { rooms, total, totalPages, loading, error } = useAdminRooms({
    building: buildingId,
    status: "",
    q: "",
    hot: false,
    page: page,
    reloadKey: 0,
  });

  let content;
  if (loading) {
    content = <StateMessage>{t("common.loading")}</StateMessage>;
  } else if (error) {
    content = <StateMessage isError>{t("errors." + error.code)}</StateMessage>;
  } else if (rooms.length === 0) {
    content = <StateMessage>{t("admin.buildings.noRooms")}</StateMessage>;
  } else {
    content = (
      <>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr>
                <th className={thClass}>{t("admin.rooms.code")}</th>
                <th className={thClass}>{t("admin.rooms.layout")}</th>
                <th className={thClass}>{t("admin.rooms.price")}</th>
                <th className={thClass}>{t("admin.rooms.status")}</th>
                <th className={thClass + " text-right"}>{t("admin.common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((room) => {
                let sizeText = "— m²";
                if (room.size) {
                  sizeText = room.size + " m²";
                }

                let statusClass = "font-medium";
                if (STATUS_CLASSES[room.status]) {
                  statusClass = statusClass + " " + STATUS_CLASSES[room.status];
                }

                let hotBadge = null;
                if (room.isHot) {
                  hotBadge = (
                    <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                      {t("room.hot")}
                    </span>
                  );
                }

                return (
                  <tr key={room._id} className={rowClass}>
                    <td className={tdClass}>
                      <Link
                        to={"/rooms/" + room._id}
                        className="font-semibold text-slate-800 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                      >
                        {room.code}
                      </Link>
                      {hotBadge}
                    </td>
                    <td className={tdClass + " whitespace-nowrap text-slate-600 dark:text-slate-300"}>
                      {layoutLabel(t, room.layout)} · {sizeText}
                    </td>
                    <td className={tdClass + " whitespace-nowrap font-medium text-slate-800 dark:text-slate-100"}>
                      {formatPrice(room.price, i18n.language)}
                    </td>
                    <td className={tdClass}>
                      <span className={statusClass}>{t("roomStatus." + room.status)}</span>
                    </td>
                    <td className={tdClass + " text-right"}>
                      <Link
                        to={"/rooms/" + room._id}
                        className={iconButtonClass}
                        aria-label={t("admin.common.edit")}
                        title={t("admin.common.edit")}
                      >
                        <PencilIcon className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      </>
    );
  }

  return (
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            {t("admin.buildings.roomsTitle")}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {t("rooms.count", { count: total })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={"/rooms?building=" + buildingId}
            className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t("admin.buildings.openInRooms")}
          </Link>
          <Link
            to={"/rooms/new?building=" + buildingId}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
          >
            <PlusIcon className="h-4 w-4" />
            {t("admin.rooms.add")}
          </Link>
        </div>
      </div>
      {content}
    </section>
  );
}
