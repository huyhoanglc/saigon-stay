import "package:material_ui/material_ui.dart";
import "package:url_launcher/url_launcher.dart";

import "../config.dart";
import "../state/app_state.dart";
import "../widgets/common.dart";
import "../widgets/confirm_dialog.dart";
import "../widgets/user_avatar.dart";
import "auth_screen.dart";
import "change_password_screen.dart";
import "delete_account_screen.dart";
import "edit_profile_screen.dart";

// Tab Tài khoản: thẻ người dùng (hoặc mời đăng nhập), các mục tài khoản, cài đặt giao diện / ngôn ngữ,
// chính sách bảo mật, đăng xuất.
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  void openPage(BuildContext context, Widget page) {
    Navigator.of(context).push(MaterialPageRoute(builder: (context) => page));
  }

  void openWeb(String path) {
    launchUrl(Uri.parse("$publicSiteUrl$path"), mode: LaunchMode.inAppBrowserView);
  }

  Future<void> handleLogout(BuildContext context, AppState state) async {
    final bool ok = await askConfirm(
      context,
      title: tr(context, "auth.logoutTitle"),
      message: tr(context, "auth.logoutMessage"),
      confirmLabel: tr(context, "auth.logout"),
    );
    if (!ok) {
      return;
    }
    await state.logout();
    if (context.mounted) {
      showMessage(context, tr(context, "mobile.logoutDone"));
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);
    final theme = Theme.of(context);

    final List<Widget> children = [buildUserCard(context, state, theme)];

    final user = state.user;
    if (user != null) {
      String passwordTitle = tr(context, "profile.passwordTitle");
      if (!user.hasPassword) {
        passwordTitle = tr(context, "profile.setPasswordTitle");
      }
      children.add(
        MenuGroup(
          title: tr(context, "profile.title"),
          items: [
            MenuItem(
              icon: Icons.badge_outlined,
              title: tr(context, "mobile.editProfile"),
              onTap: () => openPage(context, const EditProfileScreen()),
            ),
            MenuItem(
              icon: Icons.lock_outline_rounded,
              title: passwordTitle,
              onTap: () => openPage(context, const ChangePasswordScreen()),
            ),
            MenuItem(
              icon: Icons.person_remove_outlined,
              title: tr(context, "profile.deleteTitle"),
              danger: true,
              onTap: () => openPage(context, const DeleteAccountScreen()),
            ),
          ],
        ),
      );
    }

    children.add(buildSettings(context, state, theme));

    children.add(
      MenuGroup(
        title: tr(context, "mobile.privacy"),
        items: [
          MenuItem(
            icon: Icons.privacy_tip_outlined,
            title: tr(context, "mobile.privacy"),
            trailingIcon: Icons.open_in_new_rounded,
            onTap: () => openWeb("/privacy"),
          ),
          MenuItem(
            icon: Icons.help_outline_rounded,
            title: tr(context, "mobile.deleteGuide"),
            trailingIcon: Icons.open_in_new_rounded,
            onTap: () => openWeb("/delete-account"),
          ),
        ],
      ),
    );

    if (user != null) {
      children.add(
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: OutlinedButton.icon(
            onPressed: () => handleLogout(context, state),
            icon: const Icon(Icons.logout_rounded),
            label: Text(tr(context, "auth.logout")),
            style: OutlinedButton.styleFrom(foregroundColor: theme.colorScheme.error),
          ),
        ),
      );
    }

    children.add(
      Padding(
        padding: const EdgeInsets.only(top: 20),
        child: Text(
          "SaiGon Stay · ${tr(context, "mobile.version", {"version": appVersion})}",
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 12, color: theme.colorScheme.onSurfaceVariant),
        ),
      ),
    );

    return Scaffold(
      appBar: AppBar(title: Text(tr(context, "mobile.tabs.account"))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)],
      ),
    );
  }

  // Thẻ trên cùng: đã đăng nhập thì ảnh + tên + email, chưa thì lời mời đăng nhập / đăng ký
  Widget buildUserCard(BuildContext context, AppState state, ThemeData theme) {
    final colors = theme.colorScheme;
    final user = state.user;

    if (user == null) {
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    width: 52,
                    height: 52,
                    decoration: BoxDecoration(color: colors.primary.withValues(alpha: 0.12), shape: BoxShape.circle),
                    child: Icon(Icons.person_outline_rounded, color: colors.primary, size: 28),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(tr(context, "mobile.guestTitle"), style: theme.textTheme.titleMedium!.copyWith(fontWeight: FontWeight.w800)),
                        const SizedBox(height: 2),
                        Text(tr(context, "mobile.guestHint"), style: TextStyle(fontSize: 13, color: colors.onSurfaceVariant)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: FilledButton(
                      onPressed: () => openPage(context, const AuthScreen()),
                      child: Text(tr(context, "auth.loginTitle")),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => openPage(context, const AuthScreen(startWithRegister: true)),
                      child: Text(tr(context, "auth.submitRegister")),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    }

    String email = user.email;
    if (email == "") {
      email = tr(context, "profile.noEmail");
    }
    final List<Widget> info = [
      Text(user.name, style: theme.textTheme.titleMedium!.copyWith(fontWeight: FontWeight.w800)),
      const SizedBox(height: 2),
      Text(email, style: TextStyle(fontSize: 13, color: colors.onSurfaceVariant)),
    ];
    if (!user.isGuest) {
      info.add(const SizedBox(height: 6));
      info.add(Pill(text: tr(context, "mobile.staffAccount"), background: colors.primary.withValues(alpha: 0.12), foreground: colors.primary));
    }

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => openPage(context, const EditProfileScreen()),
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Row(
            children: [
              UserAvatar(user: user, size: 60),
              const SizedBox(width: 14),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: info)),
              Icon(Icons.chevron_right_rounded, color: colors.onSurfaceVariant),
            ],
          ),
        ),
      ),
    );
  }

  // Cài đặt: giao diện sáng / tối / theo máy, ngôn ngữ
  Widget buildSettings(BuildContext context, AppState state, ThemeData theme) {
    return MenuGroup(
      title: tr(context, "mobile.settings"),
      items: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(tr(context, "mobile.appearance"), style: const TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 10),
              SegmentedButton<ThemeMode>(
                showSelectedIcon: false,
                segments: [
                  ButtonSegment(value: ThemeMode.system, icon: const Icon(Icons.brightness_auto_outlined, size: 18), label: Text(tr(context, "mobile.themeSystem"))),
                  ButtonSegment(value: ThemeMode.light, icon: const Icon(Icons.light_mode_outlined, size: 18), label: Text(tr(context, "mobile.themeLight"))),
                  ButtonSegment(value: ThemeMode.dark, icon: const Icon(Icons.dark_mode_outlined, size: 18), label: Text(tr(context, "mobile.themeDark"))),
                ],
                selected: {state.themeMode},
                onSelectionChanged: (values) => state.setThemeMode(values.first),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(tr(context, "language.label"), style: const TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 10),
              SegmentedButton<String>(
                showSelectedIcon: false,
                segments: [
                  ButtonSegment(value: "vi", label: Text(tr(context, "mobile.languageVi"))),
                  ButtonSegment(value: "en", label: Text(tr(context, "mobile.languageEn"))),
                ],
                selected: {state.language},
                onSelectionChanged: (values) => state.setLanguage(values.first),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

// 1 nhóm mục có tiêu đề nhỏ phía trên, các mục nằm trong 1 thẻ bo góc
class MenuGroup extends StatelessWidget {
  final String title;
  final List<Widget> items;
  const MenuGroup({super.key, required this.title, required this.items});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final List<Widget> children = [];
    for (int i = 0; i < items.length; i++) {
      if (i > 0) {
        children.add(Divider(height: 1, indent: 16, endIndent: 16, color: colors.outlineVariant.withValues(alpha: 0.6)));
      }
      children.add(items[i]);
    }
    return Padding(
      padding: const EdgeInsets.only(top: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.only(left: 6, bottom: 8),
            child: Text(
              title.toUpperCase(),
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.6, color: colors.onSurfaceVariant),
            ),
          ),
          Card(clipBehavior: Clip.antiAlias, child: Column(children: children)),
        ],
      ),
    );
  }
}

// 1 dòng trong nhóm: icon, chữ, mũi tên
class MenuItem extends StatelessWidget {
  final IconData icon;
  final String title;
  final VoidCallback onTap;
  final bool danger;
  final IconData trailingIcon;

  const MenuItem({
    super.key,
    required this.icon,
    required this.title,
    required this.onTap,
    this.danger = false,
    this.trailingIcon = Icons.chevron_right_rounded,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    Color color = colors.onSurface;
    Color iconColor = colors.primary;
    if (danger) {
      color = colors.error;
      iconColor = colors.error;
    }
    return ListTile(
      leading: Icon(icon, color: iconColor),
      title: Text(title, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
      trailing: Icon(trailingIcon, size: 20, color: colors.onSurfaceVariant),
      onTap: onTap,
    );
  }
}
