import "package:material_ui/material_ui.dart";

import "../api/api_client.dart";
import "../config.dart";
import "../utils/format.dart";
import "../widgets/common.dart";

// Bảng lọc trượt từ dưới lên: khu vực, loại phòng, khoảng giá, sắp xếp.
// Bấm "Xem kết quả" thì trả về bộ lọc mới, bấm ra ngoài thì giữ nguyên bộ lọc cũ.
Future<RoomQuery?> showFilterSheet(BuildContext context, RoomQuery current) {
  return showModalBottomSheet<RoomQuery>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (context) => FilterSheet(initial: current),
  );
}

class FilterSheet extends StatefulWidget {
  final RoomQuery initial;
  const FilterSheet({super.key, required this.initial});

  @override
  State<FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<FilterSheet> {
  // Sửa trên bản sao, chỉ áp dụng khi bấm "Xem kết quả"
  late RoomQuery query = widget.initial.copy();

  // Thanh kéo giá: 0 ở bên trái = không giới hạn dưới, max ở bên phải = không giới hạn trên
  late RangeValues priceRange = RangeValues(
    query.minPrice.toDouble(),
    (query.maxPrice == 0 ? priceSliderMax : query.maxPrice).toDouble(),
  );

  void handleReset() {
    setState(() {
      query.area = "";
      query.layout = "";
      query.minPrice = 0;
      query.maxPrice = 0;
      query.sort = "newest";
      priceRange = RangeValues(0, priceSliderMax.toDouble());
    });
  }

  void handleApply() {
    query.minPrice = priceRange.start.round();
    // Kéo hết cỡ sang phải nghĩa là không giới hạn giá trên
    if (priceRange.end.round() >= priceSliderMax) {
      query.maxPrice = 0;
    } else {
      query.maxPrice = priceRange.end.round();
    }
    Navigator.of(context).pop(query);
  }

  // 1 nhóm lựa chọn dạng thẻ (chọn lại thẻ đang chọn thì bỏ chọn)
  Widget buildChoices(List<String> values, String selected, String Function(String) label, void Function(String) onSelect) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final value in values)
          ChoiceChip(
            label: Text(label(value)),
            selected: selected == value,
            showCheckmark: false,
            onSelected: (isSelected) {
              setState(() {
                if (isSelected) {
                  onSelect(value);
                } else {
                  onSelect("");
                }
              });
            },
          ),
      ],
    );
  }

  Widget buildTitle(String text) {
    return Padding(
      padding: const EdgeInsets.only(top: 20, bottom: 10),
      child: Text(text, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    // Chữ mô tả khoảng giá đang chọn
    final int minValue = priceRange.start.round();
    final int maxValue = priceRange.end.round();
    String priceText = tr(context, "mobile.anyPrice");
    if (minValue > 0 && maxValue < priceSliderMax) {
      priceText = "${formatShort(minValue)} – ${formatShort(maxValue)}";
    } else if (minValue > 0) {
      priceText = tr(context, "mobile.priceFrom", {"price": formatShort(minValue)});
    } else if (maxValue < priceSliderMax) {
      priceText = tr(context, "mobile.priceUpTo", {"price": formatShort(maxValue)});
    }

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              children: [
                Expanded(
                  child: Text(tr(context, "mobile.filters"), style: theme.textTheme.titleLarge!.copyWith(fontWeight: FontWeight.w800)),
                ),
                TextButton(onPressed: handleReset, child: Text(tr(context, "filters.reset"))),
              ],
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  buildTitle(tr(context, "filters.sort")),
                  buildChoices(
                    ["newest", "price_asc", "price_desc"],
                    query.sort,
                    (value) => tr(context, "sort.$value"),
                    // Sắp xếp luôn phải có 1 lựa chọn: bỏ chọn thì về "Mới nhất"
                    (value) => query.sort = value == "" ? "newest" : value,
                  ),
                  buildTitle(tr(context, "filters.area")),
                  buildChoices(areas, query.area, (value) => value, (value) => query.area = value),
                  buildTitle(tr(context, "filters.layout")),
                  buildChoices(layouts, query.layout, (value) => tr(context, "layout.$value"), (value) => query.layout = value),
                  Row(
                    children: [
                      Expanded(child: buildTitle(tr(context, "filters.priceRange"))),
                      Padding(
                        padding: const EdgeInsets.only(top: 10),
                        child: Text(priceText, style: TextStyle(fontWeight: FontWeight.w700, color: theme.colorScheme.primary)),
                      ),
                    ],
                  ),
                  RangeSlider(
                    values: priceRange,
                    min: 0,
                    max: priceSliderMax.toDouble(),
                    divisions: priceSliderMax ~/ priceSliderStep,
                    onChanged: (values) {
                      setState(() {
                        priceRange = values;
                      });
                    },
                  ),
                ],
              ),
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
              child: SizedBox(
                width: double.infinity,
                child: FilledButton(onPressed: handleApply, child: Text(tr(context, "mobile.applyFilters"))),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
