// Bộ lọc ở trang chủ được lưu trên URL: /?area=Quận 3&layout=studio&maxPrice=8000000&page=2
// Nhờ vậy gửi link là người khác thấy đúng kết quả, bấm Back không mất bộ lọc, và ô tìm nhanh chỉ cần đổi URL.
// Giá trị mặc định thì không ghi lên URL cho link gọn.

export const DEFAULT_FILTERS = {
  city: "hcm",
  area: "",
  layout: "",
  minPrice: "",
  maxPrice: "",
  sort: "newest",
};

const SORTS = ["newest", "price_asc", "price_desc"];

// Chỉ nhận số nguyên dương, sai thì bỏ (người dùng có thể tự sửa URL linh tinh)
function readPositiveInteger(value) {
  if (!value) {
    return "";
  }
  if (!/^\d+$/.test(value)) {
    return "";
  }
  if (Number(value) <= 0) {
    return "";
  }
  return value;
}

// URLSearchParams → { filters, page }
export function filtersFromSearchParams(params) {
  const filters = { ...DEFAULT_FILTERS };

  const area = params.get("area");
  if (area) {
    filters.area = area;
  }
  const layout = params.get("layout");
  if (layout) {
    filters.layout = layout;
  }
  filters.minPrice = readPositiveInteger(params.get("minPrice"));
  filters.maxPrice = readPositiveInteger(params.get("maxPrice"));

  const sort = params.get("sort");
  if (sort && SORTS.includes(sort)) {
    filters.sort = sort;
  }

  let page = 1;
  const pageText = readPositiveInteger(params.get("page"));
  if (pageText !== "") {
    page = Number(pageText);
  }

  return { filters: filters, page: page };
}

// { filters, page } → object để truyền cho setSearchParams (bỏ giá trị mặc định)
export function filtersToSearchParams(filters, page) {
  const result = {};
  if (filters.area) {
    result.area = filters.area;
  }
  if (filters.layout) {
    result.layout = filters.layout;
  }
  if (filters.minPrice) {
    result.minPrice = String(filters.minPrice);
  }
  if (filters.maxPrice) {
    result.maxPrice = String(filters.maxPrice);
  }
  if (filters.sort && filters.sort !== DEFAULT_FILTERS.sort) {
    result.sort = filters.sort;
  }
  if (page > 1) {
    result.page = String(page);
  }
  return result;
}
