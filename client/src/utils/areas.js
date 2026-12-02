// Đổi chuỗi "Quận 3,Quận 10" → mảng ["Quận 3", "Quận 10"].
// Bộ lọc khu vực lưu dạng chuỗi để mảng phụ thuộc của useEffect chỉ chứa giá trị đơn.
export function splitAreas(value) {
  const result = [];
  if (!value) {
    return result;
  }
  for (const part of value.split(",")) {
    const name = part.trim();
    if (name !== "") {
      result.push(name);
    }
  }
  return result;
}
