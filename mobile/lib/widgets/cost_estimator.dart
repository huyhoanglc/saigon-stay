import "package:material_ui/material_ui.dart";

import "../config.dart";
import "../models/room.dart";
import "../utils/format.dart";
import "common.dart";

// Ước tính chi phí mỗi tháng (giống CostEstimator.jsx của web):
// tiền phòng + từng loại phí × số lượng (kWh, m³ × số người, số người, số xe...).
// Phí tính theo giá nhà nước thì chỉ ghi chú, không cộng vào tổng.
class CostEstimator extends StatefulWidget {
  final Room room;
  const CostEstimator({super.key, required this.room});

  @override
  State<CostEstimator> createState() => _CostEstimatorState();
}

class _CostEstimatorState extends State<CostEstimator> {
  late int people = defaultPeople();
  int vehicles = 1;
  int kwh = 100;
  int waterM3 = 4;

  int maxPeople() {
    if (widget.room.maxOccupants > 0) {
      return widget.room.maxOccupants;
    }
    return 10;
  }

  int defaultPeople() {
    if (maxPeople() < 2) {
      return maxPeople();
    }
    return 2;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final Map<String, Fee> fees = widget.room.building.fees;

    // Chưa có thông tin phí nào thì không cần ước tính
    if (fees.isEmpty) {
      return const SizedBox.shrink();
    }

    // Chỉ hiện ô chỉnh kWh / m³ khi tòa nhà tính theo đơn vị đó
    bool usesKwh = false;
    final Fee? electricity = fees["electricity"];
    if (electricity != null && !electricity.isStatePrice && electricity.unit == "kwh") {
      usesKwh = true;
    }
    bool usesM3 = false;
    final Fee? water = fees["water"];
    if (water != null && !water.isStatePrice && water.unit == "m3") {
      usesM3 = true;
    }

    // Tính từng khoản
    final List<Widget> rows = [buildRow(tr(context, "estimator.rent"), "", widget.room.price, colors)];
    final List<String> stateLabels = [];
    int total = widget.room.price;
    for (final key in feeKeys) {
      final Fee? fee = fees[key];
      if (fee == null) {
        continue;
      }
      final String label = tr(context, "fee.$key");
      if (fee.isStatePrice) {
        stateLabels.add(label);
        continue;
      }
      int quantity = 1;
      if (fee.unit == "kwh") {
        quantity = kwh;
      } else if (fee.unit == "m3") {
        quantity = waterM3 * people;
      } else if (fee.unit == "person") {
        quantity = people;
      } else if (fee.unit == "vehicle") {
        quantity = vehicles;
      }
      String detail = "";
      if (fee.unit != "room" && fee.unit != "month") {
        detail = "${formatShort(fee.amount)} × $quantity ${tr(context, "unit.${fee.unit}")}";
      }
      final int amount = fee.amount * quantity;
      total = total + amount;
      rows.add(buildRow(label, detail, amount, colors));
    }

    // Các ô chỉnh số lượng
    final List<Widget> steppers = [
      NumberStepper(
        label: tr(context, "estimator.people"),
        value: people,
        min: 1,
        max: maxPeople(),
        step: 1,
        onChanged: (value) => setState(() => people = value),
      ),
      NumberStepper(
        label: tr(context, "estimator.vehicles"),
        value: vehicles,
        min: 0,
        max: 10,
        step: 1,
        onChanged: (value) => setState(() => vehicles = value),
      ),
    ];
    if (usesKwh) {
      steppers.add(
        NumberStepper(
          label: tr(context, "estimator.electricityUsage"),
          value: kwh,
          min: 0,
          max: 2000,
          step: 10,
          onChanged: (value) => setState(() => kwh = value),
        ),
      );
    }
    if (usesM3) {
      steppers.add(
        NumberStepper(
          label: tr(context, "estimator.waterUsage"),
          value: waterM3,
          min: 0,
          max: 50,
          step: 1,
          onChanged: (value) => setState(() => waterM3 = value),
        ),
      );
    }

    final List<Widget> notes = [];
    if (stateLabels.isNotEmpty) {
      notes.add(
        Text(
          tr(context, "estimator.statePriceNote", {"items": stateLabels.join(", ")}),
          style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant),
        ),
      );
      notes.add(const SizedBox(height: 4));
    }
    notes.add(
      Text(tr(context, "estimator.disclaimer"), style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
    );

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(tr(context, "estimator.title"), style: theme.textTheme.titleMedium!.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            ...steppers,
            const SizedBox(height: 8),
            Divider(color: colors.outlineVariant),
            ...rows,
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: colors.primary.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  Expanded(child: Text(tr(context, "estimator.total"), style: const TextStyle(fontWeight: FontWeight.w700))),
                  Text(
                    formatPrice(total),
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: colors.primary),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            ...notes,
          ],
        ),
      ),
    );
  }

  Widget buildRow(String label, String detail, int amount, ColorScheme colors) {
    final List<Widget> left = [Text(label)];
    if (detail != "") {
      left.add(Text(detail, style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)));
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: left)),
          Text(formatPrice(amount), style: const TextStyle(fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}

// Ô chỉnh số dạng [ - ] 2 [ + ], dễ bấm trên điện thoại hơn ô gõ số
class NumberStepper extends StatelessWidget {
  final String label;
  final int value;
  final int min;
  final int max;
  final int step;
  final ValueChanged<int> onChanged;

  const NumberStepper({
    super.key,
    required this.label,
    required this.value,
    required this.min,
    required this.max,
    required this.step,
    required this.onChanged,
  });

  void handleMinus() {
    int next = value - step;
    if (next < min) {
      next = min;
    }
    onChanged(next);
  }

  void handlePlus() {
    int next = value + step;
    if (next > max) {
      next = max;
    }
    onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    VoidCallback? onMinus;
    if (value > min) {
      onMinus = handleMinus;
    }
    VoidCallback? onPlus;
    if (value < max) {
      onPlus = handlePlus;
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(child: Text(label)),
          IconButton.outlined(
            onPressed: onMinus,
            icon: const Icon(Icons.remove_rounded, size: 18),
            tooltip: "-",
            visualDensity: VisualDensity.compact,
          ),
          SizedBox(
            width: 52,
            child: Text(value.toString(), textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
          ),
          IconButton.outlined(
            onPressed: onPlus,
            icon: const Icon(Icons.add_rounded, size: 18),
            tooltip: "+",
            visualDensity: VisualDensity.compact,
          ),
        ],
      ),
    );
  }
}
