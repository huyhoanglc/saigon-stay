import { useEffect, useState } from "react";
import { getRooms } from "../api/client";

const PREVIEW_LIMIT = 4;
// Chờ khách ngừng gõ 0,3 giây mới gọi API, không gọi theo từng phím
const DEBOUNCE_MS = 300;

// Xem trước vài căn hộ khớp với câu đang gõ ở ô tìm nhanh.
// Nhận từng giá trị đơn (chuỗi) để mảng phụ thuộc của useEffect không bị gọi lặp.
// enabled = false (chưa hiểu được điều kiện nào) thì không gọi API.
export function useSearchPreview(area, layout, minPrice, maxPrice, enabled) {
  // "Khoá" của bộ điều kiện hiện tại. Kết quả lưu kèm khoá của lần tìm tạo ra nó:
  // khoá khác nhau nghĩa là đang chờ kết quả mới (khỏi phải gọi setState ngay trong effect)
  const key = area + "|" + layout + "|" + minPrice + "|" + maxPrice;
  const [result, setResult] = useState({ key: "", rooms: [], total: 0 });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let ignore = false;
    const timer = setTimeout(async () => {
      const params = { limit: PREVIEW_LIMIT };
      if (area) {
        params.area = area;
      }
      if (layout) {
        params.layout = layout;
      }
      if (minPrice) {
        params.minPrice = minPrice;
      }
      if (maxPrice) {
        params.maxPrice = maxPrice;
      }

      const requestKey = area + "|" + layout + "|" + minPrice + "|" + maxPrice;
      try {
        const data = await getRooms(params);
        if (!ignore) {
          setResult({ key: requestKey, rooms: data.items, total: data.total });
        }
      } catch {
        // Xem trước chỉ là phụ: lỗi thì không hiện gì, khách vẫn bấm Enter để tìm được
        if (!ignore) {
          setResult({ key: requestKey, rooms: [], total: 0 });
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [area, layout, minPrice, maxPrice, enabled]);

  if (!enabled) {
    return { rooms: [], total: 0, loading: false };
  }
  if (result.key !== key) {
    // Đang chờ kết quả cho điều kiện mới: tạm giữ danh sách cũ để khung không bị giật
    return { rooms: result.rooms, total: result.total, loading: true };
  }
  return { rooms: result.rooms, total: result.total, loading: false };
}
