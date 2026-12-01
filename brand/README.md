# Logo SaiGon Stay (phương án A: nhà + tòa căn hộ)

File gốc dạng SVG, lưới 64 × 64, phóng to bao nhiêu cũng nét. Dùng để đưa vào Canva / Figma xuất PNG, PDF.

| File | Dùng cho |
| --- | --- |
| `logo-icon.svg` | Icon trên nền sáng (tòa nhà #047857, nhà #059669) |
| `logo-icon-white.svg` | Icon trắng, đặt trên nền màu hoặc ảnh |
| `logo-icon-dark-bg.svg` | Icon trên nền tối (#34D399 / #10B981) |
| `app-icon.svg` | Ảnh đại diện mạng xã hội: icon trắng trên ô vuông bo góc emerald |
| `app-icon-square.svg` | App icon iOS / Flutter (`flutter_launcher_icons` → `image_path`): nền emerald phủ kín, không bo góc, không trong suốt |
| `app-icon-android-foreground.svg` | Lớp trước của adaptive icon Android (`adaptive_icon_foreground`), nền trong suốt, icon trong vùng an toàn; màu nền `#059669` đặt ở `adaptive_icon_background` |

- Chữ thương hiệu: **Inter** (có đủ dấu tiếng Việt, giống font hệ thống của web), "SaiGon" Bold màu #047857, "Stay" Regular màu #1E293B (nền tối: #34D399 và #F1F5F9). Bản ngang và bản dọc phải cùng font.
- Slogan: "Ở ĐÂU CŨNG NHƯ NHÀ", Inter Medium, chữ hoa, giãn chữ vừa phải, màu #64748B.
- Khoảng trống quanh logo: tối thiểu bằng chiều rộng cửa vòm.
- Trong web dùng component `BrandLogo.jsx` (client và admin) và `public/favicon.svg`, cùng hình với các file này.

## File xuất từ Canva (`export/`)

| File | Cỡ | Ghi chú |
| --- | --- | --- |
| `logo-horizontal.png` | 4000 × 1200 | Logo ngang, nền trắng. Dùng cho slide, tài liệu, banner nền trắng |
| `logo-stacked.png` | 4000 × 4000 | Logo dọc (icon trên, chữ dưới), nền trắng. Dùng cho ảnh vuông, in ấn |

Cần PNG cỡ khác (favicon, app icon, ảnh chia sẻ link) thì xuất lại từ các file SVG ở trên, không cần làm lại logo.
