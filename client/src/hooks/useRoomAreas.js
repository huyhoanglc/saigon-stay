import { useEffect, useState } from "react";
import { getRoomAreas } from "../api/client";

// Khu vực đang có phòng [{ area, count }] cho gợi ý ở ô tìm nhanh.
// Tải 1 lần rồi dùng chung cho mọi ô (header + banner), không gọi lại mỗi lần gõ.
let cachedAreas = null;
let loadingPromise = null;

function loadAreas() {
  if (!loadingPromise) {
    loadingPromise = getRoomAreas()
      .then((data) => {
        cachedAreas = data.areas;
        return cachedAreas;
      })
      .catch(() => {
        // Lỗi thì lần sau thử lại; trong lúc đó vẫn gợi ý được loại phòng / giá
        loadingPromise = null;
        return [];
      });
  }
  return loadingPromise;
}

export function useRoomAreas() {
  const [areas, setAreas] = useState(() => {
    if (cachedAreas) {
      return cachedAreas;
    }
    return [];
  });

  useEffect(() => {
    if (cachedAreas) {
      return;
    }
    let ignore = false;
    loadAreas().then((result) => {
      if (!ignore) {
        setAreas(result);
      }
    });
    return () => {
      ignore = true;
    };
  }, []);

  return areas;
}
