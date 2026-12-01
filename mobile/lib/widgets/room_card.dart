import "package:material_ui/material_ui.dart";

import "../models/room.dart";
import "../screens/room_detail_screen.dart";
import "../theme/app_theme.dart";
import "../utils/format.dart";
import "common.dart";

// Mở trang chi tiết phòng (dùng chung cho mọi card)
void openRoom(BuildContext context, Room room) {
  Navigator.of(context).push(MaterialPageRoute(builder: (context) => RoomDetailScreen(room: room)));
}

// Ảnh phòng kèm nhãn: trạng thái (trên trái), Hot (trên phải), nút tim, dòng "Vào ở ngay" (dưới)
class RoomPhoto extends StatelessWidget {
  final Room room;
  final double aspectRatio;
  final int imageWidth;

  const RoomPhoto({super.key, required this.room, this.aspectRatio = 4 / 3, this.imageWidth = 900});

  @override
  Widget build(BuildContext context) {
    final List<Widget> topLeft = [];
    if (room.building.isNewOpening) {
      topLeft.add(
        Pill(
          text: tr(context, "room.newOpening"),
          background: BrandColors.newOpening,
          foreground: Colors.white,
          icon: Icons.auto_awesome_rounded,
        ),
      );
      topLeft.add(const SizedBox(height: 6));
    }
    topLeft.add(StatusPill(room: room));

    // Dòng dưới ảnh: vào ở ngay / trống từ ngày
    String moveIn = tr(context, "room.moveInNow");
    final DateTime? from = room.availableFrom;
    if (room.isUpcoming && from != null) {
      moveIn = tr(context, "room.availableFrom", {"date": formatDate(from)});
    }

    final List<Widget> layers = [
      Positioned.fill(child: NetworkPhoto(url: room.coverImage, width: imageWidth)),
      // Dải tối mờ dưới ảnh để chữ trắng luôn đọc được
      Positioned(
        left: 0,
        right: 0,
        bottom: 0,
        child: Container(
          // Chừa chỗ bên phải cho nút tim
          padding: const EdgeInsets.fromLTRB(12, 28, 56, 10),
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.bottomCenter,
              end: Alignment.topCenter,
              colors: [Color(0xA6000000), Color(0x00000000)],
            ),
          ),
          child: Row(
            children: [
              const Icon(Icons.key_rounded, size: 14, color: Colors.white),
              const SizedBox(width: 4),
              Flexible(
                child: Text(
                  moveIn,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
        ),
      ),
      Positioned(
        left: 12,
        top: 12,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: topLeft),
      ),
      Positioned(right: 10, bottom: 10, child: FavoriteButton(room: room, size: 38)),
    ];
    if (room.isHot) {
      layers.add(
        Positioned(
          right: 12,
          top: 12,
          child: Pill(
            text: tr(context, "room.hot").toUpperCase(),
            background: BrandColors.hot,
            foreground: Colors.white,
            icon: Icons.local_fire_department_rounded,
          ),
        ),
      );
    }

    return AspectRatio(aspectRatio: aspectRatio, child: Stack(children: layers));
  }
}

// Giá thuê "8.200.000 ₫ /tháng" (kèm giá gốc gạch ngang nếu đang giảm)
class PriceText extends StatelessWidget {
  final Room room;
  final double fontSize;
  // Card nhỏ không đủ chỗ cho dòng giá gốc gạch ngang
  final bool showOriginal;
  const PriceText({super.key, required this.room, this.fontSize = 19, this.showOriginal = true});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final List<Widget> lines = [];
    if (room.hasDiscount && showOriginal) {
      lines.add(
        Text(
          formatPrice(room.originalPrice),
          style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant, decoration: TextDecoration.lineThrough),
        ),
      );
    }
    lines.add(
      Text.rich(
        TextSpan(
          children: [
            TextSpan(
              text: formatPrice(room.price),
              style: TextStyle(fontSize: fontSize, fontWeight: FontWeight.w800, color: colors.primary, letterSpacing: -0.3),
            ),
            TextSpan(
              text: " ${tr(context, "room.perMonth")}",
              style: TextStyle(fontSize: 13, color: colors.onSurfaceVariant),
            ),
          ],
        ),
      ),
    );
    return Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: lines);
  }
}

// Dòng "1 phòng ngủ · 25 m² · Quận 3"
String roomMetaLine(BuildContext context, Room room) {
  final List<String> parts = [];
  if (room.layout != "") {
    parts.add(tr(context, "layout.${room.layout}"));
  }
  if (room.size > 0) {
    parts.add("${formatNumber(room.size)} m²");
  }
  if (room.building.area != "") {
    parts.add(room.building.area);
  }
  return parts.join(" · ");
}

// Card lớn cho danh sách dọc
class RoomCard extends StatelessWidget {
  final Room room;
  const RoomCard({super.key, required this.room});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    // Nhãn nhỏ dưới tiêu đề (giống web): đường vào, dài hạn / ngắn hạn
    final List<String> tags = [];
    if (room.building.roadType != "") {
      tags.add(tr(context, "road.${room.building.roadType}"));
    }
    if (room.isLongTerm) {
      tags.add(tr(context, "room.longTerm"));
    } else {
      tags.add(tr(context, "room.shortTerm"));
    }

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => openRoom(context, room),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            RoomPhoto(room: room),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    roomMetaLine(context, room).toUpperCase(),
                    style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 0.4, color: colors.onSurfaceVariant),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    room.displayTitle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleMedium!.copyWith(fontWeight: FontWeight.w700, height: 1.3),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final tag in tags)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            border: Border.all(color: colors.outlineVariant),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(tag, style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  PriceText(room: room),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// Card gọn cho hàng trượt ngang (Hot, Mới 100%, phòng khác cùng tòa)
class RoomCardCompact extends StatelessWidget {
  final Room room;
  final double width;
  const RoomCardCompact({super.key, required this.room, this.width = 260});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SizedBox(
      width: width,
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => openRoom(context, room),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              RoomPhoto(room: room, aspectRatio: 16 / 11, imageWidth: 600),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      room.displayTitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall!.copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      roomMetaLine(context, room),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12, color: theme.colorScheme.onSurfaceVariant),
                    ),
                    const SizedBox(height: 8),
                    PriceText(room: room, fontSize: 16, showOriginal: false),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// Khung chờ có hình dạng giống card thật, hiện lúc đang tải
class RoomCardSkeleton extends StatelessWidget {
  const RoomCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: const Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(aspectRatio: 4 / 3, child: SkeletonBox(height: double.infinity, radius: 0)),
          Padding(
            padding: EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SkeletonBox(width: 140, height: 12),
                SizedBox(height: 10),
                SkeletonBox(height: 18),
                SizedBox(height: 8),
                SkeletonBox(width: 200, height: 18),
                SizedBox(height: 14),
                SkeletonBox(width: 150, height: 22),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
