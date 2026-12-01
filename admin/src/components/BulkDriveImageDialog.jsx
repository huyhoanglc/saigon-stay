import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  getAdminRooms,
  listRoomDriveImages,
  importDriveImage,
  setRoomGroupImages,
  cleanupUploads,
} from "../api/client";
import { CloseIcon } from "./Icons";
import { formatBuildingLabel } from "../utils/format";

// Số ảnh tải cùng lúc từ Drive lên Cloudinary (giống DriveImagePicker)
const PARALLEL_IMPORTS = 3;
// Mỗi nhóm lấy tối đa bao nhiêu ảnh, để không tốn quá nhiều dung lượng Cloudinary.
// Muốn thêm / bớt ảnh thì vào sửa phòng sau.
const MAX_IMAGES_PER_GROUP = 20;

// Popup "Lấy ảnh tự động": với mọi nhóm phòng CHƯA CÓ ẢNH trong bộ lọc đang chọn,
// tự tìm thư mục ảnh trên Drive → tải ảnh lên Cloudinary 1 lần → gắn cho cả nhóm.
//   filters: bộ lọc đang dùng ở trang Phòng (gửi kèm khi lấy danh sách nhóm)
//   onClose(changed): đóng popup, changed = true nếu đã gắn ảnh cho ít nhất 1 nhóm
//   autoStart: tìm xong danh sách nhóm là tự chạy luôn, không chờ bấm "Bắt đầu" (dùng sau khi nhập Excel)
// Component chỉ được render khi popup đang mở.
export default function BulkDriveImageDialog({ filters, onClose, autoStart }) {
  const { t } = useTranslation();
  const dialogRef = useRef(null);
  // Bấm "Dừng" thì chạy xong nhóm đang làm rồi dừng (không cắt ngang giữa chừng)
  const stopRef = useRef(false);

  // step: "loading" → "ready" → "running" → "done"
  const [step, setStep] = useState("loading");
  const [groups, setGroups] = useState([]);
  const [errorCode, setErrorCode] = useState("");
  const [doneCount, setDoneCount] = useState(0);
  const [currentLabel, setCurrentLabel] = useState("");
  const [successes, setSuccesses] = useState([]);
  const [failures, setFailures] = useState([]);

  useEffect(() => {
    dialogRef.current.showModal();
  }, []);


  // Tên hiển thị của 1 nhóm: "101, 201, 301, 401 · 89/6 Cách Mạng Tháng Tám, Quận 1"
  function getGroupLabel(group) {
    const codes = [];
    for (const room of group.rooms) {
      codes.push(room.code);
    }
    return codes.join(", ") + " · " + formatBuildingLabel(group.rooms[0].building);
  }

  // Tải 1 danh sách ảnh Drive lên Cloudinary, 3 ảnh cùng lúc. Trả về link theo đúng thứ tự.
  async function importImages(driveImages) {
    const urls = [];
    for (let i = 0; i < driveImages.length; i++) {
      urls.push(null);
    }
    let nextIndex = 0;

    async function worker() {
      while (nextIndex < driveImages.length) {
        const index = nextIndex;
        nextIndex = nextIndex + 1;
        try {
          urls[index] = await importDriveImage(driveImages[index].id);
        } catch {
          // Ảnh lỗi thì bỏ qua, các ảnh khác vẫn lấy
          urls[index] = null;
        }
      }
    }

    const workers = [];
    for (let i = 0; i < PARALLEL_IMPORTS && i < driveImages.length; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);

    const uploaded = [];
    for (const url of urls) {
      if (url !== null) {
        uploaded.push(url);
      }
    }
    return uploaded;
  }

  // Xử lý 1 nhóm. Trả về { ok: true, count } hoặc { ok: false, code }.
  // Xử lý 1 nhóm. Trả về { ok: true, count } hoặc { ok: false, code, details }.
  // details: { reason, link, projectCode, ... } để hiện lý do cụ thể (xem describeFailure).
  async function processGroup(group) {
    const firstRoomId = group.rooms[0]._id;
    let uploaded = [];
    let folderLink = null;
    // Đang ở bước nào: tìm thư mục → tải ảnh lên → lưu vào phòng (lỗi ở bước nào thì báo bước đó)
    let stage = "find";
    try {
      const folder = await listRoomDriveImages(firstRoomId);
      if (folder.folder) {
        folderLink = folder.folder.url;
      }
      const driveImages = folder.images.slice(0, MAX_IMAGES_PER_GROUP);
      if (driveImages.length === 0) {
        return { ok: false, code: "BULK_FOLDER_EMPTY", details: { reason: "FOLDER_EMPTY", link: folderLink } };
      }

      stage = "upload";
      uploaded = await importImages(driveImages);
      if (uploaded.length === 0) {
        return { ok: false, code: "DRIVE_FAILED", details: { reason: "UPLOAD_ALL_FAILED", link: folderLink } };
      }

      stage = "save";
      await setRoomGroupImages(firstRoomId, uploaded);
      return { ok: true, count: uploaded.length };
    } catch (err) {
      // Ảnh đã lên Cloudinary mà không gắn được vào phòng thì xoá đi, tránh rác
      if (uploaded.length > 0) {
        try {
          await cleanupUploads(uploaded);
        } catch {
          // Dọn không được thì thôi, không chặn các nhóm sau
        }
      }
      // Lỗi lúc tìm thư mục: server đã gửi kèm reason + link. Lỗi bước khác thì tự ghi bước.
      let details = { reason: "SAVE_FAILED", link: folderLink };
      if (stage === "find" && err.data && err.data.reason) {
        details = err.data;
      }
      return { ok: false, code: err.code, details: details };
    }
  }

  // Lý do Google Drive từ chối, viết thành câu dễ hiểu
  function describeDriveCause(driveCode) {
    if (driveCode === "DRIVE_NOT_ACCESSIBLE") {
      return t("admin.rooms.bulkImages.causes.notAccessible");
    }
    if (driveCode === "DRIVE_LINK_INVALID") {
      return t("admin.rooms.bulkImages.causes.linkInvalid");
    }
    if (driveCode === "DRIVE_NOT_CONFIGURED") {
      return t("admin.rooms.bulkImages.causes.notConfigured");
    }
    return t("errors." + driveCode);
  }

  // Câu giải thích cho 1 nhóm bị lỗi: có link không, lỗi ở đâu, cần làm gì
  function describeFailure(item) {
    let details = {};
    if (item.details) {
      details = item.details;
    }
    const reason = details.reason;
    const r = "admin.rooms.bulkImages.reasons.";

    if (reason === "LINK_FAILED") {
      return t(r + "linkFailed") + " " + describeDriveCause(details.driveCode);
    }
    if (reason === "NO_LINK_NO_PROJECT") {
      return t(r + "noLinkNoProject");
    }
    if (reason === "NO_LINK_TREE_FAILED") {
      return t(r + "noLinkTreeFailed", { project: details.projectCode }) + " " + describeDriveCause(details.driveCode);
    }
    if (reason === "NO_LINK_PROJECT_NOT_FOUND") {
      return t(r + "noLinkProjectNotFound", { project: details.projectCode });
    }
    if (reason === "NO_LINK_ROOM_NOT_FOUND") {
      return t(r + "noLinkRoomNotFound", { path: details.folderPath, room: details.roomCode });
    }
    if (reason === "FOLDER_EMPTY") {
      return t(r + "folderEmpty");
    }
    if (reason === "UPLOAD_ALL_FAILED") {
      return t(r + "uploadAllFailed");
    }
    if (reason === "SAVE_FAILED") {
      return t(r + "saveFailed") + " " + t("errors." + item.code);
    }
    return t("errors." + item.code);
  }

  function handleStart() {
    runGroups(groups);
  }

  // Chạy lấy ảnh cho danh sách nhóm truyền vào (nhận tham số để autoStart gọi được ngay khi vừa tải xong,
  // lúc đó state groups có thể chưa kịp cập nhật)
  async function runGroups(list) {
    stopRef.current = false;
    setStep("running");
    setDoneCount(0);

    const okList = [];
    const failList = [];
    let done = 0;
    // Chạy lần lượt từng nhóm để Drive / Cloudinary không bị quá tải
    for (const group of list) {
      if (stopRef.current) {
        break;
      }
      const label = getGroupLabel(group);
      setCurrentLabel(label);

      const result = await processGroup(group);
      if (result.ok) {
        okList.push({ key: group.key, label: label, count: result.count });
      } else {
        failList.push({ key: group.key, label: label, code: result.code, details: result.details });
      }
      done = done + 1;
      setDoneCount(done);
      setSuccesses(okList.slice());
      setFailures(failList.slice());
    }

    setCurrentLabel("");
    setStep("done");
  }

  // (Đặt sau runGroups vì autoStart gọi tới hàm đó.)
  // Lấy mọi nhóm chưa có ảnh (server phân trang tối đa 100 nhóm / lần nên phải lặp)
  useEffect(() => {
    let ignore = false;

    async function loadGroups() {
      const all = [];
      let page = 1;
      let totalPages = 1;
      try {
        while (page <= totalPages) {
          const params = { ...filters, grouped: true, noImages: true, limit: 100, page: page };
          const result = await getAdminRooms(params);
          for (const group of result.items) {
            all.push(group);
          }
          totalPages = result.totalPages;
          page = page + 1;
        }
        if (!ignore) {
          setGroups(all);
          setStep("ready");
          // Mở từ trang Nhập Excel: có nhóm cần ảnh thì chạy luôn, không chờ bấm "Bắt đầu"
          if (autoStart && all.length > 0) {
            runGroups(all);
          }
        }
      } catch (err) {
        if (!ignore) {
          setErrorCode(err.code);
          setStep("ready");
        }
      }
    }

    loadGroups();

    return () => {
      ignore = true;
    };
    // filters là object nhưng chỉ đọc 1 lần lúc mở popup, nên không bỏ vào mảng phụ thuộc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleStop() {
    stopRef.current = true;
  }

  function handleClose() {
    // Đang chạy thì không cho đóng, phải bấm Dừng trước
    if (step === "running") {
      return;
    }
    onClose(successes.length > 0);
  }

  // Bấm Esc: <dialog> tự đóng → chặn lại để đi qua handleClose
  function handleCancelEvent(event) {
    event.preventDefault();
    handleClose();
  }

  let roomCount = 0;
  for (const group of groups) {
    roomCount = roomCount + group.rooms.length;
  }

  let body;
  let actions = null;
  const secondaryButtonClass =
    "rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";
  const primaryButtonClass =
    "rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60";

  if (step === "loading") {
    body = (
      <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
        {t("admin.rooms.bulkImages.loading")}
      </p>
    );
  } else if (step === "ready") {
    if (errorCode) {
      body = (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
          {t("errors." + errorCode)}
        </p>
      );
    } else if (groups.length === 0) {
      body = (
        <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("admin.rooms.bulkImages.nothing")}
        </p>
      );
    } else {
      body = (
        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <p>
            {t("admin.rooms.bulkImages.found", { groups: groups.length, rooms: roomCount })}
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t("admin.rooms.bulkImages.ruleFolder")}</li>
            <li>{t("admin.rooms.bulkImages.ruleMax", { max: MAX_IMAGES_PER_GROUP })}</li>
            <li>{t("admin.rooms.bulkImages.ruleShared")}</li>
            <li>{t("admin.rooms.bulkImages.ruleTime")}</li>
          </ul>
        </div>
      );
      actions = (
        <button type="button" onClick={handleStart} className={primaryButtonClass}>
          {t("admin.rooms.bulkImages.start", { count: groups.length })}
        </button>
      );
    }
  } else {
    // Đang chạy hoặc đã xong: thanh tiến độ + kết quả
    let percent = 0;
    if (groups.length > 0) {
      percent = Math.round((doneCount / groups.length) * 100);
    }

    let currentLine = null;
    if (step === "running" && currentLabel) {
      currentLine = (
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {t("admin.rooms.bulkImages.current", { label: currentLabel })}
        </p>
      );
    }

    let failureList = null;
    if (failures.length > 0) {
      failureList = (
        <div>
          <p className="mb-1 text-sm font-medium text-rose-700 dark:text-rose-300">
            {t("admin.rooms.bulkImages.failedTitle", { count: failures.length })}
          </p>
          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-rose-200 p-2 text-xs dark:border-rose-900">
            {failures.map((item) => {
              // Có link thư mục (trong Excel hoặc thư mục đang dò) thì cho bấm mở để tự kiểm tra
              let folderLink = null;
              if (item.details && item.details.link) {
                folderLink = (
                  <a
                    href={item.details.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-block font-medium text-emerald-700 underline dark:text-emerald-400"
                  >
                    {t("admin.rooms.bulkImages.openFolder")}
                  </a>
                );
              }
              return (
                <li key={item.key} className="text-slate-700 dark:text-slate-200">
                  <span className="font-medium">{item.label}</span>
                  <span className="block text-rose-600 dark:text-rose-400">{describeFailure(item)}</span>
                  {folderLink}
                </li>
              );
            })}
          </ul>
        </div>
      );
    }

    let summary = null;
    if (step === "done") {
      summary = (
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
          {t("admin.rooms.bulkImages.doneSummary", { ok: successes.length, total: doneCount })}
        </p>
      );
    }

    body = (
      <div className="space-y-3">
        <div>
          <div className="mb-1 flex justify-between text-sm text-slate-600 dark:text-slate-300">
            <span>{t("admin.rooms.bulkImages.progress", { done: doneCount, total: groups.length })}</span>
            <span>{percent}%</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={groups.length}
            aria-valuenow={doneCount}
          >
            <div className="h-full bg-emerald-600 transition-all" style={{ width: percent + "%" }} />
          </div>
        </div>
        {currentLine}
        {summary}
        {failureList}
      </div>
    );

    if (step === "running") {
      actions = (
        <button type="button" onClick={handleStop} className={secondaryButtonClass}>
          {t("admin.rooms.bulkImages.stop")}
        </button>
      );
    }
  }

  let closeButton = null;
  if (step !== "running") {
    closeButton = (
      <button type="button" onClick={handleClose} className={secondaryButtonClass}>
        {t("common.close")}
      </button>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancelEvent}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-900/50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <h2 className="text-lg font-semibold">{t("admin.rooms.bulkImages.title")}</h2>
        <button
          type="button"
          onClick={handleClose}
          disabled={step === "running"}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
          aria-label={t("common.close")}
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>
      <div className="px-5 py-4">{body}</div>
      <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
        {closeButton}
        {actions}
      </div>
    </dialog>
  );
}
