// Dữ liệu phòng và tòa nhà đọc từ API công khai (GET /api/rooms, GET /api/rooms/:id).
// API công khai không bao giờ trả số nhà, liên hệ chủ nhà hay hoa hồng, nên ở đây cũng không có.

// 1 loại phí dịch vụ: giá cố định (amount + unit) hoặc giá nhà nước ("state")
class Fee {
  final String pricing;
  final int amount;
  final String unit;

  Fee({required this.pricing, required this.amount, required this.unit});

  factory Fee.fromJson(Map<String, dynamic> json) {
    return Fee(
      pricing: readString(json["pricing"]),
      amount: readInt(json["amount"]),
      unit: readString(json["unit"]),
    );
  }

  bool get isStatePrice {
    return pricing == "state";
  }
}

class Building {
  final String id;
  final String name;
  final String street;
  final String ward;
  final String area;
  final String roadType;
  final bool isDeadEnd;
  final int floors;
  final bool hasElevator;
  final String parking;
  final bool hasSecurity;
  final bool hasFireSafety;
  final bool petAllowed;
  final int cleaningPerWeek;
  final bool freeHours;
  final bool isNewOpening;
  final String description;
  final List<String> images;
  // Chỉ chứa các loại phí có thông tin, key là "electricity", "water"...
  final Map<String, Fee> fees;

  Building({
    required this.id,
    required this.name,
    required this.street,
    required this.ward,
    required this.area,
    required this.roadType,
    required this.isDeadEnd,
    required this.floors,
    required this.hasElevator,
    required this.parking,
    required this.hasSecurity,
    required this.hasFireSafety,
    required this.petAllowed,
    required this.cleaningPerWeek,
    required this.freeHours,
    required this.isNewOpening,
    required this.description,
    required this.images,
    required this.fees,
  });

  factory Building.fromJson(Map<String, dynamic> json) {
    Map<String, dynamic> address = {};
    if (json["address"] is Map<String, dynamic>) {
      address = json["address"];
    }

    final Map<String, Fee> fees = {};
    if (json["fees"] is Map<String, dynamic>) {
      final Map<String, dynamic> rawFees = json["fees"];
      for (final key in rawFees.keys) {
        final dynamic value = rawFees[key];
        // Phí chưa có thông tin thì bỏ qua (pricing rỗng)
        if (value is Map<String, dynamic> && readString(value["pricing"]) != "") {
          fees[key] = Fee.fromJson(value);
        }
      }
    }

    return Building(
      id: readString(json["_id"]),
      name: readString(json["name"]),
      street: readString(address["street"]),
      ward: readString(address["ward"]),
      area: readString(address["area"]),
      roadType: readString(json["roadType"]),
      isDeadEnd: json["isDeadEnd"] == true,
      floors: readInt(json["floors"]),
      hasElevator: json["hasElevator"] == true,
      parking: readString(json["parking"]),
      hasSecurity: json["hasSecurity"] == true,
      hasFireSafety: json["hasFireSafety"] == true,
      petAllowed: json["petAllowed"] == true,
      cleaningPerWeek: readInt(json["cleaningPerWeek"]),
      freeHours: json["freeHours"] == true,
      isNewOpening: json["isNewOpening"] == true,
      description: readString(json["description"]),
      images: readStringList(json["images"]),
      fees: fees,
    );
  }

  // "Lê Văn Sỹ, Phường 13, Quận 3" (không có số nhà)
  String get publicAddress {
    final List<String> parts = [];
    if (street != "") {
      parts.add(street);
    }
    if (ward != "") {
      parts.add(ward);
    }
    if (area != "") {
      parts.add(area);
    }
    return parts.join(", ");
  }
}

class Room {
  final String id;
  final String code;
  final String title;
  final String description;
  final int floor;
  final bool hasFloor;
  // Có thể rỗng (phòng nhập từ Excel), nhưng phòng hiện lên app thì luôn có
  final String layout;
  final bool separateKitchen;
  final double size;
  final int maxOccupants;
  final String window;
  final String furniture;
  final bool privateWasher;
  final int price;
  final int originalPrice;
  final double depositMonths;
  final int minLeaseMonths;
  final List<String> images;
  final String status;
  final DateTime? availableFrom;
  final bool isHot;
  final Building building;
  // JSON gốc, để lưu phòng vào danh sách Quan tâm rồi đọc lại khi mở app
  final Map<String, dynamic> raw;

  Room({
    required this.id,
    required this.code,
    required this.title,
    required this.description,
    required this.floor,
    required this.hasFloor,
    required this.layout,
    required this.separateKitchen,
    required this.size,
    required this.maxOccupants,
    required this.window,
    required this.furniture,
    required this.privateWasher,
    required this.price,
    required this.originalPrice,
    required this.depositMonths,
    required this.minLeaseMonths,
    required this.images,
    required this.status,
    required this.availableFrom,
    required this.isHot,
    required this.building,
    required this.raw,
  });

  // Chuyển JSON từ server thành Room. Trường nào thiếu thì dùng giá trị mặc định cho an toàn.
  factory Room.fromJson(Map<String, dynamic> json) {
    Map<String, dynamic> building = {};
    if (json["building"] is Map<String, dynamic>) {
      building = json["building"];
    }

    DateTime? availableFrom;
    if (json["availableFrom"] is String) {
      availableFrom = DateTime.tryParse(json["availableFrom"]);
    }

    return Room(
      id: readString(json["_id"]),
      code: readString(json["code"]),
      title: readString(json["title"]),
      description: readString(json["description"]),
      floor: readInt(json["floor"]),
      hasFloor: json["floor"] is num,
      layout: readString(json["layout"]),
      separateKitchen: json["separateKitchen"] == true,
      size: readDouble(json["size"]),
      maxOccupants: readInt(json["maxOccupants"]),
      window: readString(json["window"]),
      furniture: readString(json["furniture"]),
      privateWasher: json["privateWasher"] == true,
      price: readInt(json["price"]),
      originalPrice: readInt(json["originalPrice"]),
      depositMonths: readDouble(json["depositMonths"]),
      minLeaseMonths: readInt(json["minLeaseMonths"]),
      images: readStringList(json["images"]),
      status: readString(json["status"]),
      availableFrom: availableFrom,
      isHot: json["isHot"] == true,
      building: Building.fromJson(building),
      raw: json,
    );
  }

  // Tiêu đề hiển thị: chưa có tiêu đề thì ghép "tên tòa · mã phòng" (giống web)
  String get displayTitle {
    if (title != "") {
      return title;
    }
    return "${building.name} · $code";
  }

  // Ảnh bìa (ảnh đầu tiên), chưa có ảnh thì null
  String? get coverImage {
    if (images.isEmpty) {
      return null;
    }
    return images[0];
  }

  bool get hasDiscount {
    return originalPrice > price;
  }

  bool get isUpcoming {
    return status == "upcoming";
  }

  // Hợp đồng từ 6 tháng trở lên là dài hạn (giống nhãn trên web)
  bool get isLongTerm {
    return minLeaseMonths >= 6;
  }
}

// 1 trang kết quả: { items, total, page, totalPages }
class RoomPage {
  final List<Room> items;
  final int total;
  final int page;
  final int totalPages;

  RoomPage({
    required this.items,
    required this.total,
    required this.page,
    required this.totalPages,
  });

  factory RoomPage.fromJson(Map<String, dynamic> json) {
    final List<Room> items = [];
    if (json["items"] is List) {
      for (final item in json["items"]) {
        if (item is Map<String, dynamic>) {
          items.add(Room.fromJson(item));
        }
      }
    }
    return RoomPage(
      items: items,
      total: readInt(json["total"]),
      page: readInt(json["page"]),
      totalPages: readInt(json["totalPages"]),
    );
  }
}

// ===== Đọc giá trị an toàn từ JSON (sai kiểu hoặc thiếu thì về giá trị mặc định) =====

String readString(dynamic value) {
  if (value is String) {
    return value;
  }
  return "";
}

int readInt(dynamic value) {
  if (value is num) {
    return value.toInt();
  }
  return 0;
}

double readDouble(dynamic value) {
  if (value is num) {
    return value.toDouble();
  }
  return 0;
}

List<String> readStringList(dynamic value) {
  final List<String> result = [];
  if (value is List) {
    for (final item in value) {
      if (item is String) {
        result.add(item);
      }
    }
  }
  return result;
}
