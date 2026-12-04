// Chạy trước React (nạp đồng bộ trong <head> của index.html). Để ở file riêng thay vì viết thẳng trong
// index.html: Content-Security-Policy (vercel.json) chỉ cho chạy script từ chính domain, không cho script nhúng.

// Báo cho CSS biết trình duyệt có chạy JavaScript (ẩn nội dung dựng sẵn cho AI crawler, xem static-content.css)
document.documentElement.classList.add("js");

// Đặt theme trước khi React chạy để không bị chớp trắng
(function () {
  var theme = localStorage.getItem("theme");
  var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  if (theme === "dark" || (!theme && prefersDark)) {
    document.documentElement.classList.add("dark");
  }
})();
