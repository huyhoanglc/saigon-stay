import "package:material_ui/material_ui.dart";

import "../state/app_state.dart";
import "../widgets/common.dart";
import "../widgets/confirm_dialog.dart";
import "../widgets/room_card.dart";

// Danh sách căn hộ đã bấm tim (lưu trên máy, không cần đăng nhập, giống web)
class FavoritesScreen extends StatelessWidget {
  // Bấm "Xem căn hộ cho thuê" khi danh sách trống thì chuyển về tab Trang chủ
  final VoidCallback onBrowse;
  const FavoritesScreen({super.key, required this.onBrowse});

  Future<void> handleClear(BuildContext context, AppState state) async {
    final bool ok = await askConfirm(
      context,
      title: tr(context, "favorites.clearTitle"),
      message: tr(context, "favorites.confirmClear"),
      confirmLabel: tr(context, "favorites.clear"),
      danger: true,
    );
    if (ok) {
      state.clearFavorites();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);

    final List<Widget> actions = [];
    if (state.favorites.isNotEmpty) {
      actions.add(
        IconButton(
          tooltip: tr(context, "favorites.clear"),
          icon: const Icon(Icons.delete_sweep_outlined),
          onPressed: () => handleClear(context, state),
        ),
      );
      actions.add(const SizedBox(width: 4));
    }

    Widget body;
    if (state.favorites.isEmpty) {
      body = MessageView(
        icon: Icons.favorite_border_rounded,
        title: tr(context, "favorites.empty"),
        message: tr(context, "mobile.favoritesHint"),
        actionLabel: tr(context, "favorites.browse"),
        onAction: onBrowse,
      );
    } else {
      body = ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        itemCount: state.favorites.length,
        separatorBuilder: (context, index) => const SizedBox(height: 16),
        itemBuilder: (context, index) => RoomCard(room: state.favorites[index]),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(tr(context, "favorites.title")), actions: actions),
      body: body,
    );
  }
}
