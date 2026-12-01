// Bản dịch có sẵn của Material lấy từ material_ui, còn Widgets / Cupertino vẫn lấy từ flutter_localizations
import "package:flutter_localizations/flutter_localizations.dart"
    // ignore: deprecated_member_use
    show GlobalCupertinoLocalizations, GlobalWidgetsLocalizations;
import "package:material_ui/material_ui.dart";

import "screens/main_shell.dart";
import "state/app_state.dart";
import "theme/app_theme.dart";

Future<void> main() async {
  // Đọc cài đặt đã lưu (ngôn ngữ, giao diện, danh sách quan tâm, phiên đăng nhập) trước khi vẽ giao diện
  WidgetsFlutterBinding.ensureInitialized();
  final AppState state = AppState();
  await state.init();
  runApp(AppScope(state: state, child: const SaigonStayApp()));
}

class SaigonStayApp extends StatelessWidget {
  const SaigonStayApp({super.key});

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);
    return MaterialApp(
      title: "SaiGon Stay",
      debugShowCheckedModeBanner: false,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      themeMode: state.themeMode,
      // Ngôn ngữ của các phần có sẵn của Flutter (lịch, nút copy/paste...) theo ngôn ngữ app
      locale: Locale(state.language),
      supportedLocales: const [Locale("vi"), Locale("en")],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        // Chưa cài cupertino_ui nên tạm dùng bản cũ: iOS cần bản dịch Cupertino cho menu copy/paste
        // ignore: deprecated_member_use
        GlobalCupertinoLocalizations.delegate,
      ],
      home: const MainShell(),
    );
  }
}
