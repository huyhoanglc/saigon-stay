import "package:material_ui/material_ui.dart";

import "../models/user.dart";
import "common.dart";

// Ảnh đại diện tròn. Chưa có ảnh thì hiện chữ cái đầu của tên trên nền xanh.
class UserAvatar extends StatelessWidget {
  final AppUser user;
  final double size;
  const UserAvatar({super.key, required this.user, this.size = 56});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    Widget content;
    if (user.avatar != "") {
      content = NetworkPhoto(url: user.avatar, width: (size * 3).round());
    } else {
      content = Container(
        color: colors.primary,
        alignment: Alignment.center,
        child: Text(
          user.initials,
          style: TextStyle(color: colors.onPrimary, fontSize: size * 0.38, fontWeight: FontWeight.w700),
        ),
      );
    }
    return ClipOval(child: SizedBox(width: size, height: size, child: content));
  }
}
