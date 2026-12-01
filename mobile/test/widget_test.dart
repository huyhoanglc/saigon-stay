import "package:flutter_test/flutter_test.dart";

import "package:saigon_stay/models/room.dart";
import "package:saigon_stay/utils/format.dart";

// Test nhỏ cho các hàm thuần (không gọi mạng). Chạy: flutter test
void main() {
  test("formatPrice tách nhóm 3 số", () {
    expect(formatPrice(8200000), "8.200.000 ₫");
    expect(formatPrice(950), "950 ₫");
  });

  test("thumbnailUrl chỉ thêm biến đổi cho ảnh Cloudinary", () {
    expect(
      thumbnailUrl("https://res.cloudinary.com/demo/image/upload/v1/a.jpg", 600),
      "https://res.cloudinary.com/demo/image/upload/w_600,q_auto,f_auto/v1/a.jpg",
    );
    expect(thumbnailUrl("https://example.com/a.jpg", 600), "https://example.com/a.jpg");
  });

  test("Room.fromJson đọc dữ liệu từ API, thiếu trường vẫn không lỗi", () {
    final room = Room.fromJson({
      "_id": "1",
      "code": "P103",
      "layout": "1br",
      "price": 8200000,
      "status": "available",
      "images": [],
      "building": {
        "name": "Lê Văn Sỹ, Quận 3",
        "address": {"street": "Lê Văn Sỹ", "area": "Quận 3", "ward": ""},
      },
    });
    expect(room.displayTitle, "Lê Văn Sỹ, Quận 3 · P103");
    expect(room.coverImage, null);
    expect(room.building.area, "Quận 3");
    expect(room.building.publicAddress, "Lê Văn Sỹ, Quận 3");
    expect(room.hasDiscount, false);
  });

  test("formatShort rút gọn giá giống web", () {
    expect(formatShort(8200000), "8,2tr");
    expect(formatShort(8000000), "8tr");
    expect(formatShort(3500), "3,5k");
    expect(formatShort(950), "950");
  });

  test("Building.fromJson bỏ qua phí chưa có thông tin", () {
    final building = Building.fromJson({
      "fees": {
        "electricity": {"pricing": "fixed", "amount": 3500, "unit": "kwh"},
        "water": {"pricing": "state"},
        "wifi": {"pricing": ""},
      },
    });
    expect(building.fees.length, 2);
    expect(building.fees["water"]!.isStatePrice, true);
  });
}
