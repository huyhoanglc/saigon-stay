import { useState, useEffect } from "react";
import { getAdminRooms } from "../api/client";

export function useAdminRooms(options) {
  // Tách ra từng giá trị đơn để bỏ vào mảng phụ thuộc (không bỏ cả object options)
  const building = options.building;
  const status = options.status;
  const q = options.q;
  const hot = options.hot;
  const area = options.area;
  const street = options.street;
  const layout = options.layout;
  const minPrice = options.minPrice;
  const maxPrice = options.maxPrice;
  const needsInfo = options.needsInfo;
  const noImages = options.noImages;
  const sort = options.sort;
  // grouped = true: server gộp các phòng cùng bộ ảnh, mỗi phần tử là { key, rooms: [...] }
  const grouped = options.grouped;
  const page = options.page;
  const reloadKey = options.reloadKey;

  const [rooms, setRooms] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalGroups, setTotalGroups] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false;

    async function fetchRooms() {
      setLoading(true);
      setError(null);

      const params = { page: page };
      if (building) {
        params.building = building;
      }
      if (status) {
        params.status = status;
      }
      if (q) {
        params.q = q;
      }
      if (hot) {
        params.hot = true;
      }
      if (area) {
        params.area = area;
      }
      if (street) {
        params.street = street;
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
      if (needsInfo) {
        params.needsInfo = true;
      }
      if (noImages) {
        params.noImages = true;
      }
      if (sort) {
        params.sort = sort;
      }
      if (grouped) {
        params.grouped = true;
      }

      try {
        const result = await getAdminRooms(params);
        if (!ignore) {
          setRooms(result.items);
          setTotal(result.total);
          setTotalPages(result.totalPages);
          setTotalGroups(result.totalGroups || 0);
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

    fetchRooms();

    return () => {
      ignore = true;
    };
  }, [building, status, q, hot, area, street, layout, minPrice, maxPrice, needsInfo, noImages, sort, grouped, page, reloadKey]);

  return {
    rooms: rooms,
    total: total,
    totalPages: totalPages,
    totalGroups: totalGroups,
    loading: loading,
    error: error,
  };
}
