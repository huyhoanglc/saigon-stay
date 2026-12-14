import { useTranslation } from "react-i18next";
import { commissionText } from "../../utils/staff";

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 border-b border-amber-200/70 py-2.5 text-sm last:border-0 dark:border-amber-900/60">
      <dt className="shrink-0 text-amber-800/80 dark:text-amber-300/80">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-slate-900 dark:text-slate-100">{children}</dd>
    </div>
  );
}

// "Tên · SĐT" (SĐT bấm được để gọi). Thiếu cả hai thì null để ẩn dòng.
function contactLine(name, phone) {
  if (!name && !phone) {
    return null;
  }
  let phoneLink = null;
  if (phone) {
    phoneLink = (
      <a href={"tel:" + phone} className="text-emerald-700 hover:underline dark:text-emerald-400">
        {phone}
      </a>
    );
  }
  let separator = null;
  if (name && phone) {
    separator = " · ";
  }
  return (
    <>
      {name}
      {separator}
      {phoneLink}
    </>
  );
}

// Khung "Thông tin nội bộ" ở trang chi tiết phòng, CHỈ nhân viên thấy:
// địa chỉ đầy đủ, vị trí chính xác, liên hệ chủ nhà / quản lý, hoa hồng.
// info lấy từ hook useStaffRoomInfo; khách không có info nên không hiện gì.
export default function StaffInfoCard({ info, address }) {
  const { t } = useTranslation();
  if (!info) {
    return null;
  }

  const addressParts = [];
  if (info.houseNumber) {
    addressParts.push(info.houseNumber + " " + address.street);
  } else {
    addressParts.push(address.street);
  }
  if (address.ward) {
    addressParts.push(address.ward);
  }
  addressParts.push(address.area);

  // Vị trí chính xác: mở Google Maps ở tab mới (chỉ là link, không cần thêm nguồn vào CSP)
  let locationValue = <span className="text-slate-500 dark:text-slate-400">{t("staff.noLocation")}</span>;
  if (info.location) {
    const mapsUrl = "https://www.google.com/maps?q=" + info.location.lat + "," + info.location.lng;
    locationValue = (
      <a
        href={mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-emerald-700 hover:underline dark:text-emerald-400"
      >
        {t("staff.openGoogleMaps")}
      </a>
    );
  }

  const contact = info.contact;
  let ownerRow = null;
  const owner = contactLine(contact.ownerName, contact.ownerPhone);
  if (owner !== null) {
    ownerRow = <Row label={t("staff.owner")}>{owner}</Row>;
  }
  let managerRow = null;
  const manager = contactLine(contact.managerName, contact.managerPhone);
  if (manager !== null) {
    managerRow = <Row label={t("staff.manager")}>{manager}</Row>;
  }
  let noContactRow = null;
  if (ownerRow === null && managerRow === null) {
    noContactRow = (
      <Row label={t("staff.contact")}>
        <span className="text-slate-500 dark:text-slate-400">{t("staff.noData")}</span>
      </Row>
    );
  }

  const commission = commissionText(t, info.commission);
  let commissionValue = <span>{commission}</span>;
  if (commission === "") {
    commissionValue = <span className="text-slate-500 dark:text-slate-400">{t("staff.noData")}</span>;
  }

  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-800 dark:bg-amber-950/40">
      <h2 className="text-lg font-bold text-amber-900 dark:text-amber-200">{t("staff.title")}</h2>
      <p className="mb-2 text-xs text-amber-800 dark:text-amber-300">{t("staff.internalHint")}</p>
      <dl>
        <Row label={t("staff.address")}>{addressParts.join(", ")}</Row>
        <Row label={t("staff.location")}>{locationValue}</Row>
        {ownerRow}
        {managerRow}
        {noContactRow}
        <Row label={t("staff.commission")}>{commissionValue}</Row>
      </dl>
    </section>
  );
}
