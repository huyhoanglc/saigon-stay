import "dart:convert";

import "package:flutter/services.dart";

// Bộ dịch tự viết, cách dùng giống i18next của web:
//   t("room.hot")                          → "Hot"
//   t("detail.people", {"count": 2})       → "2 người"
//   t("mobile.resultCount", {"count": 1})  → tiếng Anh tự chọn key "_one" / "_other"
// File dịch nằm ở assets/i18n/vi.json và en.json (chép từ web khách, thêm nhóm "mobile").
class Translator {
  Map<String, dynamic> data = {};
  String language = "vi";

  Future<void> load(String lang) async {
    final String text = await rootBundle.loadString("assets/i18n/$lang.json");
    data = jsonDecode(text);
    language = lang;
  }

  String t(String key, [Map<String, Object> params = const {}]) {
    // Số nhiều: có "count" thì thử key "_one" / "_other" trước (tiếng Anh dùng, tiếng Việt không có)
    String lookupKey = key;
    if (params.containsKey("count")) {
      String suffix = "_other";
      if (params["count"] == 1) {
        suffix = "_one";
      }
      if (find(key + suffix) != null) {
        lookupKey = key + suffix;
      }
    }

    final dynamic value = find(lookupKey);
    if (value is! String) {
      // Chưa có bản dịch thì hiện luôn key để dễ phát hiện thiếu
      return key;
    }

    String result = value;
    for (final name in params.keys) {
      result = result.replaceAll("{{$name}}", params[name].toString());
    }
    return result;
  }

  // Đi theo từng phần của key: "room.hot" → data["room"]["hot"]
  dynamic find(String key) {
    dynamic current = data;
    for (final part in key.split(".")) {
      if (current is Map<String, dynamic> && current.containsKey(part)) {
        current = current[part];
      } else {
        return null;
      }
    }
    return current;
  }

  // Lấy nguyên 1 mảng trong file dịch (vd các bước trong hướng dẫn)
  List<String> list(String key) {
    final dynamic value = find(key);
    final List<String> result = [];
    if (value is List) {
      for (final item in value) {
        if (item is String) {
          result.add(item);
        }
      }
    }
    return result;
  }
}
