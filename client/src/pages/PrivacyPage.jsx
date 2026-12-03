import InfoArticle from "../components/InfoArticle";
import { PRIVACY_SECTIONS } from "../utils/infoPages";

// Trang Chính sách bảo mật: Google yêu cầu khi web có "Đăng nhập bằng Google",
// và người dùng cũng nên biết web lưu những gì về mình.
export default function PrivacyPage() {
  return <InfoArticle group="privacy" sections={PRIVACY_SECTIONS} />;
}
