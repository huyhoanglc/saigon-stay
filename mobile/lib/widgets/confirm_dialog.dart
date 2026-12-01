import "package:material_ui/material_ui.dart";

import "common.dart";

// Hỏi xác nhận trước hành động quan trọng (xoá, đăng xuất...), giống ConfirmDialog của web.
// Trả về true nếu người dùng bấm xác nhận.
Future<bool> askConfirm(
  BuildContext context, {
  required String title,
  required String message,
  required String confirmLabel,
  bool danger = false,
}) async {
  final bool? result = await showDialog<bool>(
    context: context,
    builder: (dialogContext) {
      final colors = Theme.of(dialogContext).colorScheme;
      ButtonStyle? confirmStyle;
      if (danger) {
        confirmStyle = FilledButton.styleFrom(backgroundColor: colors.error, foregroundColor: colors.onError);
      }
      return AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(tr(dialogContext, "confirm.cancel")),
          ),
          FilledButton(
            style: confirmStyle,
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(confirmLabel),
          ),
        ],
      );
    },
  );
  return result == true;
}
