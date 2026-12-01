import "package:material_ui/material_ui.dart";

import "../api/api_client.dart";
import "../widgets/common.dart";
import "auth_screen.dart";

// Quên mật khẩu: nhập email, server gửi link đặt lại mật khẩu.
// Link trong email mở trang /reset-password trên web (đặt xong thì đăng nhập lại trong app).
class ForgotPasswordScreen extends StatefulWidget {
  final String initialEmail;
  const ForgotPasswordScreen({super.key, this.initialEmail = ""});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  late final TextEditingController emailController = TextEditingController(text: widget.initialEmail);
  bool submitting = false;
  String sentTo = "";
  String errorCode = "";

  @override
  void dispose() {
    emailController.dispose();
    super.dispose();
  }

  Future<void> handleSubmit() async {
    final String email = emailController.text.trim();
    if (!email.contains("@") || !email.contains(".")) {
      setState(() {
        errorCode = "EMAIL_INVALID";
      });
      return;
    }
    setState(() {
      submitting = true;
      errorCode = "";
    });
    try {
      await forgotPassword(email);
      if (!mounted) {
        return;
      }
      setState(() {
        submitting = false;
        sentTo = email;
      });
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        submitting = false;
        errorCode = error.code;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    final List<Widget> children = [
      Align(
        alignment: Alignment.centerLeft,
        child: Container(
          width: 64,
          height: 64,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: colors.primary.withValues(alpha: 0.12), shape: BoxShape.circle),
          child: Icon(Icons.mark_email_read_outlined, color: colors.primary, size: 30),
        ),
      ),
      const SizedBox(height: 16),
      Text(tr(context, "forgot.title"), style: theme.textTheme.headlineSmall!.copyWith(fontWeight: FontWeight.w800)),
      const SizedBox(height: 6),
    ];

    if (sentTo != "") {
      // Đã gửi: luôn hiện cùng 1 câu (server không cho biết email có tài khoản hay không)
      children.add(Text(tr(context, "forgot.sent", {"email": sentTo}), style: const TextStyle(height: 1.5)));
      children.add(const SizedBox(height: 10));
      children.add(Text(tr(context, "forgot.checkSpam"), style: TextStyle(color: colors.onSurfaceVariant)));
      children.add(const SizedBox(height: 24));
      children.add(
        FilledButton(onPressed: () => Navigator.of(context).pop(), child: Text(tr(context, "forgot.backToLogin"))),
      );
    } else {
      children.add(Text(tr(context, "forgot.subtitle"), style: TextStyle(color: colors.onSurfaceVariant)));
      children.add(const SizedBox(height: 24));
      children.add(
        TextField(
          controller: emailController,
          keyboardType: TextInputType.emailAddress,
          autocorrect: false,
          textInputAction: TextInputAction.send,
          onSubmitted: (value) => handleSubmit(),
          decoration: InputDecoration(labelText: tr(context, "auth.email"), prefixIcon: const Icon(Icons.mail_outline_rounded)),
        ),
      );
      if (errorCode != "") {
        children.add(const SizedBox(height: 12));
        children.add(ErrorBanner(text: tr(context, "errors.$errorCode")));
      }
      children.add(const SizedBox(height: 20));
      String label = tr(context, "forgot.submit");
      if (submitting) {
        label = tr(context, "auth.submitting");
      }
      children.add(FilledButton(onPressed: submitting ? null : handleSubmit, child: Text(label)));
    }

    return Scaffold(
      appBar: AppBar(),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
        children: [Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)],
      ),
    );
  }
}
