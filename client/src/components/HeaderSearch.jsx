import QuickSearchBox from "./QuickSearchBox";

// Thanh tìm kiếm gọn trên header, dùng ở mọi trang. Toàn bộ cách tìm + khung gợi ý: QuickSearchBox.jsx
//   autoFocus: tự đặt con trỏ vào ô (khi vừa bấm nút kính lúp trên màn nhỏ)
//   onDone(): gọi sau khi đã chuyển trang, để header đóng thanh tìm kiếm thả xuống
export default function HeaderSearch({ autoFocus, onDone }) {
  return <QuickSearchBox variant="header" autoFocus={autoFocus} onDone={onDone} />;
}
