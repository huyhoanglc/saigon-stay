import "dart:typed_data";

import "package:image_picker/image_picker.dart";
import "package:material_ui/material_ui.dart";

import "../api/api_client.dart";
import "../models/user.dart";
import "../state/app_state.dart";
import "../widgets/common.dart";
import "../widgets/confirm_dialog.dart";
import "../widgets/user_avatar.dart";
import "auth_screen.dart";

// Sửa tên, số điện thoại, ảnh đại diện. Email chỉ để xem, không đổi được (giống web).
class EditProfileScreen extends StatefulWidget {
  const EditProfileScreen({super.key});

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  final TextEditingController nameController = TextEditingController();
  final TextEditingController phoneController = TextEditingController();
  bool filled = false;
  bool saving = false;
  bool uploading = false;
  String errorCode = "";

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Điền thông tin hiện tại vào ô (chỉ 1 lần, để không xoá chữ đang gõ)
    if (filled) {
      return;
    }
    filled = true;
    final AppUser? user = AppScope.of(context).user;
    if (user != null) {
      nameController.text = user.name;
      phoneController.text = user.phone;
    }
  }

  @override
  void dispose() {
    nameController.dispose();
    phoneController.dispose();
    super.dispose();
  }

  Future<void> handleSave() async {
    FocusScope.of(context).unfocus();
    final AppState state = AppScope.of(context);
    setState(() {
      saving = true;
      errorCode = "";
    });
    try {
      final String phone = phoneController.text.replaceAll(RegExp(r"[\s.\-]"), "");
      final AppUser user = await updateProfile(name: nameController.text.trim(), phone: phone);
      state.setUser(user);
      if (!mounted) {
        return;
      }
      setState(() {
        saving = false;
      });
      showMessage(context, tr(context, "profile.saved"));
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

  // Bảng chọn nguồn ảnh: thư viện, máy ảnh, hoặc xoá ảnh hiện tại
  Future<void> handleAvatarTap(AppUser user) async {
    final List<Widget> options = [
      ListTile(
        leading: const Icon(Icons.photo_library_outlined),
        title: Text(tr(context, "mobile.gallery")),
        onTap: () => Navigator.of(context).pop("gallery"),
      ),
      ListTile(
        leading: const Icon(Icons.photo_camera_outlined),
        title: Text(tr(context, "mobile.camera")),
        onTap: () => Navigator.of(context).pop("camera"),
      ),
    ];
    if (user.avatar != "") {
      options.add(
        ListTile(
          leading: Icon(Icons.delete_outline_rounded, color: Theme.of(context).colorScheme.error),
          title: Text(tr(context, "profile.removeAvatar"), style: TextStyle(color: Theme.of(context).colorScheme.error)),
          onTap: () => Navigator.of(context).pop("remove"),
        ),
      );
    }

    final String? choice = await showModalBottomSheet<String>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(tr(sheetContext, "mobile.chooseAvatar"), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            ),
            ...options,
          ],
        ),
      ),
    );
    if (choice == null || !mounted) {
      return;
    }
    if (choice == "remove") {
      await removeAvatar();
      return;
    }
    ImageSource source = ImageSource.gallery;
    if (choice == "camera") {
      source = ImageSource.camera;
    }
    await pickAndUpload(source);
  }

  Future<void> pickAndUpload(ImageSource source) async {
    final AppState state = AppScope.of(context);
    // Thu nhỏ ảnh ngay trên máy (avatar không cần lớn), upload nhanh hơn
    final XFile? file = await ImagePicker().pickImage(source: source, maxWidth: 800, maxHeight: 800, imageQuality: 85);
    if (file == null) {
      return;
    }
    setState(() {
      uploading = true;
      errorCode = "";
    });
    try {
      final Uint8List bytes = await file.readAsBytes();
      final String url = await uploadAvatar(bytes, file.name);
      final AppUser current = state.user!;
      final AppUser user = await updateProfile(name: current.name, phone: current.phone, avatar: url);
      state.setUser(user);
      if (!mounted) {
        return;
      }
      setState(() {
        uploading = false;
      });
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        uploading = false;
        errorCode = error.code;
      });
    }
  }

  Future<void> removeAvatar() async {
    final AppState state = AppScope.of(context);
    final bool ok = await askConfirm(
      context,
      title: tr(context, "profile.removeAvatarTitle"),
      message: tr(context, "profile.confirmRemoveAvatar"),
      confirmLabel: tr(context, "profile.removeAvatar"),
      danger: true,
    );
    if (!ok) {
      return;
    }
    setState(() {
      uploading = true;
    });
    try {
      final AppUser current = state.user!;
      final AppUser user = await updateProfile(name: current.name, phone: current.phone, avatar: "");
      state.setUser(user);
    } on ApiException catch (error) {
      errorCode = error.code;
    }
    if (mounted) {
      setState(() {
        uploading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppState state = AppScope.of(context);
    final AppUser? user = state.user;
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    // Vừa đăng xuất / bị khoá trong lúc đang mở trang
    if (user == null) {
      return Scaffold(appBar: AppBar());
    }

    Widget avatarOverlay = const SizedBox.shrink();
    if (uploading) {
      avatarOverlay = Positioned.fill(
        child: ClipOval(
          child: Container(
            color: Colors.black.withValues(alpha: 0.45),
            alignment: Alignment.center,
            child: const SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 3, color: Colors.white)),
          ),
        ),
      );
    }

    String saveLabel = tr(context, "profile.save");
    if (saving) {
      saveLabel = tr(context, "profile.saving");
    }

    final List<Widget> children = [
      Center(
        child: GestureDetector(
          onTap: uploading ? null : () => handleAvatarTap(user),
          child: Stack(
            children: [
              UserAvatar(user: user, size: 104),
              avatarOverlay,
              Positioned(
                right: 0,
                bottom: 0,
                child: Container(
                  padding: const EdgeInsets.all(7),
                  decoration: BoxDecoration(
                    color: colors.primary,
                    shape: BoxShape.circle,
                    border: Border.all(color: theme.scaffoldBackgroundColor, width: 3),
                  ),
                  child: Icon(Icons.photo_camera_rounded, size: 16, color: colors.onPrimary),
                ),
              ),
            ],
          ),
        ),
      ),
      const SizedBox(height: 8),
      Center(
        child: TextButton(
          onPressed: uploading ? null : () => handleAvatarTap(user),
          child: Text(tr(context, uploading ? "profile.uploading" : "profile.changeAvatar")),
        ),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: nameController,
        textCapitalization: TextCapitalization.words,
        decoration: InputDecoration(labelText: tr(context, "auth.name"), prefixIcon: const Icon(Icons.person_outline_rounded)),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: phoneController,
        keyboardType: TextInputType.phone,
        decoration: InputDecoration(labelText: tr(context, "profile.phone"), prefixIcon: const Icon(Icons.phone_outlined)),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: TextEditingController(text: user.email),
        enabled: false,
        decoration: InputDecoration(
          labelText: tr(context, "auth.email"),
          helperText: tr(context, "profile.emailHint"),
          prefixIcon: const Icon(Icons.mail_outline_rounded),
        ),
      ),
    ];
    if (errorCode != "") {
      children.add(const SizedBox(height: 12));
      children.add(ErrorBanner(text: tr(context, "errors.$errorCode")));
    }
    children.add(const SizedBox(height: 24));
    children.add(FilledButton(onPressed: saving ? null : handleSave, child: Text(saveLabel)));

    return Scaffold(
      appBar: AppBar(title: Text(tr(context, "mobile.editProfile"))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)],
      ),
    );
  }
}
