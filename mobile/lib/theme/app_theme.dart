import "package:material_ui/material_ui.dart";

// Màu thương hiệu, giống web
class BrandColors {
  static const Color emerald = Color(0xFF059669); // màu chủ đạo
  static const Color emeraldDark = Color(0xFF047857); // chữ "SaiGon" trong logo
  static const Color emeraldLight = Color(0xFF34D399); // màu chủ đạo trên nền tối
  static const Color hot = Color(0xFFF97316); // orange-500
  static const Color newOpening = Color(0xFF0284C7); // sky-600
  static const Color favorite = Color(0xFFF43F5E); // rose-500
  static const Color upcoming = Color(0xFFD97706); // amber-600
}

// Bo góc dùng chung để giao diện đồng đều
const double radiusCard = 18;
const double radiusInput = 14;

ThemeData buildTheme(Brightness brightness) {
  final bool isDark = brightness == Brightness.dark;

  Color primary = BrandColors.emerald;
  Color background = const Color(0xFFF6F8F7);
  Color surface = Colors.white;
  Color border = const Color(0xFFE2E8F0);
  Color mutedText = const Color(0xFF64748B);
  if (isDark) {
    primary = BrandColors.emeraldLight;
    background = const Color(0xFF0B1210);
    surface = const Color(0xFF131C19);
    border = const Color(0xFF22302B);
    mutedText = const Color(0xFF94A3B8);
  }

  final ColorScheme scheme = ColorScheme.fromSeed(
    seedColor: BrandColors.emerald,
    brightness: brightness,
  ).copyWith(
    primary: primary,
    surface: surface,
    outlineVariant: border,
    onSurfaceVariant: mutedText,
  );

  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: background,
    // Tắt lớp phủ màu mặc định của Material 3 trên thanh tiêu đề khi cuộn, nhìn gọn hơn
    appBarTheme: AppBarTheme(
      backgroundColor: background,
      surfaceTintColor: Colors.transparent,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontSize: 20,
        fontWeight: FontWeight.w700,
        color: scheme.onSurface,
      ),
    ),
    cardTheme: CardThemeData(
      color: surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(radiusCard),
        side: BorderSide(color: border),
      ),
    ),
    dividerTheme: DividerThemeData(color: border, space: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(radiusInput),
        borderSide: BorderSide(color: border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(radiusInput),
        borderSide: BorderSide(color: border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(radiusInput),
        borderSide: BorderSide(color: primary, width: 1.6),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(64, 52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radiusInput)),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(64, 52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radiusInput)),
        side: BorderSide(color: border),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: surface,
      surfaceTintColor: Colors.transparent,
      indicatorColor: primary.withValues(alpha: 0.14),
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) {
          return TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: primary);
        }
        return TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: mutedText);
      }),
    ),
    chipTheme: ChipThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
      side: BorderSide(color: border),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: surface,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}
