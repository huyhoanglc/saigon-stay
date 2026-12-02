// Bỏ dấu tiếng Việt + chữ thường để tìm kiếm không cần gõ dấu: "Lý Chính Thắng" → "ly chinh thang"
export function toSearchText(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

// Mọi từ gõ vào đều phải có trong chuỗi (không cần đúng thứ tự): "chinh ly" vẫn ra "Lý Chính Thắng"
export function matchesSearch(text, query) {
  const haystack = toSearchText(text);
  const words = toSearchText(query).split(/\s+/);
  for (const word of words) {
    if (word !== "" && !haystack.includes(word)) {
      return false;
    }
  }
  return true;
}
