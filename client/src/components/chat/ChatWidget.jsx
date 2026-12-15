import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { useChat } from "../../hooks/useChat";
import { useMobileChatPanel } from "../../hooks/useMobileChatPanel";
import { CloseIcon, MessageIcon, RotateCcwIcon, SendIcon } from "../Icons";
import { formatPrice } from "../../utils/format";
import { MAX_TEXT_LENGTH, MAX_USER_TURNS, countUserMessages, roomIdFromPath } from "../../utils/chat";
import { DEFAULT_FILTERS, filtersToSearchParams } from "../../utils/homeFilters";

// Khung chat "Trợ lý SaiGon Stay" (AI Gemini, qua POST /api/chat). CHỈ NHÂN VIÊN thấy (FloatingButtons.jsx).
// - Nút mở nằm trong cột nút nổi góc phải dưới (FloatingButtons).
// - Điện thoại: khung chiếm cả màn hình; máy tính: cửa sổ nhỏ ở góc phải dưới, nằm bên trái cột nút nổi
//   (right-20) để các nút vẫn bấm được, nút chat lúc đó dùng để đóng khung.
// - Ở trang chi tiết phòng thì gửi kèm id phòng để trợ lý trả lời được "căn này".
// - Khách muốn tìm phòng: hiện thẻ phòng THẬT do server lấy từ DB, AI không tự liệt kê phòng.
// - Lịch sử chỉ lưu trong tab (hooks/useChat.js). Dặn khách không nhập SĐT / email (server cũng tự che).
export default function ChatWidget() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const { messages, sending, send, reset } = useChat();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const panelRef = useRef(null);
  useMobileChatPanel(open, panelRef, listRef);

  const roomId = roomIdFromPath(location.pathname);
  const userTurns = countUserMessages(messages);
  const limitReached = userTurns >= MAX_USER_TURNS;

  // Có tin mới / đang trả lời → cuộn xuống cuối khung
  const messageCount = messages.length;
  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messageCount, sending]);

  // Mở khung thì đặt con trỏ vào ô nhập. Điện thoại thì không: bàn phím bật lên ngay sẽ che mất
  // lời chào và các câu gợi ý
  useEffect(() => {
    if (open && inputRef.current && window.matchMedia("(min-width: 640px)").matches) {
      inputRef.current.focus();
    }
  }, [open]);

  function handleToggle() {
    setOpen(!open);
  }

  function handleClose() {
    setOpen(false);
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setOpen(false);
    }
  }

  function handleChange(event) {
    setText(event.target.value);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (text.trim() === "" || sending || limitReached) {
      return;
    }
    send(text, roomId, i18n.language);
    setText("");
  }

  function handleSuggestion(suggestion) {
    if (sending || limitReached) {
      return;
    }
    send(suggestion, roomId, i18n.language);
  }

  function handleReset() {
    reset();
    setText("");
  }

  // Bấm thẻ phòng / "xem tất cả" trên điện thoại thì đóng khung để thấy trang mới
  function handleNavigate() {
    if (window.matchMedia("(max-width: 639px)").matches) {
      setOpen(false);
    }
  }

  // ===== Nội dung từng tin nhắn =====
  function renderRooms(message) {
    if (!Array.isArray(message.rooms) || message.rooms.length === 0) {
      return null;
    }

    let seeAll = null;
    if (message.total > message.rooms.length && message.filters) {
      const query = new URLSearchParams(filtersToSearchParams({ ...DEFAULT_FILTERS, ...message.filters }, 1)).toString();
      let url = "/";
      if (query !== "") {
        url = "/?" + query;
      }
      seeAll = (
        <Link
          to={url}
          state={{ scrollToList: true }}
          onClick={handleNavigate}
          className="block rounded-lg px-2 py-1.5 text-center text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-900/30"
        >
          {t("chat.seeAll", { count: message.total })}
        </Link>
      );
    }

    return (
      <div className="mt-2 space-y-2">
        {message.rooms.map((room) => {
          let image = <span className="h-16 w-20 shrink-0 rounded-md bg-slate-200 dark:bg-slate-700" aria-hidden="true" />;
          if (room.image) {
            image = (
              <img src={room.image} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-md bg-slate-200 object-cover dark:bg-slate-700" />
            );
          }
          let subtitle = room.area;
          if (room.layout) {
            subtitle = t("layout." + room.layout) + " · " + room.area;
          }
          return (
            <Link
              key={room.id}
              to={"/rooms/" + room.id}
              onClick={handleNavigate}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2 transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-500"
            >
              {image}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium text-slate-800 dark:text-slate-100">{room.title}</span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</span>
                <span className="mt-0.5 block text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatPrice(room.price, i18n.language)}
                </span>
              </span>
            </Link>
          );
        })}
        {seeAll}
      </div>
    );
  }

  function renderMessage(message, index) {
    if (message.role === "user") {
      return (
        <div key={index} className="flex justify-end">
          <p className="max-w-[85%] whitespace-pre-line wrap-anywhere rounded-2xl rounded-br-md bg-emerald-600 px-3.5 py-2 text-sm text-white">
            {message.text}
          </p>
        </div>
      );
    }

    // Tin báo lỗi: chữ lấy theo mã lỗi (hết lượt, AI tạm nghỉ...)
    let body;
    if (message.error) {
      // Lỗi có bản dịch riêng (hết lượt, sai nội dung, hết phiên đăng nhập / không đủ quyền), còn lại: AI tạm nghỉ
      let errorText = t("chat.unavailable");
      const knownErrors = ["RATE_LIMITED", "CHAT_INVALID", "UNAUTHORIZED", "FORBIDDEN"];
      if (knownErrors.includes(message.error)) {
        errorText = t("errors." + message.error);
      } else if (message.error === "AI_DISABLED") {
        errorText = t("chat.disabled");
      }
      body = <p className="text-sm text-amber-700 dark:text-amber-400">{errorText}</p>;
    } else {
      let replyText = message.text;
      // Tìm phòng mà không có căn nào khớp: câu dẫn của AI (viết trước khi biết kết quả) có thể sai → dùng câu cố định
      if (message.intent === "search" && message.total === 0) {
        replyText = t("chat.noResults");
      }
      body = (
        <>
          <p className="whitespace-pre-line wrap-anywhere text-sm text-slate-800 dark:text-slate-100">{replyText}</p>
          {renderRooms(message)}
        </>
      );
    }

    return (
      <div key={index} className="flex justify-start">
        <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2 dark:bg-slate-800">{body}</div>
      </div>
    );
  }

  // ===== Nút mở chat (luôn hiện trong cột nút nổi) =====
  let buttonLabel = t("chat.open");
  if (open) {
    buttonLabel = t("chat.close");
  }
  const toggleButton = (
    <button
      type="button"
      onClick={handleToggle}
      className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 ring-4 ring-emerald-600/10 transition duration-200 hover:-translate-y-1 hover:bg-emerald-500"
      aria-label={buttonLabel}
      title={buttonLabel}
      aria-expanded={open}
      aria-controls="chat-panel"
    >
      <MessageIcon className="h-5 w-5" />
    </button>
  );

  if (!open) {
    return toggleButton;
  }

  // ===== Khung chat =====
  const suggestions = t("chat.suggestions", { returnObjects: true });
  let intro = null;
  if (messages.length === 0) {
    let suggestionList = null;
    if (Array.isArray(suggestions)) {
      suggestionList = (
        <div className="mt-3 flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => handleSuggestion(suggestion)}
              className="rounded-full border border-emerald-300 px-3 py-2 text-left text-sm text-emerald-800 sm:py-1 sm:text-xs transition hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-900/30"
            >
              {suggestion}
            </button>
          ))}
        </div>
      );
    }
    intro = (
      <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-slate-700 dark:bg-emerald-900/20 dark:text-slate-200">
        <p>{t("chat.welcome")}</p>
        {suggestionList}
      </div>
    );
  }

  let roomNote = null;
  if (roomId) {
    roomNote = (
      <p className="border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        {t("chat.aboutThisRoom")}
      </p>
    );
  }

  let typing = null;
  if (sending) {
    typing = (
      <div className="flex justify-start">
        <p className="animate-pulse rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2 text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          {t("chat.typing")}
        </p>
      </div>
    );
  }

  let limitNote = null;
  if (limitReached) {
    limitNote = <p className="px-4 pt-2 text-xs text-amber-700 dark:text-amber-400">{t("chat.limitReached")}</p>;
  }

  return (
    <>
      {toggleButton}
      <section
        id="chat-panel"
        ref={panelRef}
        role="dialog"
        aria-labelledby="chat-title"
        onKeyDown={handleKeyDown}
        className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-white dark:bg-slate-900 sm:inset-auto sm:bottom-5 sm:right-20 sm:h-[min(38rem,calc(100dvh-6rem))] sm:w-[24rem] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-2xl sm:dark:border-slate-700"
      >
        {/* Đầu khung */}
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 sm:py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white">
            <MessageIcon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <h2 id="chat-title" className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
              {t("chat.title")}
            </h2>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{t("chat.subtitle")}</span>
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 sm:h-8 sm:w-8 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={t("chat.reset")}
            title={t("chat.reset")}
          >
            <RotateCcwIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 sm:h-8 sm:w-8 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={t("chat.close")}
            title={t("chat.close")}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </header>
        {roomNote}

        {/* Tin nhắn. aria-live: trình đọc màn hình đọc câu trả lời mới */}
        <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
          {intro}
          {messages.map((message, index) => renderMessage(message, index))}
          {typing}
        </div>

        {limitNote}
        {/* Ô nhập */}
        <form onSubmit={handleSubmit} className="shrink-0 border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="flex items-end gap-2">
            <label htmlFor="chat-input" className="sr-only">
              {t("chat.placeholder")}
            </label>
            <input
              id="chat-input"
              ref={inputRef}
              type="text"
              value={text}
              onChange={handleChange}
              maxLength={MAX_TEXT_LENGTH}
              disabled={limitReached}
              autoComplete="off"
              placeholder={t("chat.placeholder")}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 max-sm:h-11 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={sending || limitReached || text.trim() === ""}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 sm:h-9 sm:w-9 text-white transition hover:bg-emerald-500 disabled:opacity-50"
              aria-label={t("chat.send")}
              title={t("chat.send")}
            >
              <SendIcon className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-slate-400 dark:text-slate-500">
            {t("chat.notice")}{" "}
            <Link to="/privacy" onClick={handleNavigate} className="underline hover:text-slate-600 dark:hover:text-slate-300">
              {t("footer.privacy")}
            </Link>
          </p>
        </form>
      </section>
    </>
  );
}
