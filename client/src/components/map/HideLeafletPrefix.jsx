import { useEffect } from "react";
import { useMap } from "react-leaflet";

// Bỏ chữ "Leaflet" + lá cờ ở góc bản đồ (giấy phép BSD của Leaflet không bắt buộc hiện),
// nhưng GIỮ dòng "© OpenStreetMap" do TileLayer khai báo: giấy phép ODbL và chính sách dùng tile
// của OSM yêu cầu ghi nguồn. Sửa thẳng khung ghi nguồn có sẵn của bản đồ (không tạo khung mới)
// nên không bao giờ bị hiện 2 dòng. Đặt bên trong <MapContainer>.
export default function HideLeafletPrefix() {
  const map = useMap();

  useEffect(() => {
    if (map.attributionControl) {
      map.attributionControl.setPrefix(false);
    }
  }, [map]);

  return null;
}
