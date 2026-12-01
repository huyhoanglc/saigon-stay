import "room.dart";

// Người dùng đang đăng nhập, đọc từ GET /api/auth/me (server không bao giờ trả mật khẩu hay googleId)
class AppUser {
  final String id;
  final String name;
  final String email;
  final String role;
  final String phone;
  final String avatar;
  final bool hasPassword;
  final bool google;
  final bool zalo;

  AppUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.phone,
    required this.avatar,
    required this.hasPassword,
    required this.google,
    required this.zalo,
  });

  factory AppUser.fromJson(Map<String, dynamic> json) {
    return AppUser(
      id: readString(json["id"]),
      name: readString(json["name"]),
      email: readString(json["email"]),
      role: readString(json["role"]),
      phone: readString(json["phone"]),
      avatar: readString(json["avatar"]),
      hasPassword: json["hasPassword"] == true,
      google: json["google"] == true,
      zalo: json["zalo"] == true,
    );
  }

  bool get isGuest {
    return role == "guest";
  }

  // Chữ cái đầu của tên, để hiện thay ảnh đại diện khi chưa có ảnh
  String get initials {
    final List<String> words = name.trim().split(RegExp(r"\s+"));
    if (words.isEmpty || words[0] == "") {
      return "?";
    }
    if (words.length == 1) {
      return words[0][0].toUpperCase();
    }
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }
}
