import "package:material_ui/material_ui.dart";

import "../api/api_client.dart";
import "../models/user.dart";
import "../state/app_state.dart";
import "../widgets/common.dart";
import "../widgets/confirm_dialog.dart";
import "auth_screen.dart";

// Tự xoá tài khoản (App Store / Google Play bắt buộc app phải có).
// Tài khoản nhân viên không tự xoá được, phải nhờ admin.
class DeleteAccountScreen extends StatefulWidget {
  const DeleteAccountScreen({super.key});

  @override
  State<DeleteAccountScreen> createState() => _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends State<DeleteAccountScreen> {
  final TextEditingController passwordController = TextEditingController();
  bool deleting = false;
  String errorCode = "";

  @override
  void dispose() {
    passwordController.dispose();
    super.dispose();
  }

  Future<void> handleDelete(AppUser user) async {
    FocusScope.of(context).unfocus();
    if (user.hasPassword && passwordController.text == "") {
      setState(() {
        errorCode = "CURRENT_PASSWORD_WRONG";
      });
      return;
    }
    final AppState state = AppScope.of(context);
    final bool ok = await askConfirm(
      context,
      title: tr(context, "profile.deleteConfirmTitle"),
      message: tr(context, "profile.deleteConfirmMessage"),
      confirmLabel: tr(context, "profile.deleteButton"),
      danger: true,
    );
    if (!ok || !mounted) {
      return;
    }

    setState(() {
      deleting = true;
      errorCode = "";
    });
    try {
      await deleteAccount(passwordController.text);
      state.setUser(null);
      if (!mounted) {
        return;
      }
      showMessage(context, tr(context, "mobile.deleted"));
      Navigator.of(context).pop();
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        deleting = false;
        errorCode = error.code;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppUser? user = AppScope.of(context).user;
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    if (user == null) {
      return Scaffold(appBar: AppBar());
    }

    final List<Widget> children = [
      Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: colors.errorContainer, borderRadius: BorderRadius.circular(14)),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(Icons.warning_amber_rounded, color: colors.onErrorContainer),
            const SizedBox(width: 10),
            Expanded(child: Text(tr(context, "profile.deleteHint"), style: TextStyle(color: colors.onErrorContainer, height: 1.45))),
          ],
        ),
      ),
      const SizedBox(height: 20),
    ];

    if (!user.isGuest) {
      // Nhân viên: chỉ hiện ghi chú, không có nút xoá
      children.add(Text(tr(context, "profile.deleteStaffNote"), style: const TextStyle(height: 1.5)));
    } else {
      if (user.hasPassword) {
        children.add(
          TextField(
            controller: passwordController,
            obscureText: true,
            decoration: InputDecoration(
              labelText: tr(context, "profile.deletePassword"),
              prefixIcon: const Icon(Icons.lock_outline_rounded),
            ),
          ),
        );
      }
      if (errorCode != "") {
        children.add(const SizedBox(height: 12));
        children.add(ErrorBanner(text: tr(context, "errors.$errorCode")));
      }
      children.add(const SizedBox(height: 24));
      String label = tr(context, "profile.deleteButton");
      if (deleting) {
        label = tr(context, "confirm.processing");
      }
      children.add(
        FilledButton(
          onPressed: deleting ? null : () => handleDelete(user),
          style: FilledButton.styleFrom(backgroundColor: colors.error, foregroundColor: colors.onError),
          child: Text(label),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(tr(context, "profile.deleteTitle"))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)],
      ),
    );
  }
}
