// Dòng chữ hoa hồng "HĐ 6 tháng 40% · HĐ 12 tháng 80%", thiếu mốc nào thì bỏ mốc đó.
// Dùng chung cho thẻ phòng và khung thông tin nội bộ ở trang chi tiết (chỉ nhân viên thấy).
export function commissionText(t, commission) {
  const parts = [];
  if (commission && typeof commission.sixMonths === "number") {
    parts.push(t("staff.months6", { value: commission.sixMonths }));
  }
  if (commission && typeof commission.twelveMonths === "number") {
    parts.push(t("staff.months12", { value: commission.twelveMonths }));
  }
  return parts.join(" · ");
}
