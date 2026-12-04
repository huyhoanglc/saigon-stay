import { useState, useEffect } from "react";
import { getAdminAi } from "../api/client";

// Dữ liệu tab "Quản lý AI". reloadKey (số) đổi thì tải lại (sau khi thử kết nối / đổi công tắc).
export function useAdminAi(reloadKey) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false;

    async function fetchData() {
      setError(null);
      try {
        const result = await getAdminAi();
        if (!ignore) {
          setData(result);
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

    fetchData();

    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  return { data: data, loading: loading, error: error };
}
