import { useState, useEffect } from "react";
import { getActivity } from "../api/client";

// Nhật ký thao tác có lọc + phân trang (trang Nhật ký, và dòng "cập nhật lần cuối" ở form sửa)
export function useAdminActivity(options) {
  // Tách ra từng giá trị đơn để bỏ vào mảng phụ thuộc (không bỏ cả object options)
  const target = options.target;
  const user = options.user;
  const targetId = options.targetId;
  const q = options.q;
  const page = options.page;
  const limit = options.limit;
  // skip = true: không gọi API (vd editor không có quyền xem nhật ký)
  const skip = options.skip;

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [users, setUsers] = useState([]);
  // Số thao tác theo từng tab: { all, building, room, user, inquiry, import }
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(!skip);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (skip) {
      return;
    }
    let ignore = false;

    async function fetchActivity() {
      setLoading(true);
      setError(null);

      const params = { page: page };
      if (target) {
        params.target = target;
      }
      if (user) {
        params.user = user;
      }
      if (targetId) {
        params.targetId = targetId;
      }
      if (q) {
        params.q = q;
      }
      if (limit) {
        params.limit = limit;
      }

      try {
        const result = await getActivity(params);
        if (!ignore) {
          setItems(result.items);
          setTotal(result.total);
          setTotalPages(result.totalPages);
          setUsers(result.users);
          setCounts(result.counts);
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

    fetchActivity();

    return () => {
      ignore = true;
    };
  }, [target, user, targetId, q, page, limit, skip]);

  return {
    items: items,
    total: total,
    totalPages: totalPages,
    users: users,
    counts: counts,
    loading: loading,
    error: error,
  };
}
