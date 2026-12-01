import "package:material_ui/material_ui.dart";

import "../api/api_client.dart";
import "../models/room.dart";
import "../state/app_state.dart";
import "../widgets/common.dart";
import "../widgets/room_card.dart";
import "filter_sheet.dart";

// Trang chủ: lời chào, hàng "Căn hộ Hot", hàng "Căn hộ mới khai trương",
// rồi danh sách tất cả căn hộ có lọc / sắp xếp, cuộn gần hết thì tự tải tiếp.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  RoomQuery filter = RoomQuery();

  List<Room> hotRooms = [];
  List<Room> newRooms = [];
  List<Room> rooms = [];
  int page = 0;
  int totalPages = 1;
  int total = 0;

  // Lần tải đầu (hiện khung chờ), tải thêm trang sau (vòng xoay cuối danh sách)
  bool loading = true;
  bool loadingMore = false;
  String errorCode = "";

  @override
  void initState() {
    super.initState();
    loadAll();
  }

  // Tải các hàng nổi bật + trang 1 của danh sách cùng lúc
  Future<void> loadAll() async {
    setState(() {
      errorCode = "";
      if (rooms.isEmpty) {
        loading = true;
      }
    });

    final RoomQuery hotQuery = RoomQuery();
    hotQuery.hot = true;
    final RoomQuery newQuery = RoomQuery();
    newQuery.newOpening = true;

    try {
      final results = await Future.wait([
        fetchRooms(hotQuery, 1),
        fetchRooms(newQuery, 1),
        fetchRooms(filter, 1),
      ]);
      // Màn hình đã đóng trong lúc chờ thì thôi, không setState nữa
      if (!mounted) {
        return;
      }
      setState(() {
        hotRooms = results[0].items;
        newRooms = results[1].items;
        rooms = results[2].items;
        page = results[2].page;
        totalPages = results[2].totalPages;
        total = results[2].total;
        loading = false;
      });
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        errorCode = error.code;
        loading = false;
      });
    }
  }

  // Đổi bộ lọc: chỉ tải lại danh sách (các hàng nổi bật giữ nguyên)
  Future<void> reloadList() async {
    setState(() {
      loading = true;
      rooms = [];
      errorCode = "";
    });
    try {
      final result = await fetchRooms(filter, 1);
      if (!mounted) {
        return;
      }
      setState(() {
        rooms = result.items;
        page = result.page;
        totalPages = result.totalPages;
        total = result.total;
        loading = false;
      });
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        errorCode = error.code;
        loading = false;
      });
    }
  }

  Future<void> loadNextPage() async {
    if (loading || loadingMore || page >= totalPages) {
      return;
    }
    setState(() {
      loadingMore = true;
    });
    try {
      final result = await fetchRooms(filter, page + 1);
      if (!mounted) {
        return;
      }
      setState(() {
        rooms = [...rooms, ...result.items];
        page = result.page;
        totalPages = result.totalPages;
        loadingMore = false;
      });
    } on ApiException {
      // Lỗi khi tải thêm: bỏ qua, cuộn xuống lần nữa sẽ thử lại
      if (!mounted) {
        return;
      }
      setState(() {
        loadingMore = false;
      });
    }
  }

  // Cuộn tới gần cuối (còn ~800px) thì tải trước trang sau
  bool handleScroll(ScrollNotification notification) {
    if (notification.metrics.extentAfter < 800) {
      loadNextPage();
    }
    return false;
  }

  Future<void> handleOpenFilters() async {
    final RoomQuery? next = await showFilterSheet(context, filter);
    if (next != null) {
      filter = next;
      reloadList();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);
    final theme = Theme.of(context);

    // Lời chào: đã đăng nhập thì gọi tên
    String greeting = tr(context, "mobile.hello");
    final user = state.user;
    if (user != null) {
      greeting = tr(context, "mobile.helloName", {"name": user.name});
    }

    final List<Widget> slivers = [
      SliverAppBar(
        floating: true,
        titleSpacing: 20,
        title: Row(
          children: [
            const AppLogo(size: 34),
            const SizedBox(width: 10),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(text: "SaiGon ", style: TextStyle(color: theme.colorScheme.primary, fontWeight: FontWeight.w800)),
                      TextSpan(text: "Stay", style: TextStyle(color: theme.colorScheme.onSurface, fontWeight: FontWeight.w500)),
                    ],
                  ),
                  style: const TextStyle(fontSize: 19),
                ),
                Text(
                  tr(context, "app.slogan").toUpperCase(),
                  style: TextStyle(fontSize: 9.5, letterSpacing: 1.4, color: theme.colorScheme.onSurfaceVariant),
                ),
              ],
            ),
          ],
        ),
      ),
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(greeting, style: TextStyle(fontSize: 15, color: theme.colorScheme.onSurfaceVariant)),
              const SizedBox(height: 4),
              Text(
                tr(context, "home.heroTitle"),
                style: theme.textTheme.headlineSmall!.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.5, height: 1.2),
              ),
            ],
          ),
        ),
      ),
    ];

    // Lỗi khi chưa có dữ liệu nào: hiện thông báo + nút thử lại
    if (errorCode != "" && rooms.isEmpty && hotRooms.isEmpty) {
      slivers.add(
        SliverFillRemaining(
          hasScrollBody: false,
          child: MessageView(
            icon: Icons.wifi_off_rounded,
            title: tr(context, "errors.$errorCode"),
            actionLabel: tr(context, "common.retry"),
            onAction: loadAll,
          ),
        ),
      );
      return Scaffold(body: RefreshIndicator(onRefresh: loadAll, child: CustomScrollView(slivers: slivers)));
    }

    // Các hàng trượt ngang (chỉ hiện khi có phòng)
    if (hotRooms.isNotEmpty) {
      slivers.add(SliverToBoxAdapter(child: buildCarousel(tr(context, "home.hot"), hotRooms)));
    }
    if (newRooms.isNotEmpty) {
      slivers.add(SliverToBoxAdapter(child: buildCarousel(tr(context, "home.newOpening"), newRooms)));
    }

    // Tiêu đề danh sách + nút bộ lọc
    slivers.add(SliverToBoxAdapter(child: buildListHeader(theme)));

    if (loading) {
      // Khung chờ giống card thật, kèm dòng nhắc server có thể đang khởi động
      slivers.add(
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          sliver: SliverList.separated(
            itemCount: 3,
            separatorBuilder: (context, index) => const SizedBox(height: 16),
            itemBuilder: (context, index) {
              if (index == 0) {
                return Column(
                  children: [
                    Text(
                      tr(context, "mobile.loadingSlow"),
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 12, color: theme.colorScheme.onSurfaceVariant),
                    ),
                    const SizedBox(height: 12),
                    const RoomCardSkeleton(),
                  ],
                );
              }
              return const RoomCardSkeleton();
            },
          ),
        ),
      );
    } else if (rooms.isEmpty) {
      slivers.add(
        SliverToBoxAdapter(
          child: MessageView(
            icon: Icons.search_off_rounded,
            title: tr(context, "rooms.empty"),
            actionLabel: tr(context, "filters.reset"),
            onAction: () {
              filter = RoomQuery();
              reloadList();
            },
          ),
        ),
      );
    } else {
      slivers.add(
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          sliver: SliverList.separated(
            itemCount: rooms.length,
            separatorBuilder: (context, index) => const SizedBox(height: 16),
            itemBuilder: (context, index) => RoomCard(room: rooms[index]),
          ),
        ),
      );
      if (loadingMore) {
        slivers.add(
          const SliverToBoxAdapter(
            child: Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
          ),
        );
      }
    }
    slivers.add(const SliverToBoxAdapter(child: SizedBox(height: 24)));

    return Scaffold(
      body: NotificationListener<ScrollNotification>(
        onNotification: handleScroll,
        child: RefreshIndicator(onRefresh: loadAll, child: CustomScrollView(slivers: slivers)),
      ),
    );
  }

  // Tiêu đề "Tất cả căn hộ · 247 căn hộ" + nút "Bộ lọc" (kèm số bộ lọc đang bật)
  Widget buildListHeader(ThemeData theme) {
    final int activeCount = filter.activeCount;
    Widget filterIcon = const Icon(Icons.tune_rounded, size: 18);
    if (activeCount > 0) {
      filterIcon = Badge(label: Text(activeCount.toString()), child: const Icon(Icons.tune_rounded, size: 18));
    }

    String countText = "";
    if (!loading) {
      countText = tr(context, "mobile.resultCount", {"count": total});
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 16, 12),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(tr(context, "home.all"), style: theme.textTheme.titleLarge!.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.3)),
                if (countText != "")
                  Text(countText, style: TextStyle(fontSize: 13, color: theme.colorScheme.onSurfaceVariant)),
              ],
            ),
          ),
          OutlinedButton.icon(
            onPressed: handleOpenFilters,
            icon: filterIcon,
            label: Text(tr(context, "mobile.filters")),
            style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42), padding: const EdgeInsets.symmetric(horizontal: 14)),
          ),
        ],
      ),
    );
  }

  // 1 hàng phòng trượt ngang có tiêu đề
  Widget buildCarousel(String title, List<Room> items) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionHeader(title: title),
          SizedBox(
            height: 300,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: items.length,
              separatorBuilder: (context, index) => const SizedBox(width: 12),
              itemBuilder: (context, index) => RoomCardCompact(room: items[index]),
            ),
          ),
        ],
      ),
    );
  }
}
