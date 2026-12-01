import { useId } from "react";

// Logo SaiGon Stay: ngôi nhà phía trước + tòa căn hộ phía sau (tự vẽ, lưới 64 × 64).
// Ô cửa sổ, cửa vòm và khe hở giữa 2 khối đều là phần khoét rỗng (fill-rule evenodd + mask),
// nên nền sáng hay tối đều tự lộ ra đúng màu, không cần 2 bản logo.
// Màu lấy theo currentColor: đổi bằng class text-... ở chỗ dùng.
// File favicon public/favicon.svg dùng đúng hình này. Có 2 bản giống nhau ở client và admin.

// Hình ngôi nhà, dùng 2 lần: vẽ nhà, và làm khuôn khoét khe hở trên tòa nhà
const HOUSE = "M8 33 29 15l21 18v22a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4Z";

export default function BrandLogo({ className }) {
  // Mỗi logo trên trang cần id mask riêng, tránh trùng id khi có nhiều logo
  const maskId = "logo-gap-" + useId().replace(/:/g, "");

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <rect width="64" height="64" fill="#fff" />
          <path d={HOUSE} fill="#000" stroke="#000" strokeWidth="5" strokeLinejoin="round" />
        </mask>
      </defs>
      {/* Tòa căn hộ phía sau, 4 ô cửa khoét rỗng, phần bị nhà che được khoét thêm 1 khe hở */}
      <path
        mask={"url(#" + maskId + ")"}
        fill="currentColor"
        fillRule="evenodd"
        d="M40 5h12a4 4 0 0 1 4 4v32a4 4 0 0 1-4 4H40a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Zm1 6v5h4v-5Zm7 0v5h4v-5Zm-7 9v5h4v-5Zm7 0v5h4v-5Z"
      />
      {/* Ngôi nhà phía trước, cửa vòm khoét rỗng */}
      <path fill="currentColor" fillRule="evenodd" d={HOUSE + "m15 26V45a6 6 0 0 1 12 0v14Z"} />
    </svg>
  );
}
