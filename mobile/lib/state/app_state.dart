import "dart:convert";

import "package:material_ui/material_ui.dart";
import "package:shared_preferences/shared_preferences.dart";

import "../api/api_client.dart" as api;
import "../i18n/translator.dart";
import "../models/room.dart";
import "../models/user.dart";

// Trạng thái dùng chung của cả app (giống các Context của web): ngôn ngữ, giao diện sáng/tối,
// danh sách quan tâm, tài khoản đang đăng nhập.
// Tự viết bằng ChangeNotifier có sẵn của Flutter, không dùng thư viện quản lý state.
class AppState extends ChangeNotifier {
  final Translator translator = Translator();
  ThemeMode themeMode = ThemeMode.system;
  List<Room> favorites = [];
  AppUser? user;

  late SharedPreferences prefs;

  // Key lưu trong máy, đặt giống web (localStorage) cho dễ nhớ
  static const String themeKey = "theme";
  static const String languageKey = "language";
  static const String favoritesKey = "favorites";

  // Chạy 1 lần lúc mở app, trước khi hiện giao diện
  Future<void> init() async {
    prefs = await SharedPreferences.getInstance();

    String language = "vi";
    final String? savedLanguage = prefs.getString(languageKey);
    if (savedLanguage == "en") {
      language = "en";
    }
    await translator.load(language);

    final String? savedTheme = prefs.getString(themeKey);
    if (savedTheme == "light") {
      themeMode = ThemeMode.light;
    } else if (savedTheme == "dark") {
      themeMode = ThemeMode.dark;
    }

    loadFavorites();

    // Còn phiên đăng nhập cũ thì lấy lại thông tin tài khoản (không chặn việc mở app)
    await api.Session.load();
    if (api.Session.hasSession) {
      reloadUser();
    }
  }

  // Dịch 1 key, xem Translator
  String t(String key, [Map<String, Object> params = const {}]) {
    return translator.t(key, params);
  }

  String get language {
    return translator.language;
  }

  Future<void> setLanguage(String language) async {
    await translator.load(language);
    await prefs.setString(languageKey, language);
    notifyListeners();
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    themeMode = mode;
    String value = "system";
    if (mode == ThemeMode.light) {
      value = "light";
    } else if (mode == ThemeMode.dark) {
      value = "dark";
    }
    await prefs.setString(themeKey, value);
    notifyListeners();
  }

  // ===== Quan tâm (lưu trên máy, giống web lưu localStorage) =====

  void loadFavorites() {
    final String? text = prefs.getString(favoritesKey);
    if (text == null) {
      return;
    }
    try {
      final dynamic data = jsonDecode(text);
      final List<Room> rooms = [];
      if (data is List) {
        for (final item in data) {
          if (item is Map<String, dynamic>) {
            rooms.add(Room.fromJson(item));
          }
        }
      }
      favorites = rooms;
    } catch (error) {
      // Dữ liệu cũ hỏng thì bỏ, bắt đầu danh sách trống
      favorites = [];
    }
  }

  Future<void> saveFavorites() async {
    final List<Map<String, dynamic>> data = [];
    for (final room in favorites) {
      data.add(room.raw);
    }
    await prefs.setString(favoritesKey, jsonEncode(data));
  }

  bool isFavorite(String roomId) {
    for (final room in favorites) {
      if (room.id == roomId) {
        return true;
      }
    }
    return false;
  }

  Future<void> toggleFavorite(Room room) async {
    if (isFavorite(room.id)) {
      final List<Room> next = [];
      for (final item in favorites) {
        if (item.id != room.id) {
          next.add(item);
        }
      }
      favorites = next;
    } else {
      // Phòng mới quan tâm lên đầu danh sách
      favorites = [room, ...favorites];
    }
    notifyListeners();
    await saveFavorites();
  }

  Future<void> clearFavorites() async {
    favorites = [];
    notifyListeners();
    await saveFavorites();
  }

  // ===== Tài khoản =====

  bool get isLoggedIn {
    return user != null;
  }

  void setUser(AppUser? value) {
    user = value;
    notifyListeners();
  }

  Future<void> reloadUser() async {
    try {
      setUser(await api.fetchMe());
    } on api.ApiException catch (error) {
      // Phiên hết hạn / tài khoản bị khoá thì coi như đã đăng xuất. Lỗi mạng thì giữ nguyên phiên.
      if (error.code != "NETWORK_ERROR") {
        await api.Session.clear();
        setUser(null);
      }
    }
  }

  Future<void> logout() async {
    await api.logout();
    setUser(null);
  }
}

// Đưa AppState xuống mọi màn hình. Màn hình nào gọi AppScope.of(context) thì tự vẽ lại khi state đổi.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) {
    final AppScope? scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    return scope!.notifier!;
  }
}
