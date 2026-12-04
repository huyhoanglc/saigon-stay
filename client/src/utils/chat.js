// Hàm thuần cho khung chat trợ lý AI (không gọi API, để test chạy bằng Node được).

// Mỗi cuộc trò chuyện tối đa 10 lượt hỏi (server cũng chỉ nhận tối đa 20 tin = 10 hỏi + 10 đáp)
export const MAX_USER_TURNS = 10;
export const MAX_HISTORY = 20;
export const MAX_TEXT_LENGTH = 500;

const ROOM_PATH = /^\/rooms\/([0-9a-fA-F]{24})$/;

// Đang ở trang chi tiết phòng thì trả id phòng (để trợ lý trả lời "căn này"), không thì ""
export function roomIdFromPath(pathname) {
  const match = pathname.match(ROOM_PATH);
  if (match) {
    return match[1];
  }
  return "";
}

export function countUserMessages(messages) {
  let count = 0;
  for (const message of messages) {
    if (message.role === "user") {
      count = count + 1;
    }
  }
  return count;
}

// Lịch sử gửi lên server: chỉ { role, text }, bỏ tin báo lỗi, giữ 20 tin gần nhất.
// Server chỉ cần chữ; danh sách phòng đã hiện thì không gửi lại (đỡ tốn hạn mức AI).
export function buildChatHistory(messages) {
  const history = [];
  for (const message of messages) {
    if (message.error) {
      continue;
    }
    let text = "";
    if (typeof message.text === "string") {
      text = message.text;
    }
    history.push({ role: message.role, text: text });
  }
  return history.slice(-MAX_HISTORY);
}
