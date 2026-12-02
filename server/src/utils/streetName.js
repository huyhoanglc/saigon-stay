// Đưa chữ về cùng 1 kiểu mã trước khi so sánh:
// - Dấu tiếng Việt có 2 cách lưu (dựng sẵn / tổ hợp): normalize("NFC") gộp về 1 cách.
// - Chữ "Ð" (U+00D0, chữ Iceland) trông y hệt "Đ" tiếng Việt (U+0110), một số tên đường trên
//   OpenStreetMap gõ nhầm bằng chữ này (vd "Ðiện Biên Phủ"), nên đổi về "Đ".
export function normalizeVietnamese(text) {
  return text.normalize("NFC").replace(/Ð/g, "Đ").replace(/ð/g, "đ");
}

// Chuẩn hoá tên đường trước khi tra bản đồ / so với tên trên OpenStreetMap:
// "Hẻm 499 Cách Mạng Tháng Tám" → "Cách Mạng Tháng Tám" (bản đồ không có tên hẻm)
// "Đường Lê Văn Sỹ" → "Lê Văn Sỹ" (OpenStreetMap hay ghi kèm chữ "Đường")
// "Đuòng số 9" → "số 9" (gõ nhầm trong file Excel; tên trên bản đồ "Đường số 9" cũng thành "số 9")
export function cleanStreetName(street) {
  let name = normalizeVietnamese(street).trim();
  name = name.replace(/^(hẻm xe hơi|hxh|hẻm|hem|kiệt|ngõ|ngách)\s*[\d/]*\s*/i, "");
  // Chữ "Đường" và các kiểu gõ nhầm hay gặp. Phải có khoảng trắng phía sau để không cắt nhầm
  // tên bắt đầu bằng "Đ" như "Điện Biên Phủ", "Đinh Tiên Hoàng".
  name = name.replace(/^(đường|đuòng|đưòng|đuờng|duong)\s+/i, "");
  name = name.replace(/^đ\.\s*/i, "");
  return name.trim();
}

// Tên đường trên OpenStreetMap: chỉ bỏ chữ "Đường" phía trước ("Đường Lê Văn Sỹ" → "Lê Văn Sỹ").
// KHÔNG bỏ "Hẻm ...": "Hẻm 112 Bùi Hữu Nghĩa" là hẻm, không phải đường Bùi Hữu Nghĩa,
// bỏ đi thì hẻm sẽ bị vẽ chung với đường chính.
export function cleanMapStreetName(name) {
  let result = normalizeVietnamese(name).trim();
  result = result.replace(/^đường\s+/i, "");
  return result.trim();
}
