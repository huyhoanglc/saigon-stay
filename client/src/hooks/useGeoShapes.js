import { useState, useEffect } from "react";
import { getGeoShape } from "../api/client";
import { splitAreas } from "../utils/areas";

// Lấy hình dạng các khu vực đang lọc để vẽ lên bản đồ: ưu tiên đường → phường → (các) quận.
// Trả về mảng hình dạng (rỗng nếu chưa chọn gì). Khu vực nào server chưa có hình dạng thì bỏ qua,
// không báo lỗi (bản đồ chỉ thiếu viền khu đó).
//   area: 1 hoặc nhiều khu vực, dạng "Quận 3,Quận 10"
//   streetAreas: các khu vực mà đường đang chọn có phòng ("Quận 1,Quận 3"). Lấy hình dạng đường
//     trong TỪNG khu vực đó, để không vẽ lan sang đường trùng tên ở nơi khác (vd Lái Thiêu).
export function useGeoShapes(options) {
  const area = options.area;
  const ward = options.ward;
  const street = options.street;
  const streetAreas = options.streetAreas;

  const [shapes, setShapes] = useState([]);

  useEffect(() => {
    let ignore = false;

    async function fetchShapes() {
      const requests = [];
      if (street && ward) {
        requests.push({ kind: "street", street: street, ward: ward });
      } else if (street) {
        for (const name of splitAreas(streetAreas)) {
          requests.push({ kind: "street", street: street, area: name });
        }
      } else if (ward) {
        requests.push({ kind: "ward", ward: ward });
      } else {
        for (const name of splitAreas(area)) {
          requests.push({ kind: "area", area: name });
        }
      }

      // Tải song song, cái nào lỗi (404, lỗi mạng) thì thành null rồi bỏ đi
      const results = await Promise.all(
        requests.map((params) => getGeoShape(params).catch(() => null)),
      );
      const found = [];
      for (const shape of results) {
        if (shape) {
          found.push(shape);
        }
      }
      if (!ignore) {
        setShapes(found);
      }
    }

    fetchShapes();

    return () => {
      ignore = true;
    };
  }, [area, ward, street, streetAreas]);

  return shapes;
}
