import "package:material_ui/material_ui.dart";
import "package:share_plus/share_plus.dart";

import "../api/api_client.dart";
import "../config.dart";
import "../models/room.dart";
import "../state/app_state.dart";
import "../theme/app_theme.dart";
import "../utils/format.dart";
import "../widgets/common.dart";
import "../widgets/cost_estimator.dart";
import "../widgets/room_card.dart";
import "gallery_screen.dart";
import "inquiry_sheet.dart";

// Trang chi tiết phòng. Hiện ngay dữ liệu có sẵn từ card, rồi tải bản đầy đủ
// (phí dịch vụ, mô tả tòa nhà...) từ GET /api/rooms/:id.
class RoomDetailScreen extends StatefulWidget {
  final Room room;
  const RoomDetailScreen({super.key, required this.room});

  @override
  State<RoomDetailScreen> createState() => _RoomDetailScreenState();
}

class _RoomDetailScreenState extends State<RoomDetailScreen> {
  late Room room = widget.room;
  bool notFound = false;
  List<Room> otherRooms = [];
  int photoIndex = 0;

  @override
  void initState() {
    super.initState();
    loadRoom();
    loadOtherRooms();
  }

  Future<void> loadRoom() async {
    try {
      final Room full = await fetchRoom(widget.room.id);
      if (!mounted) {
        return;
      }
      setState(() {
        room = full;
      });
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      // Phòng đã ẩn / đã cho thuê: báo cho khách. Lỗi mạng thì vẫn xem dữ liệu đang có.
      if (error.code == "ROOM_NOT_FOUND") {
        setState(() {
          notFound = true;
        });
      }
    }
  }

  // Các phòng khác cùng tòa nhà (bỏ phòng đang xem)
  Future<void> loadOtherRooms() async {
    if (widget.room.building.id == "") {
      return;
    }
    final RoomQuery query = RoomQuery();
    query.building = widget.room.building.id;
    query.exclude = widget.room.id;
    try {
      final RoomPage result = await fetchRooms(query, 1);
      if (!mounted) {
        return;
      }
      setState(() {
        otherRooms = result.items;
      });
    } on ApiException {
      // Không tải được thì thôi, mục này không bắt buộc
    }
  }

  // Ảnh để xem: ảnh phòng, chưa có thì lấy ảnh tòa nhà
  List<String> get photos {
    if (room.images.isNotEmpty) {
      return room.images;
    }
    return room.building.images;
  }

  void handleOpenGallery() {
    if (photos.isEmpty) {
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute(builder: (context) => GalleryScreen(images: photos, initialIndex: photoIndex)),
    );
  }

  // Chia sẻ: tiêu đề, giá, khu vực và link trang phòng trên web (giống nút chia sẻ của web)
  Future<void> handleShare(BuildContext buttonContext) async {
    final String link = "$publicSiteUrl/rooms/${room.id}";
    final List<String> lines = [room.displayTitle];
    lines.add(tr(context, "share.priceLine", {"price": formatPrice(room.price)}));
    if (room.building.publicAddress != "") {
      lines.add(room.building.publicAddress);
    }
    lines.add(link);

    // iPad cần biết vị trí nút để hiện bảng chia sẻ cạnh nút
    Rect? origin;
    final RenderObject? box = buttonContext.findRenderObject();
    if (box is RenderBox) {
      origin = box.localToGlobal(Offset.zero) & box.size;
    }
    await SharePlus.instance.share(
      ShareParams(text: lines.join("\n"), subject: room.displayTitle, sharePositionOrigin: origin),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);
    final theme = Theme.of(context);

    if (notFound) {
      return Scaffold(
        appBar: AppBar(),
        body: MessageView(
          icon: Icons.domain_disabled_rounded,
          title: tr(context, "detail.notFound"),
          actionLabel: tr(context, "detail.back"),
          onAction: () => Navigator.of(context).pop(),
        ),
      );
    }

    final bool saved = state.isFavorite(room.id);
    IconData heartIcon = Icons.favorite_border_rounded;
    Color? heartColor;
    if (saved) {
      heartIcon = Icons.favorite_rounded;
      heartColor = BrandColors.favorite;
    }

    final List<Widget> sections = [
      buildHeader(theme),
      buildRoomInfo(theme),
      buildAmenities(theme),
      buildFees(theme),
      CostEstimator(room: room),
      buildDescription(theme),
    ];

    final List<Widget> slivers = [
      SliverAppBar(
        pinned: true,
        expandedHeight: MediaQuery.of(context).size.width * 0.82,
        leading: Padding(padding: const EdgeInsets.all(6), child: roundButton(Icons.arrow_back_rounded, tr(context, "detail.back"), null, () => Navigator.of(context).pop())),
        actions: [
          Builder(
            builder: (buttonContext) => roundButton(Icons.ios_share_rounded, tr(context, "mobile.share"), null, () => handleShare(buttonContext)),
          ),
          const SizedBox(width: 8),
          roundButton(heartIcon, tr(context, saved ? "favorites.remove" : "favorites.add"), heartColor, () => state.toggleFavorite(room)),
          const SizedBox(width: 12),
        ],
        flexibleSpace: FlexibleSpaceBar(background: buildPhotoPager()),
      ),
      SliverPadding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
        sliver: SliverList.separated(
          itemCount: sections.length,
          separatorBuilder: (context, index) => const SizedBox(height: 14),
          itemBuilder: (context, index) => sections[index],
        ),
      ),
    ];

    if (otherRooms.isNotEmpty) {
      slivers.add(
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.only(top: 12, bottom: 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SectionHeader(title: tr(context, "detail.otherRooms")),
                SizedBox(
                  height: 300,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    itemCount: otherRooms.length,
                    separatorBuilder: (context, index) => const SizedBox(width: 12),
                    itemBuilder: (context, index) => RoomCardCompact(room: otherRooms[index]),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }
    slivers.add(const SliverToBoxAdapter(child: SizedBox(height: 16)));

    return Scaffold(
      body: CustomScrollView(slivers: slivers),
      bottomNavigationBar: buildBottomBar(theme),
    );
  }

  // Nút tròn nền trắng mờ trên ảnh (quay lại, chia sẻ, quan tâm)
  Widget roundButton(IconData icon, String label, Color? color, VoidCallback onTap) {
    Color iconColor = const Color(0xFF0F172A);
    if (color != null) {
      iconColor = color;
    }
    return Semantics(
      button: true,
      label: label,
      child: Material(
        color: Colors.white.withValues(alpha: 0.92),
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: SizedBox(width: 40, height: 40, child: Icon(icon, size: 21, color: iconColor)),
        ),
      ),
    );
  }

  // Ảnh trượt ngang + bộ đếm "1 / 8", chạm vào để xem toàn màn hình
  Widget buildPhotoPager() {
    final List<String> list = photos;
    if (list.isEmpty) {
      return const NetworkPhoto(url: null);
    }
    final String counter = tr(context, "mobile.photos", {"index": photoIndex + 1, "total": list.length});
    return Stack(
      children: [
        Positioned.fill(
          child: PageView.builder(
            itemCount: list.length,
            onPageChanged: (value) {
              setState(() {
                photoIndex = value;
              });
            },
            itemBuilder: (context, index) {
              return GestureDetector(onTap: handleOpenGallery, child: NetworkPhoto(url: list[index], width: 1200));
            },
          ),
        ),
        Positioned(
          right: 14,
          bottom: 14,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.6), borderRadius: BorderRadius.circular(999)),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.photo_library_outlined, size: 14, color: Colors.white),
                const SizedBox(width: 5),
                Text(counter, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
              ],
            ),
          ),
        ),
      ],
    );
  }

  // Khung trắng bo góc chứa 1 mục
  Widget sectionCard(ThemeData theme, String title, Widget child) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: theme.textTheme.titleMedium!.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 12),
            child,
          ],
        ),
      ),
    );
  }

  // Nhãn trạng thái, tiêu đề, địa chỉ (không có số nhà), giá
  Widget buildHeader(ThemeData theme) {
    final colors = theme.colorScheme;
    final List<Widget> pills = [StatusPillOutlined(room: room)];
    if (room.isHot) {
      pills.add(
        Pill(
          text: tr(context, "room.hot").toUpperCase(),
          background: BrandColors.hot,
          foreground: Colors.white,
          icon: Icons.local_fire_department_rounded,
        ),
      );
    }
    if (room.building.isNewOpening) {
      pills.add(
        Pill(
          text: tr(context, "room.newOpening"),
          background: BrandColors.newOpening,
          foreground: Colors.white,
          icon: Icons.auto_awesome_rounded,
        ),
      );
    }

    String moveIn = tr(context, "room.moveInNow");
    final DateTime? from = room.availableFrom;
    if (room.isUpcoming && from != null) {
      moveIn = tr(context, "room.availableFrom", {"date": formatDate(from)});
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(spacing: 6, runSpacing: 6, children: pills),
        const SizedBox(height: 12),
        Text(
          room.displayTitle,
          style: theme.textTheme.headlineSmall!.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.4, height: 1.25),
        ),
        const SizedBox(height: 8),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(Icons.place_outlined, size: 18, color: colors.primary),
            const SizedBox(width: 6),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(room.building.publicAddress, style: const TextStyle(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 2),
                  Text(tr(context, "mobile.addressHidden"), style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Icon(Icons.key_rounded, size: 18, color: colors.primary),
            const SizedBox(width: 6),
            Text(moveIn, style: const TextStyle(fontWeight: FontWeight.w600)),
          ],
        ),
        const SizedBox(height: 14),
        PriceText(room: room, fontSize: 24),
      ],
    );
  }

  // Bảng thông tin phòng: 2 cột nhãn / giá trị
  Widget buildRoomInfo(ThemeData theme) {
    String sizeText = tr(context, "detail.updating");
    if (room.size > 0) {
      sizeText = "${formatNumber(room.size)} m²";
    }
    String floorText = "—";
    if (room.hasFloor && room.floor == 0) {
      floorText = tr(context, "detail.groundFloor");
    } else if (room.hasFloor) {
      floorText = room.floor.toString();
    }
    String layoutText = tr(context, "detail.updating");
    if (room.layout != "") {
      layoutText = tr(context, "layout.${room.layout}");
    }

    final List<List<String>> rows = [
      [tr(context, "detail.roomCode"), room.code],
      [tr(context, "filters.layout"), layoutText],
      [tr(context, "detail.size"), sizeText],
      [tr(context, "detail.floor"), floorText],
    ];
    if (room.maxOccupants > 0) {
      rows.add([tr(context, "detail.maxOccupants"), tr(context, "detail.people", {"count": room.maxOccupants})]);
    }
    if (room.window != "") {
      rows.add([tr(context, "detail.window"), tr(context, "window.${room.window}")]);
    }
    if (room.furniture != "") {
      rows.add([tr(context, "detail.furniture"), tr(context, "furniture.${room.furniture}")]);
    }
    rows.add([tr(context, "detail.separateKitchen"), yesNo(room.separateKitchen)]);
    rows.add([tr(context, "detail.privateWasher"), yesNo(room.privateWasher)]);
    if (room.depositMonths > 0) {
      rows.add([tr(context, "detail.deposit"), tr(context, "detail.months", {"count": formatNumber(room.depositMonths)})]);
    }
    if (room.minLeaseMonths > 0) {
      rows.add([tr(context, "detail.minLease"), tr(context, "detail.months", {"count": room.minLeaseMonths})]);
    }

    final List<Widget> children = [];
    for (int i = 0; i < rows.length; i++) {
      if (i > 0) {
        children.add(Divider(height: 1, color: theme.colorScheme.outlineVariant.withValues(alpha: 0.6)));
      }
      children.add(
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(
            children: [
              Expanded(child: Text(rows[i][0], style: TextStyle(color: theme.colorScheme.onSurfaceVariant))),
              Flexible(child: Text(rows[i][1], textAlign: TextAlign.right, style: const TextStyle(fontWeight: FontWeight.w600))),
            ],
          ),
        ),
      );
    }
    return sectionCard(theme, tr(context, "detail.roomInfo"), Column(children: children));
  }

  String yesNo(bool value) {
    if (value) {
      return tr(context, "detail.yes");
    }
    return tr(context, "detail.no");
  }

  // Tiện ích tòa nhà dạng thẻ có icon
  Widget buildAmenities(ThemeData theme) {
    final Building building = room.building;
    final List<Widget> chips = [];

    void addChip(IconData icon, String text) {
      chips.add(AmenityChip(icon: icon, text: text));
    }

    if (building.roadType != "") {
      addChip(Icons.signpost_outlined, tr(context, "road.${building.roadType}"));
    }
    if (building.parking != "") {
      addChip(Icons.two_wheeler_rounded, tr(context, "parking.${building.parking}"));
    }
    if (building.hasElevator) {
      addChip(Icons.elevator_outlined, tr(context, "amenity.elevator"));
    }
    if (building.hasSecurity) {
      addChip(Icons.shield_outlined, tr(context, "amenity.security"));
    }
    if (building.hasFireSafety) {
      addChip(Icons.local_fire_department_outlined, tr(context, "amenity.fireSafety"));
    }
    if (building.petAllowed) {
      addChip(Icons.pets_rounded, tr(context, "amenity.pet"));
    }
    if (building.freeHours) {
      addChip(Icons.schedule_rounded, tr(context, "amenity.freeHours"));
    }
    if (building.cleaningPerWeek > 0) {
      addChip(Icons.cleaning_services_outlined, tr(context, "amenity.cleaning", {"count": building.cleaningPerWeek}));
    }
    if (building.isDeadEnd) {
      addChip(Icons.block_rounded, tr(context, "amenity.deadEnd"));
    }

    if (chips.isEmpty) {
      return const SizedBox.shrink();
    }
    return sectionCard(theme, tr(context, "detail.buildingInfo"), Wrap(spacing: 8, runSpacing: 8, children: chips));
  }

  // Chi phí dịch vụ: "Điện  3.500 ₫ / kWh" hoặc "giá nhà nước"
  Widget buildFees(ThemeData theme) {
    final List<Widget> rows = [];
    for (final key in feeKeys) {
      final Fee? fee = room.building.fees[key];
      if (fee == null) {
        continue;
      }
      String value = tr(context, "room.statePrice");
      if (!fee.isStatePrice) {
        value = "${formatPrice(fee.amount)} / ${tr(context, "unit.${fee.unit}")}";
      }
      rows.add(
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Row(
            children: [
              Icon(feeIcon(key), size: 20, color: theme.colorScheme.primary),
              const SizedBox(width: 10),
              Expanded(child: Text(tr(context, "fee.$key"))),
              Text(value, style: const TextStyle(fontWeight: FontWeight.w600)),
            ],
          ),
        ),
      );
    }

    Widget body = Column(children: rows);
    if (rows.isEmpty) {
      body = Text(tr(context, "detail.noFees"), style: TextStyle(color: theme.colorScheme.onSurfaceVariant));
    }
    return sectionCard(theme, tr(context, "detail.fees"), body);
  }

  IconData feeIcon(String key) {
    if (key == "electricity") {
      return Icons.bolt_rounded;
    }
    if (key == "water") {
      return Icons.water_drop_outlined;
    }
    if (key == "wifi") {
      return Icons.wifi_rounded;
    }
    if (key == "trash") {
      return Icons.delete_outline_rounded;
    }
    if (key == "parking") {
      return Icons.two_wheeler_rounded;
    }
    return Icons.receipt_long_outlined;
  }

  // Mô tả phòng, kèm mô tả tòa nhà nếu có
  Widget buildDescription(ThemeData theme) {
    final List<String> parts = [];
    if (room.description.trim() != "") {
      parts.add(room.description.trim());
    }
    if (room.building.description.trim() != "") {
      parts.add(room.building.description.trim());
    }
    String text = tr(context, "detail.noDescription");
    if (parts.isNotEmpty) {
      text = parts.join("\n\n");
    }
    return sectionCard(theme, tr(context, "detail.description"), Text(text, style: const TextStyle(height: 1.55)));
  }

  // Thanh dưới cùng: giá + nút "Yêu cầu tư vấn"
  Widget buildBottomBar(ThemeData theme) {
    return Container(
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        border: Border(top: BorderSide(color: theme.colorScheme.outlineVariant.withValues(alpha: 0.6))),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          child: Row(
            children: [
              Expanded(child: PriceText(room: room, fontSize: 18)),
              const SizedBox(width: 12),
              FilledButton.icon(
                onPressed: () => showInquirySheet(context, room),
                icon: const Icon(Icons.chat_bubble_outline_rounded, size: 18),
                label: Text(tr(context, "detail.contactNow")),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// Nhãn trạng thái có viền (dùng trên nền trang, không phải trên ảnh)
class StatusPillOutlined extends StatelessWidget {
  final Room room;
  const StatusPillOutlined({super.key, required this.room});

  @override
  Widget build(BuildContext context) {
    String text = tr(context, "room.available");
    Color color = BrandColors.emerald;
    if (room.isUpcoming) {
      text = tr(context, "room.upcoming");
      color = BrandColors.upcoming;
    }
    return Pill(text: "$text · ${room.code}", background: color.withValues(alpha: 0.12), foreground: color);
  }
}

// 1 thẻ tiện ích: icon + chữ
class AmenityChip extends StatelessWidget {
  final IconData icon;
  final String text;
  const AmenityChip({super.key, required this.icon, required this.text});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: colors.primary.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 17, color: colors.primary),
          const SizedBox(width: 6),
          Text(text, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}
