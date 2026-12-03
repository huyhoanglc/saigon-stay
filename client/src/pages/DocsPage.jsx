import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import Container from "../components/Container";
import { buildDocsBlocks } from "../../seo/docs.js";

// Trang tài liệu API công khai. Nội dung dựng từ đặc tả OpenAPI (seo/openapi.js) bằng buildDocsBlocks,
// cùng nguồn với HTML dựng sẵn và bản Markdown, nên sửa API chỉ cần sửa 1 chỗ.
export default function DocsPage() {
  const { t } = useTranslation();
  // returnObjects: lấy nguyên nhóm "docs" trong bản dịch
  const blocks = buildDocsBlocks(t("docs", { returnObjects: true }));

  return (
    <Container className="py-8">
      <article className="mx-auto max-w-3xl">
        {blocks.map((block, index) => (
          <DocsBlock key={index} block={block} />
        ))}
      </article>
    </Container>
  );
}

function DocsBlock({ block }) {
  if (block.type === "h1") {
    return (
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-50">{block.text}</h1>
    );
  }

  if (block.type === "h2") {
    return (
      <h2 className="mt-10 break-words font-mono text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100">
        {block.text}
      </h2>
    );
  }

  if (block.type === "p") {
    return <p className="mt-3 text-slate-700 dark:text-slate-300">{block.text}</p>;
  }

  if (block.type === "list") {
    return (
      <ul className="mt-3 list-disc space-y-2 break-words pl-5 text-sm text-slate-700 dark:text-slate-300">
        {block.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  }

  if (block.type === "links") {
    return (
      <ul className="mt-4 space-y-2">
        {block.items.map((link) => {
          const linkClass = "text-emerald-700 underline dark:text-emerald-400";
          // Link tới trang trong app thì dùng <Link>, file (openapi.json, llms.txt...) thì dùng <a>
          if (link.href === "/" || link.href.indexOf(".") === -1) {
            return (
              <li key={link.href}>
                <Link to={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            );
          }
          return (
            <li key={link.href}>
              <a href={link.href} className={linkClass}>
                {link.label}
              </a>
            </li>
          );
        })}
      </ul>
    );
  }

  // block.type === "code": ví dụ lệnh curl, cuộn ngang khi dài hơn màn hình
  return (
    <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-100 p-3 text-xs text-slate-800 dark:bg-slate-900 dark:text-slate-200">
      <code>{block.text}</code>
    </pre>
  );
}
