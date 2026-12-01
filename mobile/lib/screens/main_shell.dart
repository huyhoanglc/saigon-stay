import "package:material_ui/material_ui.dart";

import "../state/app_state.dart";
import "../widgets/common.dart";
import "account_screen.dart";
import "favorites_screen.dart";
import "home_screen.dart";

// Khung chính của app: thanh điều hướng dưới cùng với 3 tab.
// Dùng IndexedStack để đổi tab không bị tải lại / mất vị trí cuộn.
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int tab = 0;

  void handleSelectTab(int index) {
    setState(() {
      tab = index;
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);

    // Số căn đang quan tâm hiện thành chấm số trên icon tim
    Widget favoriteIcon = const Icon(Icons.favorite_border_rounded);
    Widget favoriteSelectedIcon = const Icon(Icons.favorite_rounded);
    final int count = state.favorites.length;
    if (count > 0) {
      favoriteIcon = Badge(label: Text(count.toString()), child: const Icon(Icons.favorite_border_rounded));
      favoriteSelectedIcon = Badge(label: Text(count.toString()), child: const Icon(Icons.favorite_rounded));
    }

    return Scaffold(
      body: IndexedStack(
        index: tab,
        children: [
          const HomeScreen(),
          FavoritesScreen(onBrowse: () => handleSelectTab(0)),
          const AccountScreen(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: handleSelectTab,
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.home_outlined),
            selectedIcon: const Icon(Icons.home_rounded),
            label: tr(context, "mobile.tabs.home"),
          ),
          NavigationDestination(
            icon: favoriteIcon,
            selectedIcon: favoriteSelectedIcon,
            label: tr(context, "mobile.tabs.favorites"),
          ),
          NavigationDestination(
            icon: const Icon(Icons.person_outline_rounded),
            selectedIcon: const Icon(Icons.person_rounded),
            label: tr(context, "mobile.tabs.account"),
          ),
        ],
      ),
    );
  }
}
