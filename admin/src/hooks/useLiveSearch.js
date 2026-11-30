import { useState, useEffect } from "react";

// Ngừng gõ bao lâu thì mới tìm (mili giây). Đủ ngắn để thấy "gõ tới đâu lọc tới đó",
// đủ dài để gõ liền một mạch không gọi server sau mỗi phím.
const SEARCH_DELAY_MS = 250;

// Ô tìm kiếm tự lọc khi đang gõ, dùng chung cho các trang danh sách admin.
// q: từ khoá đang nằm trên URL (đang dùng để lọc). Trả về [keyword, setKeyword] cho ô input.
// Ngừng gõ 0.25 giây thì đưa từ khoá lên URL (tham số "q") và quay về trang 1.
export function useLiveSearch(q, setSearchParams) {
  const [keyword, setKeyword] = useState(q);

  useEffect(() => {
    const trimmed = keyword.trim();
    if (trimmed === q) {
      return;
    }

    // Gõ tiếp trước khi hết giờ thì huỷ hẹn giờ cũ (xem phần return bên dưới)
    const timer = setTimeout(() => {
      // Dạng hàm: lấy URL mới nhất, không ghi đè bộ lọc khác vừa đổi trong lúc chờ
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (trimmed) {
          next.set("q", trimmed);
        } else {
          next.delete("q");
        }
        next.delete("page");
        return next;
      });
    }, SEARCH_DELAY_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [keyword, q, setSearchParams]);

  return [keyword, setKeyword];
}
