import "package:material_ui/material_ui.dart";

import "../widgets/common.dart";

// Xem ảnh toàn màn hình: vuốt ngang đổi ảnh, chụm 2 ngón để phóng to
class GalleryScreen extends StatefulWidget {
  final List<String> images;
  final int initialIndex;
  const GalleryScreen({super.key, required this.images, this.initialIndex = 0});

  @override
  State<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends State<GalleryScreen> {
  late final PageController controller = PageController(initialPage: widget.initialIndex);
  late int index = widget.initialIndex;

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final String counter = tr(context, "mobile.photos", {"index": index + 1, "total": widget.images.length});
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(counter, style: const TextStyle(color: Colors.white, fontSize: 16)),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.close_rounded),
          tooltip: tr(context, "common.close"),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: PageView.builder(
        controller: controller,
        itemCount: widget.images.length,
        onPageChanged: (value) {
          setState(() {
            index = value;
          });
        },
        itemBuilder: (context, position) {
          return InteractiveViewer(
            minScale: 1,
            maxScale: 4,
            child: Center(child: NetworkPhoto(url: widget.images[position], width: 1600, fit: BoxFit.contain)),
          );
        },
      ),
    );
  }
}
