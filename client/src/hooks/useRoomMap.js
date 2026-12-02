import { useState, useEffect } from "react";
import { getRoomMap } from "../api/client";

// Lấy ghim bản đồ theo bộ lọc. Mỗi ghim là 1 đường + phường: { street, ward, area, lat, lng, count, minPrice }
export function useRoomMap(options) {
  const area = options.area;
  const layout = options.layout;
  const minPrice = options.minPrice;
  const maxPrice = options.maxPrice;

  const [pins, setPins] = useState([]);
  const [total, setTotal] = useState(0);
  const [unmapped, setUnmapped] = useState(0);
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
        const result = await getRoomMap(params);
        if (!ignore) {
          setPins(result.pins);
          setTotal(result.total);
          setUnmapped(result.unmapped);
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
  }, [area, layout, minPrice, maxPrice]);

  return {
    pins: pins,
    total: total,
    unmapped: unmapped,
    loading: loading,
    error: error,
  };
}
