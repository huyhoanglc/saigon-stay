import "package:material_ui/material_ui.dart";
import "package:url_launcher/url_launcher.dart";

import "../api/api_client.dart";
import "../config.dart";
import "../models/user.dart";
import "../state/app_state.dart";
import "../widgets/common.dart";
import "forgot_password_screen.dart";

// Đăng nhập / đăng ký trên cùng 1 màn hình, bấm link dưới cùng để đổi qua lại.
// Thành công thì đóng màn hình, quay về tab Tài khoản.
class AuthScreen extends StatefulWidget {
  final bool startWithRegister;
  const AuthScreen({super.key, this.startWithRegister = false});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  late bool registerMode = widget.startWithRegister;

  final TextEditingController nameController = TextEditingController();
  final TextEditingController emailController = TextEditingController();
  final TextEditingController passwordController = TextEditingController();
  final TextEditingController confirmController = TextEditingController();

  bool showPassword = false;
  bool submitting = false;
  String errorCode = "";

  @override
  void dispose() {
    nameController.dispose();
    emailController.dispose();
    passwordController.dispose();
    confirmController.dispose();
    super.dispose();
  }

  void handleSwitchMode() {
    setState(() {
      registerMode = !registerMode;
      errorCode = "";
    });
  }

  // Kiểm tra trước khi gửi (server vẫn kiểm tra lại), trả về mã lỗi hoặc ""
  String validate() {
    final String email = emailController.text.trim();
    final String password = passwordController.text;
    if (registerMode && nameController.text.trim() == "") {
      return "NAME_REQUIRED";
    }
    if (!email.contains("@") || !email.contains(".")) {
      return "EMAIL_INVALID";
    }
    if (registerMode) {
      if (password.length < passwordMinLength) {
        return "PASSWORD_TOO_SHORT";
      }
      if (password != confirmController.text) {
        return "PASSWORD_MISMATCH";
      }
    }
    return "";
  }

  Future<void> handleSubmit() async {
    FocusScope.of(context).unfocus();
    final String problem = validate();
    if (problem != "") {
      setState(() {
        errorCode = problem;
      });
      return;
    }

    setState(() {
      submitting = true;
      errorCode = "";
    });
    final AppState state = AppScope.of(context);
    try {
      AppUser user;
      if (registerMode) {
        user = await register(nameController.text.trim(), emailController.text.trim(), passwordController.text);
      } else {
        user = await login(emailController.text.trim(), passwordController.text);
      }
      state.setUser(user);
      if (!mounted) {
        return;
      }
      Navigator.of(context).pop();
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

  void handleForgot() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (context) => ForgotPasswordScreen(initialEmail: emailController.text.trim())),
    );
  }

  void handleOpenPrivacy() {
    launchUrl(Uri.parse("$publicSiteUrl/privacy"), mode: LaunchMode.inAppBrowserView);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    String title = tr(context, "auth.loginTitle");
    String subtitle = tr(context, "auth.loginSubtitle");
    String submitLabel = tr(context, "auth.submitLogin");
    String switchQuestion = tr(context, "auth.noAccount");
    String switchAction = tr(context, "auth.registerTitle");
    if (registerMode) {
      title = tr(context, "auth.registerTitle");
      subtitle = tr(context, "auth.registerSubtitle");
      submitLabel = tr(context, "auth.submitRegister");
      switchQuestion = tr(context, "auth.haveAccount");
      switchAction = tr(context, "auth.loginTitle");
    }
    if (submitting) {
      submitLabel = tr(context, "auth.submitting");
    }

    IconData eyeIcon = Icons.visibility_outlined;
    if (showPassword) {
      eyeIcon = Icons.visibility_off_outlined;
    }
    final Widget eyeButton = IconButton(
      icon: Icon(eyeIcon),
      tooltip: tr(context, "auth.password"),
      onPressed: () {
        setState(() {
          showPassword = !showPassword;
        });
      },
    );

    final List<Widget> fields = [];
    if (registerMode) {
      fields.add(
        TextField(
          controller: nameController,
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.name],
          decoration: InputDecoration(labelText: tr(context, "auth.name"), prefixIcon: const Icon(Icons.person_outline_rounded)),
        ),
      );
      fields.add(const SizedBox(height: 12));
    }
    fields.add(
      TextField(
        controller: emailController,
        keyboardType: TextInputType.emailAddress,
        textInputAction: TextInputAction.next,
        autocorrect: false,
        autofillHints: const [AutofillHints.email],
        decoration: InputDecoration(labelText: tr(context, "auth.email"), prefixIcon: const Icon(Icons.mail_outline_rounded)),
      ),
    );
    fields.add(const SizedBox(height: 12));
    String? passwordHelper;
    if (registerMode) {
      passwordHelper = tr(context, "auth.passwordHint", {"count": passwordMinLength});
    }
    TextInputAction passwordAction = TextInputAction.done;
    if (registerMode) {
      passwordAction = TextInputAction.next;
    }
    fields.add(
      TextField(
        controller: passwordController,
        obscureText: !showPassword,
        textInputAction: passwordAction,
        autofillHints: const [AutofillHints.password],
        onSubmitted: (value) {
          if (!registerMode) {
            handleSubmit();
          }
        },
        decoration: InputDecoration(
          labelText: tr(context, "auth.password"),
          helperText: passwordHelper,
          prefixIcon: const Icon(Icons.lock_outline_rounded),
          suffixIcon: eyeButton,
        ),
      ),
    );
    if (registerMode) {
      fields.add(const SizedBox(height: 12));
      fields.add(
        TextField(
          controller: confirmController,
          obscureText: !showPassword,
          textInputAction: TextInputAction.done,
          onSubmitted: (value) => handleSubmit(),
          decoration: InputDecoration(labelText: tr(context, "auth.confirmPassword"), prefixIcon: const Icon(Icons.lock_outline_rounded)),
        ),
      );
    } else {
      fields.add(
        Align(
          alignment: Alignment.centerRight,
          child: TextButton(onPressed: handleForgot, child: Text(tr(context, "auth.forgotPassword"))),
        ),
      );
    }

    if (errorCode != "") {
      fields.add(const SizedBox(height: 8));
      fields.add(ErrorBanner(text: tr(context, "errors.$errorCode")));
    }

    return Scaffold(
      appBar: AppBar(),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
          children: [
            const Center(child: AppLogo(size: 64)),
            const SizedBox(height: 16),
            Text(
              title,
              textAlign: TextAlign.center,
              style: theme.textTheme.headlineSmall!.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.4),
            ),
            const SizedBox(height: 6),
            Text(subtitle, textAlign: TextAlign.center, style: TextStyle(color: colors.onSurfaceVariant)),
            const SizedBox(height: 28),
            AutofillGroup(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: fields)),
            const SizedBox(height: 20),
            FilledButton(onPressed: submitting ? null : handleSubmit, child: Text(submitLabel)),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(switchQuestion, style: TextStyle(color: colors.onSurfaceVariant)),
                TextButton(onPressed: handleSwitchMode, child: Text(switchAction)),
              ],
            ),
            const SizedBox(height: 8),
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text("${tr(context, "privacy.agree")} ", style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
                GestureDetector(
                  onTap: handleOpenPrivacy,
                  child: Text(
                    tr(context, "privacy.link"),
                    style: TextStyle(fontSize: 12, color: colors.primary, fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// Khung báo lỗi đỏ nhạt dưới form
class ErrorBanner extends StatelessWidget {
  final String text;
  const ErrorBanner({super.key, required this.text});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: colors.errorContainer, borderRadius: BorderRadius.circular(12)),
      child: Row(
        children: [
          Icon(Icons.error_outline_rounded, color: colors.onErrorContainer, size: 20),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: TextStyle(color: colors.onErrorContainer))),
        ],
      ),
    );
  }
}
