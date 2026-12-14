import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertIcon, CloseIcon } from "../Icons";

// Đã xem lưu ý lần nào chưa (lưu trên máy khách)
const SEEN_KEY = "mapPrivacyNoteSeen";
// Lần đầu vào trang: hiện lưu ý trong 8 giây rồi tự thu về icon
const AUTO_HIDE_MS = 8000;

// Safari chế độ riêng tư có thể chặn localStorage, nên bọc try/catch
function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function saveSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Không lưu được thì lần sau lưu ý hiện lại, không sao
  }
}

// Lưu ý "ghim là tuyến đường, không phải địa chỉ thật" ở góc dưới bản đồ.
// Lần đầu vào thì mở sẵn, sau đó thu lại thành icon tam giác cảnh báo, bấm icon để xem lại.
// staff = true: nhân viên đang xem ghim tòa nhà ở vị trí thật, đổi nội dung lưu ý cho đúng
export default function PrivacyNote({ staff }) {
  const { t } = useTranslation();
  const [firstVisit] = useState(() => !readSeen());
  const [open, setOpen] = useState(firstVisit);

  useEffect(() => {
    if (!firstVisit) {
      return;
    }
    saveSeen();
    const timer = setTimeout(() => setOpen(false), AUTO_HIDE_MS);
    // Khách tự đóng / rời trang trước 8 giây thì huỷ hẹn giờ
    return () => clearTimeout(timer);
  }, [firstVisit]);

  let noteText = t("map.privacyNote");
  if (staff) {
    noteText = t("map.staffNote");
  }

  // Rê chuột vào icon thì mở, rê ra khỏi khung lưu ý thì thu lại.
  // Khung lưu ý nằm đúng chỗ icon nên chuột vẫn ở trong khung sau khi mở.
  // Điện thoại không có rê chuột: vẫn bấm icon để mở, bấm X để đóng.
  if (!open) {
    return (
      <button
        type="button"
        onMouseEnter={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        aria-label={t("map.privacyNoteShow")}
        className="absolute bottom-4 left-4 z-1000 rounded-full bg-white p-2 text-amber-500 shadow-lg hover:bg-amber-50 dark:bg-slate-800 dark:text-amber-400 dark:hover:bg-slate-700"
      >
        <AlertIcon className="h-5 w-5" />
      </button>
    );
  }

  return (
    <div
      role="note"
      onMouseLeave={() => setOpen(false)}
      className="absolute bottom-4 left-4 z-1000 flex max-w-xs items-start gap-2 rounded-xl bg-white/95 py-2 pl-3 pr-1.5 text-xs text-slate-600 shadow-lg backdrop-blur dark:bg-slate-800/95 dark:text-slate-300"
    >
      <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" />
      <p className="flex-1">{noteText}</p>
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label={t("map.privacyNoteHide")}
        title={t("map.privacyNoteHide")}
        className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
      >
        <CloseIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
