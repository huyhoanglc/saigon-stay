import InfoArticle from "../components/InfoArticle";
import { ABOUT_SECTIONS } from "../utils/infoPages";

// Trang Giới thiệu: khách (và AI agent) đọc để biết SaiGon Stay là ai, làm gì
export default function AboutPage() {
  return <InfoArticle group="about" sections={ABOUT_SECTIONS} />;
}
