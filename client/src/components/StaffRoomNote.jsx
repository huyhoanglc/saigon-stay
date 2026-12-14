import { useTranslation } from "react-i18next";
import { MapPinIcon } from "./Icons";
import { commissionText } from "../utils/staff";

// Khung nhỏ màu vàng trên thẻ phòng, CHỈ nhân viên thấy: số nhà + hoa hồng.
// info lấy từ hook useStaffRoomInfo; khách không có info nên không hiện gì.
// hideAddress: thẻ đã tự ghi số nhà ở dòng địa chỉ (trang bản đồ) thì khung chỉ còn hoa hồng.
export default function StaffRoomNote({ info, street, hideAddress }) {
  const { t } = useTranslation();
  if (!info) {
    return null;
  }

  let address = street;
  if (info.houseNumber) {
    address = info.houseNumber + " " + street;
  }

  let commissionLine = null;
  const commission = commissionText(t, info.commission);
  if (commission !== "") {
    commissionLine = (
      <p className="truncate">
        {t("staff.commission")}: {commission}
      </p>
    );
  }

  let addressLine = (
    <p className="flex items-center gap-1.5 font-semibold">
      <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{address}</span>
    </p>
  );
  if (hideAddress) {
    addressLine = null;
    // Không có hoa hồng thì không còn gì để hiện
    if (commissionLine === null) {
      return null;
    }
  }

  // relative z-10: nằm trên lớp link phủ kín thẻ phòng, để bôi đen / sao chép được địa chỉ
  return (
    <div
      title={t("staff.internalHint")}
      className="relative z-10 space-y-0.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
    >
      {addressLine}
      {commissionLine}
    </div>
  );
}
