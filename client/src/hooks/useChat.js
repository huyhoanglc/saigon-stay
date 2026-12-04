import { useState } from "react";
import { sendChatMessage } from "../api/client";
import { buildChatHistory } from "../utils/chat";

// Lịch sử chat chỉ lưu trong tab hiện tại (sessionStorage): đóng tab là mất, server không lưu gì
const STORAGE_KEY = "chat";

function loadMessages() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved)) {
      return saved;
    }
  } catch {
    // Dữ liệu hỏng thì bắt đầu cuộc trò chuyện mới
  }
  return [];
}

function saveMessages(messages) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  } catch {
    // Trình duyệt chặn lưu (chế độ riêng tư...) thì thôi, vẫn chat được trong lúc mở trang
  }
}

// Tin nhắn: { role: "user" | "assistant", text, rooms?, total?, filters?, intent?, error? }
export function useChat() {
  const [messages, setMessages] = useState(loadMessages);
  const [sending, setSending] = useState(false);

  // Cập nhật state và lưu luôn (không dùng useEffect theo dõi mảng messages)
  function update(next) {
    setMessages(next);
    saveMessages(next);
  }

  async function send(text, roomId, language) {
    const question = text.trim();
    if (question === "" || sending) {
      return;
    }

    const withQuestion = [...messages, { role: "user", text: question }];
    update(withQuestion);
    setSending(true);

    let reply;
    try {
      const payload = { messages: buildChatHistory(withQuestion), language: language };
      if (roomId) {
        payload.roomId = roomId;
      }
      const data = await sendChatMessage(payload);
      reply = {
        role: "assistant",
        text: data.reply,
        intent: data.intent,
        rooms: data.rooms,
        total: data.total,
        filters: data.filters,
      };
    } catch (err) {
      let code = "AI_UNAVAILABLE";
      if (err && err.code) {
        code = err.code;
      }
      reply = { role: "assistant", error: code };
    }

    update([...withQuestion, reply]);
    setSending(false);
  }

  function reset() {
    update([]);
  }

  return { messages: messages, sending: sending, send: send, reset: reset };
}
