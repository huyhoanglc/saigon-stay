// Các hàm định dạng hiển thị, giống client/src/utils/format.js của web.

// Chèn dấu chấm mỗi 3 chữ số: 8200000 → "8.200.000"
String groupDigits(int value) {
  final String digits = value.toString();
  String result = "";
  int count = 0;
  // Đi từ phải sang trái, cứ 3 chữ số thì chèn 1 dấu chấm
  for (int i = digits.length - 1; i >= 0; i--) {
    result = digits[i] + result;
    count = count + 1;
    if (count % 3 == 0 && i > 0) {
      result = ".$result";
    }
  }
  return result;
}

// 8200000 → "8.200.000 ₫"
String formatPrice(int value) {
  return "${groupDigits(value)} ₫";
}

// Rút gọn như web: 8200000 → "8,2tr", 3500 → "3,5k", 950 → "950"
String formatShort(int value) {
  if (value >= 1000000) {
    return "${trimDecimal(value / 1000000)}tr";
  }
  if (value >= 1000) {
    return "${trimDecimal(value / 1000)}k";
  }
  return value.toString();
}

// 8.0 → "8", 8.25 → "8,3" (1 chữ số lẻ, dấu phẩy kiểu Việt Nam)
String trimDecimal(double value) {
  final String text = value.toStringAsFixed(1);
  if (text.endsWith(".0")) {
    return text.substring(0, text.length - 2);
  }
  return text.replaceAll(".", ",");
}

// 25.0 → "25", 25.5 → "25,5" (diện tích, số tháng cọc)
String formatNumber(double value) {
  if (value == value.roundToDouble()) {
    return value.toInt().toString();
  }
  return trimDecimal(value);
}

// Ngày dạng "dd/MM/yyyy"
String formatDate(DateTime date) {
  final DateTime local = date.toLocal();
  final String day = local.day.toString().padLeft(2, "0");
  final String month = local.month.toString().padLeft(2, "0");
  return "$day/$month/${local.year}";
}

// Ảnh Cloudinary bản nhỏ: thêm biến đổi vào link để tải ảnh nhẹ hơn, đỡ tốn 4G.
// Vd .../image/upload/v123/abc.jpg → .../image/upload/w_600,q_auto,f_auto/v123/abc.jpg
String thumbnailUrl(String url, int width) {
  const String marker = "/image/upload/";
  if (!url.contains("res.cloudinary.com") || !url.contains(marker)) {
    return url;
  }
  return url.replaceFirst(marker, "${marker}w_$width,q_auto,f_auto/");
}
