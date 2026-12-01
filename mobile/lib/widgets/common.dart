import "package:cached_network_image/cached_network_image.dart";
import "package:material_ui/material_ui.dart";

import "../models/room.dart";
import "../state/app_state.dart";
import "../theme/app_theme.dart";
import "../utils/format.dart";

// Dịch nhanh trong giao diện: tr(context, "room.hot")
String tr(BuildContext context, String key, [Map<String, Object> params = const {}]) {
  return AppScope.of(context).t(key, params);
}

// Logo SaiGon Stay (ảnh PNG xuất từ brand/logo-icon.svg), tự đổi bản sáng / tối
class AppLogo extends StatelessWidget {
  final double size;
  const AppLogo({super.key, this.size = 36});

  @override
  Widget build(BuildContext context) {
    String asset = "assets/images/logo_light.png";
    if (Theme.of(context).brightness == Brightness.dark) {
      asset = "assets/images/logo_dark.png";
    }
    return Image.asset(asset, width: size, height: size);
  }
}

// Ảnh từ mạng có lưu đệm trên máy (mở lại không phải tải lại).
// Ảnh Cloudinary tự lấy bản nhỏ theo [width] để nhẹ hơn.
class NetworkPhoto extends StatelessWidget {
  final String? url;
  final int width;
  final BoxFit fit;

  const NetworkPhoto({super.key, required this.url, this.width = 800, this.fit = BoxFit.cover});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final Widget placeholder = Container(
      color: colors.surfaceContainerHighest,
      alignment: Alignment.center,
      child: Icon(Icons.apartment_rounded, size: 40, color: colors.onSurfaceVariant.withValues(alpha: 0.6)),
    );

    final String? link = url;
    if (link == null || link == "") {
      return placeholder;
    }
    return CachedNetworkImage(
      imageUrl: thumbnailUrl(link, width),
      fit: fit,
      fadeInDuration: const Duration(milliseconds: 200),
      placeholder: (context, value) => Container(color: colors.surfaceContainerHighest),
      errorWidget: (context, value, error) => placeholder,
    );
  }
}

// Nhãn nhỏ bo góc (trạng thái, Hot, New 100%)
class Pill extends StatelessWidget {
  final String text;
  final Color background;
  final Color foreground;
  final IconData? icon;

  const Pill({super.key, required this.text, required this.background, required this.foreground, this.icon});

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [];
    final IconData? pillIcon = icon;
    if (pillIcon != null) {
      children.add(Icon(pillIcon, size: 12, color: foreground));
      children.add(const SizedBox(width: 3));
    }
    children.add(
      Text(text, style: TextStyle(color: foreground, fontSize: 11, fontWeight: FontWeight.w700, height: 1.2)),
    );
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(8)),
      child: Row(mainAxisSize: MainAxisSize.min, children: children),
    );
  }
}

// Nhãn trạng thái phòng: "Còn trống · 202" (xanh) hoặc "Sắp trống · 202" (cam)
class StatusPill extends StatelessWidget {
  final Room room;
  const StatusPill({super.key, required this.room});

  @override
  Widget build(BuildContext context) {
    String text = tr(context, "room.available");
    Color color = BrandColors.emeraldDark;
    if (room.isUpcoming) {
      text = tr(context, "room.upcoming");
      color = BrandColors.upcoming;
    }
    return Pill(text: "$text · ${room.code}", background: Colors.white, foreground: color);
  }
}

// Nút tim "Quan tâm" tròn, đặt trên ảnh phòng
class FavoriteButton extends StatelessWidget {
  final Room room;
  final double size;
  const FavoriteButton({super.key, required this.room, this.size = 40});

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);
    final bool saved = state.isFavorite(room.id);

    IconData icon = Icons.favorite_border_rounded;
    Color color = const Color(0xFF334155);
    String label = tr(context, "favorites.add");
    if (saved) {
      icon = Icons.favorite_rounded;
      color = BrandColors.favorite;
      label = tr(context, "favorites.remove");
    }

    return Semantics(
      button: true,
      label: label,
      child: Material(
        color: Colors.white.withValues(alpha: 0.92),
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: () => state.toggleFavorite(room),
          child: SizedBox(width: size, height: size, child: Icon(icon, color: color, size: size * 0.52)),
        ),
      ),
    );
  }
}

// Khối xám nhấp nháy nhẹ, dùng làm khung chờ (skeleton) lúc đang tải
class SkeletonBox extends StatefulWidget {
  final double? width;
  final double height;
  final double radius;
  const SkeletonBox({super.key, this.width, required this.height, this.radius = 10});

  @override
  State<SkeletonBox> createState() => _SkeletonBoxState();
}

class _SkeletonBoxState extends State<SkeletonBox> with SingleTickerProviderStateMixin {
  late final AnimationController controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  )..repeat(reverse: true);

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final Color base = Theme.of(context).colorScheme.surfaceContainerHighest;
    return FadeTransition(
      opacity: Tween<double>(begin: 0.45, end: 1).animate(controller),
      child: Container(
        width: widget.width,
        height: widget.height,
        decoration: BoxDecoration(color: base, borderRadius: BorderRadius.circular(widget.radius)),
      ),
    );
  }
}

// Màn hình trống / lỗi: icon tròn, tiêu đề, mô tả, nút (tuỳ chọn)
class MessageView extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? message;
  final String? actionLabel;
  final VoidCallback? onAction;

  const MessageView({
    super.key,
    required this.icon,
    required this.title,
    this.message,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final List<Widget> children = [
      Container(
        width: 72,
        height: 72,
        decoration: BoxDecoration(
          color: theme.colorScheme.primary.withValues(alpha: 0.1),
          shape: BoxShape.circle,
        ),
        child: Icon(icon, size: 34, color: theme.colorScheme.primary),
      ),
      const SizedBox(height: 16),
      Text(title, textAlign: TextAlign.center, style: theme.textTheme.titleMedium!.copyWith(fontWeight: FontWeight.w700)),
    ];
    final String? text = message;
    if (text != null) {
      children.add(const SizedBox(height: 6));
      children.add(
        Text(
          text,
          textAlign: TextAlign.center,
          style: theme.textTheme.bodyMedium!.copyWith(color: theme.colorScheme.onSurfaceVariant),
        ),
      );
    }
    final String? label = actionLabel;
    if (label != null && onAction != null) {
      children.add(const SizedBox(height: 20));
      children.add(SizedBox(width: 220, child: FilledButton(onPressed: onAction, child: Text(label))));
    }
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(mainAxisSize: MainAxisSize.min, children: children),
      ),
    );
  }
}

// Tiêu đề 1 khu vực trên trang chủ, có nút "Xem tất cả" (tuỳ chọn)
class SectionHeader extends StatelessWidget {
  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  const SectionHeader({super.key, required this.title, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final List<Widget> children = [
      Expanded(
        child: Text(title, style: theme.textTheme.titleLarge!.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.3)),
      ),
    ];
    final String? label = actionLabel;
    if (label != null && onAction != null) {
      children.add(TextButton(onPressed: onAction, child: Text(label)));
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 12, 8),
      child: Row(children: children),
    );
  }
}

// Hiện thông báo ngắn ở cuối màn hình
void showMessage(BuildContext context, String text) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
}
