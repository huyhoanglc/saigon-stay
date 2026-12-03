import InfoArticle from "../components/InfoArticle";
import { CONTACT_SECTIONS } from "../utils/infoPages";

// Trang Liên hệ: hướng dẫn các cách liên hệ SaiGon Stay
export default function ContactPage() {
  return <InfoArticle group="contact" sections={CONTACT_SECTIONS} />;
}
