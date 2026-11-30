import { escapeRegex } from "./validate.js";

// Tìm kiếm cho trang admin:
//   - tách từ khoá thành từng từ, mỗi từ chỉ cần khớp ở 1 trường bất kỳ, không cần đúng thứ tự
//     ("493 cách mạng" vẫn ra "493/58 Cách Mạng Tháng Tám")
//   - không cần gõ dấu: "cach mang" khớp "Cách Mạng", "dao" khớp "Đảo"
// MongoDB không tự bỏ dấu khi so chuỗi, nên đổi mỗi chữ cái thành 1 nhóm gồm mọi dạng có dấu của nó,
// ví dụ "a" → [aàáảãạăằắẳẵặâầấẩẫậ]. Dữ liệu trong DB không cần sửa gì.

const ACCENT_GROUPS = {
  a: "aàáảãạăằắẳẵặâầấẩẫậ",
  e: "eèéẻẽẹêềếểễệ",
  i: "iìíỉĩị",
  o: "oòóỏõọôồốổỗộơờớởỡợ",
  u: "uùúủũụưừứửữự",
  y: "yỳýỷỹỵ",
  d: "dđ",
};

// Bỏ dấu: "Cách Mạng" → "Cach Mang", "Đảo" → "Dao"
export function removeAccents(text) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

// 1 từ → RegExp khớp mọi cách viết có dấu / không dấu, không phân biệt hoa thường
export function wordToRegex(word) {
  const plain = removeAccents(word).toLowerCase();
  let pattern = "";
  for (const char of plain) {
    const group = ACCENT_GROUPS[char];
    if (group) {
      // Ghi rõ cả chữ hoa, không trông vào cờ "i" cho chữ có dấu
      pattern = pattern + "[" + group + group.toUpperCase() + "]";
    } else {
      pattern = pattern + escapeRegex(char);
    }
  }
  return new RegExp(pattern, "i");
}

// Tách từ khoá thành các từ (bỏ khoảng trắng thừa). Tối đa 8 từ để query không quá nặng.
export function splitWords(keyword) {
  const words = [];
  for (const part of keyword.trim().split(/\s+/)) {
    if (part !== "" && words.length < 8) {
      words.push(part);
    }
  }
  return words;
}

// Điều kiện tìm kiếm cho 1 collection: mỗi từ phải khớp ít nhất 1 trong các trường.
// Trả về mảng điều kiện để đẩy vào $and. Ví dụ fields = ["name", "email"].
export function buildWordConditions(keyword, fields) {
  const conditions = [];
  for (const word of splitWords(keyword)) {
    const regex = wordToRegex(word);
    const anyField = [];
    for (const field of fields) {
      anyField.push({ [field]: regex });
    }
    conditions.push({ $or: anyField });
  }
  return conditions;
}
