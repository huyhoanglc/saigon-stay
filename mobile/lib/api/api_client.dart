import "dart:convert";
import "dart:typed_data";

import "package:flutter_secure_storage/flutter_secure_storage.dart";
import "package:http/http.dart" as http;

import "../config.dart";
import "../models/room.dart";
import "../models/user.dart";

// Lỗi khi gọi API. code giống mã lỗi server trả về (vd "INVALID_CREDENTIALS"),
// "NETWORK_ERROR" khi không kết nối được, "UNKNOWN" khi không đọc được phản hồi.
class ApiException implements Exception {
  final String code;
  ApiException(this.code);

  @override
  String toString() {
    return "ApiException($code)";
  }
}

// Server Render gói Free có thể đang "ngủ", lần gọi đầu mất tới ~50 giây, nên chờ lâu một chút
const Duration requestTimeout = Duration(seconds: 60);

// ===== Phiên đăng nhập =====
// Access token (15 phút) chỉ giữ trong bộ nhớ. Refresh token (30 ngày) lưu trong
// Keychain (iOS) / Keystore (Android) qua flutter_secure_storage, tắt app mở lại vẫn còn.
class Session {
  static const FlutterSecureStorage storage = FlutterSecureStorage();
  static const String refreshKey = "refresh_token";

  static String? accessToken;
  static String? refreshToken;

  static Future<void> load() async {
    refreshToken = await storage.read(key: refreshKey);
  }

  static Future<void> save(String access, String refresh) async {
    accessToken = access;
    refreshToken = refresh;
    await storage.write(key: refreshKey, value: refresh);
  }

  static Future<void> clear() async {
    accessToken = null;
    refreshToken = null;
    await storage.delete(key: refreshKey);
  }

  static bool get hasSession {
    return refreshToken != null;
  }
}

// Gọi API. Tự gắn header "X-Client: mobile" (server trả token trong JSON thay vì cookie)
// và "Authorization: Bearer ..." nếu đã đăng nhập.
// Gặp 401 thì xin access token mới bằng refresh token rồi gọi lại đúng 1 lần (giống web).
Future<dynamic> request(
  String method,
  String path, {
  Map<String, String> query = const {},
  Map<String, dynamic>? body,
  bool allowRefresh = true,
}) async {
  Uri uri = Uri.parse(apiBaseUrl + path);
  if (query.isNotEmpty) {
    uri = uri.replace(queryParameters: query);
  }

  final Map<String, String> headers = {"X-Client": "mobile"};
  if (body != null) {
    headers["Content-Type"] = "application/json";
  }
  if (Session.accessToken != null) {
    headers["Authorization"] = "Bearer ${Session.accessToken}";
  }

  String? encodedBody;
  if (body != null) {
    encodedBody = jsonEncode(body);
  }

  http.Response response;
  final http.Client client = http.Client();
  try {
    final http.Request req = http.Request(method, uri);
    req.headers.addAll(headers);
    if (encodedBody != null) {
      req.body = encodedBody;
    }
    final http.StreamedResponse streamed = await client.send(req).timeout(requestTimeout);
    response = await http.Response.fromStream(streamed);
  } catch (error) {
    throw ApiException("NETWORK_ERROR");
  } finally {
    // Đọc xong phản hồi thì đóng kết nối
    client.close();
  }

  // Access token hết hạn: làm mới phiên rồi thử lại 1 lần
  if (response.statusCode == 401 && allowRefresh && Session.refreshToken != null) {
    final bool refreshed = await refreshSession();
    if (refreshed) {
      return request(method, path, query: query, body: body, allowRefresh: false);
    }
  }

  // Đọc bằng utf8 để không lỗi dấu tiếng Việt
  dynamic data;
  try {
    data = jsonDecode(utf8.decode(response.bodyBytes));
  } catch (error) {
    throw ApiException("UNKNOWN");
  }

  if (response.statusCode < 200 || response.statusCode >= 300) {
    // Server luôn trả lỗi dạng { code, message }
    if (data is Map<String, dynamic> && data["code"] is String) {
      throw ApiException(data["code"]);
    }
    throw ApiException("UNKNOWN");
  }
  return data;
}

// Lưu token từ phản hồi đăng nhập / đăng ký / đổi mật khẩu (có accessToken + refreshToken)
Future<void> saveTokensFrom(dynamic data) async {
  if (data is Map<String, dynamic> && data["accessToken"] is String && data["refreshToken"] is String) {
    await Session.save(data["accessToken"], data["refreshToken"]);
  }
}

// Xin cặp token mới bằng refresh token. Thất bại (hết hạn, đã đăng xuất nơi khác) thì xoá phiên.
Future<bool> refreshSession() async {
  final String? token = Session.refreshToken;
  if (token == null) {
    return false;
  }
  try {
    final data = await request("POST", "/auth/refresh", body: {"refreshToken": token}, allowRefresh: false);
    await saveTokensFrom(data);
    return true;
  } on ApiException {
    await Session.clear();
    return false;
  }
}

// ===== Phòng =====

// Điều kiện lọc danh sách phòng (giống query của web)
class RoomQuery {
  String area = "";
  String layout = "";
  int minPrice = 0;
  int maxPrice = 0;
  String sort = "newest";
  bool hot = false;
  bool newOpening = false;
  String building = "";
  String exclude = "";

  // Số bộ lọc đang bật (hiện trên nút "Bộ lọc"), không tính sắp xếp
  int get activeCount {
    int count = 0;
    if (area != "") {
      count = count + 1;
    }
    if (layout != "") {
      count = count + 1;
    }
    if (minPrice > 0 || maxPrice > 0) {
      count = count + 1;
    }
    return count;
  }

  RoomQuery copy() {
    final RoomQuery result = RoomQuery();
    result.area = area;
    result.layout = layout;
    result.minPrice = minPrice;
    result.maxPrice = maxPrice;
    result.sort = sort;
    result.hot = hot;
    result.newOpening = newOpening;
    result.building = building;
    result.exclude = exclude;
    return result;
  }

  Map<String, String> toQuery(int page, int limit) {
    final Map<String, String> query = {"page": page.toString(), "limit": limit.toString(), "sort": sort};
    if (area != "") {
      query["area"] = area;
    }
    if (layout != "") {
      query["layout"] = layout;
    }
    if (minPrice > 0) {
      query["minPrice"] = minPrice.toString();
    }
    if (maxPrice > 0) {
      query["maxPrice"] = maxPrice.toString();
    }
    if (hot) {
      query["hot"] = "true";
    }
    if (newOpening) {
      query["newOpening"] = "true";
    }
    if (building != "") {
      query["building"] = building;
    }
    if (exclude != "") {
      query["exclude"] = exclude;
    }
    return query;
  }
}

Future<RoomPage> fetchRooms(RoomQuery filter, int page, {int limit = roomsPerPage}) async {
  final data = await request("GET", "/rooms", query: filter.toQuery(page, limit));
  return RoomPage.fromJson(data);
}

Future<Room> fetchRoom(String id) async {
  final data = await request("GET", "/rooms/$id");
  return Room.fromJson(data);
}

// Gửi yêu cầu tư vấn. Ô "website" là ô bẫy bot của web, app luôn để trống.
Future<void> sendInquiry({
  required String roomId,
  required String name,
  required String phone,
  required String note,
  required String staffCode,
}) async {
  await request("POST", "/inquiries", body: {
    "room": roomId,
    "name": name,
    "phone": phone,
    "note": note,
    "staffCode": staffCode,
    "website": "",
  });
}

// ===== Tài khoản =====

AppUser readUser(dynamic data) {
  if (data is Map<String, dynamic> && data["user"] is Map<String, dynamic>) {
    return AppUser.fromJson(data["user"]);
  }
  if (data is Map<String, dynamic>) {
    return AppUser.fromJson(data);
  }
  throw ApiException("UNKNOWN");
}

Future<AppUser> login(String email, String password) async {
  final data = await request("POST", "/auth/login", body: {"email": email, "password": password}, allowRefresh: false);
  await saveTokensFrom(data);
  return readUser(data);
}

Future<AppUser> register(String name, String email, String password) async {
  final data = await request(
    "POST",
    "/auth/register",
    body: {"name": name, "email": email, "password": password},
    allowRefresh: false,
  );
  await saveTokensFrom(data);
  return readUser(data);
}

Future<void> forgotPassword(String email) async {
  await request("POST", "/auth/forgot-password", body: {"email": email}, allowRefresh: false);
}

// Lấy thông tin tài khoản. Chưa có access token (vừa mở app) thì xin token mới trước.
Future<AppUser> fetchMe() async {
  if (Session.accessToken == null) {
    final bool ok = await refreshSession();
    if (!ok) {
      throw ApiException("UNAUTHORIZED");
    }
  }
  final data = await request("GET", "/auth/me");
  return readUser(data);
}

// Đăng xuất: báo server vô hiệu hoá token, dù lỗi mạng vẫn xoá phiên trên máy
Future<void> logout() async {
  final String? token = Session.refreshToken;
  try {
    if (token != null) {
      await request("POST", "/auth/logout", body: {"refreshToken": token}, allowRefresh: false);
    }
  } on ApiException {
    // Bỏ qua: phiên trên máy vẫn bị xoá bên dưới
  }
  await Session.clear();
}

Future<AppUser> updateProfile({required String name, required String phone, String? avatar}) async {
  final Map<String, dynamic> body = {"name": name, "phone": phone};
  if (avatar != null) {
    body["avatar"] = avatar;
  }
  final data = await request("PATCH", "/profile", body: body);
  return readUser(data);
}

// Đổi mật khẩu: server đăng xuất các thiết bị khác và cấp token mới cho máy này
Future<AppUser> changePassword(String currentPassword, String newPassword) async {
  final data = await request(
    "POST",
    "/profile/password",
    body: {"currentPassword": currentPassword, "newPassword": newPassword},
  );
  await saveTokensFrom(data);
  return readUser(data);
}

Future<void> deleteAccount(String currentPassword) async {
  await request("DELETE", "/profile", body: {"currentPassword": currentPassword});
  await Session.clear();
}

// Upload ảnh đại diện: xin chữ ký ở server rồi gửi thẳng lên Cloudinary (giống web).
// Trả về link ảnh để lưu vào hồ sơ.
Future<String> uploadAvatar(Uint8List bytes, String fileName) async {
  final sign = await request("POST", "/profile/avatar-signature");
  if (sign is! Map<String, dynamic>) {
    throw ApiException("UPLOAD_FAILED");
  }

  final Uri uploadUri = Uri.parse("https://api.cloudinary.com/v1_1/${sign["cloudName"]}/image/upload");
  final http.MultipartRequest upload = http.MultipartRequest("POST", uploadUri);
  upload.fields["api_key"] = sign["apiKey"].toString();
  upload.fields["timestamp"] = sign["timestamp"].toString();
  upload.fields["folder"] = sign["folder"].toString();
  upload.fields["signature"] = sign["signature"].toString();
  upload.files.add(http.MultipartFile.fromBytes("file", bytes, filename: fileName));

  try {
    final http.StreamedResponse streamed = await upload.send().timeout(requestTimeout);
    final http.Response response = await http.Response.fromStream(streamed);
    final dynamic data = jsonDecode(utf8.decode(response.bodyBytes));
    if (response.statusCode == 200 && data is Map<String, dynamic> && data["secure_url"] is String) {
      return data["secure_url"];
    }
  } catch (error) {
    throw ApiException("UPLOAD_FAILED");
  }
  throw ApiException("UPLOAD_FAILED");
}
