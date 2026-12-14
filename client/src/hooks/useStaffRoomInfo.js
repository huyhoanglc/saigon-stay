import { useState, useEffect } from "react";
import { getStaffRoomInfo } from "../api/client";
import { useAuth } from "./useAuth";
import { isStaff } from "../utils/roles";

// Thông tin nội bộ (số nhà, tọa độ thật, liên hệ chủ nhà, hoa hồng) của 1 danh sách phòng.
// Chỉ gọi API khi người đang đăng nhập là nhân viên. Khách thì luôn trả {} và không gọi gì.
// Trả về object { [roomId]: { houseNumber, location, contact, commission } }.
export function useStaffRoomInfo(rooms) {
  const { user } = useAuth();
  let staff = false;
  if (user && isStaff(user.role)) {
    staff = true;
  }

  // Server nhận tối đa 60 id 1 lần (danh sách quan tâm có thể dài hơn: chỉ lấy 60 phòng đầu)
  // Gộp id thành 1 chuỗi để mảng phụ thuộc của useEffect chỉ chứa giá trị đơn
  const ids = [];
  for (const room of rooms) {
    if (ids.length >= 60) {
      break;
    }
    ids.push(room._id);
  }
  const idsKey = ids.join(",");

  // Lưu kèm idsKey: danh sách đổi mà dữ liệu mới chưa về thì không dùng nhầm dữ liệu cũ
  const [result, setResult] = useState({ key: "", items: {} });

  useEffect(() => {
    if (!staff || idsKey === "") {
      return;
    }
    let ignore = false;

    async function fetchInfo() {
      try {
        const data = await getStaffRoomInfo(idsKey);
        if (!ignore) {
          setResult({ key: idsKey, items: data.items });
        }
      } catch {
        // Lỗi thì thôi, thẻ phòng chỉ thiếu phần thông tin nội bộ
      }
    }

    fetchInfo();

    return () => {
      ignore = true;
    };
  }, [staff, idsKey]);

  if (!staff || result.key !== idsKey) {
    return {};
  }
  return result.items;
}
