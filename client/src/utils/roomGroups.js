// Mã các căn giống hệt nhau trong cùng 1 thẻ (danh sách gọi API với grouped=true, server trả sameRooms).
// Trả mảng mã ["101", "201", "301"] khi nhóm có từ 2 căn, còn lại trả mảng rỗng.
export function sameRoomCodes(room) {
  const codes = [];
  if (!room.sameRooms || room.sameRooms.length < 2) {
    return codes;
  }
  for (const item of room.sameRooms) {
    codes.push(item.code);
  }
  return codes;
}
