import { useState, useEffect } from "react";
import { getRoomMap, getStaffRoomMap } from "../api/client";

// Lấy ghim bản đồ theo bộ lọc. Mỗi ghim là 1 đường + phường: { street, ward, area, lat, lng, count, minPrice }
// options.staff = true (nhân viên): mỗi ghim là 1 TÒA NHÀ ở tọa độ thật, thêm { building, name, houseNumber, exact }
export function useRoomMap(options) {
  const area = options.area;
  const layout = options.layout;
  const minPrice = options.minPrice;
  const maxPrice = options.maxPrice;
  const staff = options.staff === true;

  const [pins, setPins] = useState([]);
  const [total, setTotal] = useState(0);
  const [unmapped, setUnmapped] = useState(0);
  // Ghim đang có là của bộ lọc khu vực nào (null = chưa tải xong lần nào).
  // Trang bản đồ dùng để biết ghim đã khớp khu vực mới chọn chưa.
  const [loadedArea, setLoadedArea] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false;

    async function fetchPins() {
      setLoading(true);
      setError(null);

      const params = {};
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

      try {
        let result;
        if (staff) {
          result = await getStaffRoomMap(params);
        } else {
          result = await getRoomMap(params);
        }
        if (!ignore) {
          setPins(result.pins);
          setTotal(result.total);
          setUnmapped(result.unmapped);
          setLoadedArea(area);
        }
      } catch (err) {
        if (!ignore) {
          setError(err);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    fetchPins();

    return () => {
      ignore = true;
    };
  }, [area, layout, minPrice, maxPrice, staff]);

  return {
    pins: pins,
    total: total,
    unmapped: unmapped,
    loadedArea: loadedArea,
    loading: loading,
    error: error,
  };
}
