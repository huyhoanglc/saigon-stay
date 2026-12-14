// Khoá nhóm của 1 phòng. Các phòng cùng tòa, cùng loại phòng và cùng "LINK HÌNH ẢNH" trong Excel
// (vd imageRef = "101,201,301,401") là các căn giống nhau, dùng chung 1 bộ ảnh → cùng nhóm.
// Phòng không có imageRef, hoặc imageRef chỉ có 1 mã, thì đứng riêng 1 nhóm.
export function getRoomGroupKey(room) {
  const imageRef = room.imageRef;
  if (imageRef && imageRef.includes(",")) {
    // Bỏ khoảng trắng để "101, 201" và "101,201" là một
    const normalized = imageRef.replace(/\s+/g, "").toUpperCase();
    let buildingId = room.building;
    if (room.building && room.building._id) {
      buildingId = room.building._id;
    }
    return String(buildingId) + "|" + room.layout + "|" + normalized;
  }
  return "room|" + String(room._id);
}

// Khoá nhóm cho danh sách CÔNG KHAI: các căn giống hệt nhau chỉ hiện 1 thẻ.
// Giống getRoomGroupKey (cùng tòa + cùng loại + cùng nhóm "LINK HÌNH ẢNH") nhưng phải CÙNG GIÁ,
// vì khách lọc / sắp xếp theo giá, gộp 2 căn khác giá vào 1 thẻ sẽ hiện sai giá.
// Phòng không có imageRef nhóm nhưng dùng y hệt bộ ảnh của phòng khác (cùng tòa, cùng loại) cũng tính là trùng.
export function getPublicGroupKey(room) {
  let key = getRoomGroupKey(room);
  if (key.startsWith("room|") && room.images && room.images.length > 0) {
    let buildingId = room.building;
    if (room.building && room.building._id) {
      buildingId = room.building._id;
    }
    key = String(buildingId) + "|" + room.layout + "|images|" + room.images.join(",");
  }
  return key + "|" + room.price;
}
