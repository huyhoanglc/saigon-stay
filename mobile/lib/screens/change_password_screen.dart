import "package:material_ui/material_ui.dart";

import "../api/api_client.dart";
import "../config.dart";
import "../models/user.dart";
import "../state/app_state.dart";
import "../widgets/common.dart";
import "auth_screen.dart";

// Đổi mật khẩu (hoặc đặt mật khẩu lần đầu nếu tài khoản chưa có).
// Đổi xong server đăng xuất các thiết bị khác và cấp token mới cho máy này.
class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final TextEditingController currentController = TextEditingController();
  final TextEditingController newController = TextEditingController();
  final TextEditingController confirmController = TextEditingController();
  bool showPassword = false;
  bool saving = false;
  String errorCode = "";

  @override
  void dispose() {
    currentController.dispose();
    newController.dispose();
    confirmController.dispose();
    super.dispose();
  }

  Future<void> handleSave(AppUser user) async {
    FocusScope.of(context).unfocus();
    String problem = "";
    if (newController.text.length < passwordMinLength) {
      problem = "PASSWORD_TOO_SHORT";
    } else if (newController.text != confirmController.text) {
      problem = "PASSWORD_MISMATCH";
    }
    if (problem != "") {
      setState(() {
        errorCode = problem;
      });
      return;
    }

    final AppState state = AppScope.of(context);
    setState(() {
      saving = true;
      errorCode = "";
    });
    try {
      final AppUser updated = await changePassword(currentController.text, newController.text);
      state.setUser(updated);
      if (!mounted) {
        return;
      }
      showMessage(context, tr(context, "profile.passwordSaved"));
      Navigator.of(context).pop();
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        saving = false;
        errorCode = error.code;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppUser? user = AppScope.of(context).user;
    final colors = Theme.of(context).colorScheme;
    if (user == null) {
      return Scaffold(appBar: AppBar());
    }

    String title = tr(context, "profile.passwordTitle");
    String hint = tr(context, "profile.passwordHint");
    if (!user.hasPassword) {
      title = tr(context, "profile.setPasswordTitle");
      hint = tr(context, "profile.setPasswordHint");
    }

    // Tài khoản Zalo chưa có email thì chưa đặt mật khẩu được
    if (!user.hasPassword && user.email == "") {
      return Scaffold(
        appBar: AppBar(title: Text(title)),
        body: MessageView(icon: Icons.mail_lock_outlined, title: tr(context, "profile.passwordNeedsEmail")),
      );
    }

    IconData eyeIcon = Icons.visibility_outlined;
    if (showPassword) {
      eyeIcon = Icons.visibility_off_outlined;
    }

    final List<Widget> children = [
      Text(hint, style: TextStyle(color: colors.onSurfaceVariant)),
      const SizedBox(height: 20),
    ];
    if (user.hasPassword) {
      children.add(
        TextField(
          controller: currentController,
          obscureText: !showPassword,
          decoration: InputDecoration(labelText: tr(context, "profile.currentPassword"), prefixIcon: const Icon(Icons.lock_clock_outlined)),
        ),
      );
      children.add(const SizedBox(height: 12));
    }
    children.add(
      TextField(
        controller: newController,
        obscureText: !showPassword,
        decoration: InputDecoration(
          labelText: tr(context, "profile.newPassword"),
          helperText: tr(context, "auth.passwordHint", {"count": passwordMinLength}),
          prefixIcon: const Icon(Icons.lock_outline_rounded),
          suffixIcon: IconButton(
            icon: Icon(eyeIcon),
            tooltip: tr(context, "auth.password"),
            onPressed: () {
              setState(() {
                showPassword = !showPassword;
              });
            },
          ),
        ),
      ),
    );
    children.add(const SizedBox(height: 12));
    children.add(
      TextField(
        controller: confirmController,
        obscureText: !showPassword,
        decoration: InputDecoration(labelText: tr(context, "auth.confirmPassword"), prefixIcon: const Icon(Icons.lock_outline_rounded)),
      ),
    );
    if (errorCode != "") {
      children.add(const SizedBox(height: 12));
      children.add(ErrorBanner(text: tr(context, "errors.$errorCode")));
    }
    children.add(const SizedBox(height: 24));
    String label = tr(context, "profile.savePassword");
    if (saving) {
      label = tr(context, "profile.saving");
    }
    children.add(FilledButton(onPressed: saving ? null : () => handleSave(user), child: Text(label)));

    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)],
      ),
    );
  }
}
