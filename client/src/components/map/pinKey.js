// Key của 1 ghim bản đồ: đường + phường + khu vực.
// Tách file riêng vì file component (RoomMap.jsx) chỉ nên export component (react-refresh).
export function pinKey(pin) {
  return pin.street + "|" + pin.ward + "|" + pin.area;
}
