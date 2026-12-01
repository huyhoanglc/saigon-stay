import "package:material_ui/material_ui.dart";

import "../api/api_client.dart";
import "../models/room.dart";
import "../state/app_state.dart";
import "../widgets/common.dart";

// Số điện thoại Việt Nam: 0 hoặc +84, rồi đầu số 3/5/7/8/9 và 8 chữ số (giống web)
final RegExp phonePattern = RegExp(r"^(0|\+84)(3|5|7|8|9)\d{8}$");

// Mở form "Yêu cầu tư vấn" trượt từ dưới lên
Future<void> showInquirySheet(BuildContext context, Room room) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (context) => InquirySheet(room: room),
  );
}

class InquirySheet extends StatefulWidget {
  final Room room;
  const InquirySheet({super.key, required this.room});

  @override
  State<InquirySheet> createState() => _InquirySheetState();
}

class _InquirySheetState extends State<InquirySheet> {
  final TextEditingController nameController = TextEditingController();
  final TextEditingController phoneController = TextEditingController();
  final TextEditingController noteController = TextEditingController();
  final TextEditingController staffController = TextEditingController();

  bool sending = false;
  bool sent = false;
  String errorCode = "";
  bool filledFromUser = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Đã đăng nhập thì điền sẵn tên và số điện thoại (chỉ làm 1 lần)
    if (filledFromUser) {
      return;
    }
    filledFromUser = true;
    final user = AppScope.of(context).user;
    if (user != null) {
      nameController.text = user.name;
      phoneController.text = user.phone;
    }
  }

  @override
  void dispose() {
    nameController.dispose();
    phoneController.dispose();
    noteController.dispose();
    staffController.dispose();
    super.dispose();
  }

  Future<void> handleSubmit() async {
    // Bỏ khoảng trắng, dấu chấm, gạch ngang trước khi kiểm tra (giống web)
    final String phone = phoneController.text.replaceAll(RegExp(r"[\s.\-]"), "");
    if (phone == "") {
      setState(() {
        errorCode = "PHONE_REQUIRED";
      });
      return;
    }
    if (!phonePattern.hasMatch(phone)) {
      setState(() {
        errorCode = "PHONE_INVALID";
      });
      return;
    }

    setState(() {
      sending = true;
      errorCode = "";
    });
    try {
      await sendInquiry(
        roomId: widget.room.id,
        name: nameController.text.trim(),
        phone: phone,
        note: noteController.text.trim(),
        staffCode: staffController.text.trim(),
      );
      if (!mounted) {
        return;
      }
      setState(() {
        sending = false;
        sent = true;
      });
    } on ApiException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        sending = false;
        errorCode = error.code;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final double keyboard = MediaQuery.of(context).viewInsets.bottom;

    // Gửi xong: hiện lời cảm ơn
    if (sent) {
      return SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(color: theme.colorScheme.primary.withValues(alpha: 0.12), shape: BoxShape.circle),
                child: Icon(Icons.check_rounded, size: 40, color: theme.colorScheme.primary),
              ),
              const SizedBox(height: 16),
              Text(
                tr(context, "inquiry.success"),
                textAlign: TextAlign.center,
                style: theme.textTheme.titleMedium!.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                child: FilledButton(onPressed: () => Navigator.of(context).pop(), child: Text(tr(context, "common.close"))),
              ),
            ],
          ),
        ),
      );
    }

    Widget errorBox = const SizedBox.shrink();
    if (errorCode != "") {
      errorBox = Padding(
        padding: const EdgeInsets.only(top: 12),
        child: Text(tr(context, "errors.$errorCode"), style: TextStyle(color: theme.colorScheme.error, fontWeight: FontWeight.w600)),
      );
    }

    String submitLabel = tr(context, "inquiry.submit");
    if (sending) {
      submitLabel = tr(context, "inquiry.sending");
    }

    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(tr(context, "inquiry.title"), style: theme.textTheme.titleLarge!.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text(tr(context, "inquiry.subtitle"), style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
            const SizedBox(height: 6),
            Text(
              widget.room.displayTitle,
              style: TextStyle(color: theme.colorScheme.primary, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 18),
            TextField(
              controller: nameController,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.next,
              decoration: InputDecoration(labelText: tr(context, "inquiry.name"), hintText: tr(context, "inquiry.namePlaceholder")),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: phoneController,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              onChanged: (value) {
                if (errorCode != "") {
                  setState(() {
                    errorCode = "";
                  });
                }
              },
              decoration: InputDecoration(labelText: "${tr(context, "inquiry.phone")} *", hintText: tr(context, "inquiry.phonePlaceholder")),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: noteController,
              minLines: 2,
              maxLines: 4,
              decoration: InputDecoration(labelText: tr(context, "inquiry.note"), hintText: tr(context, "inquiry.notePlaceholder")),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: staffController,
              textCapitalization: TextCapitalization.characters,
              decoration: InputDecoration(
                labelText: tr(context, "inquiry.staffCode"),
                hintText: tr(context, "inquiry.staffCodePlaceholder"),
              ),
            ),
            errorBox,
            const SizedBox(height: 18),
            FilledButton(onPressed: sending ? null : handleSubmit, child: Text(submitLabel)),
          ],
        ),
      ),
    );
  }
}
