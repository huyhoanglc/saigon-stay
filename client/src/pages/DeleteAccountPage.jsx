import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import Container from "../components/Container";

// Trang công khai hướng dẫn xoá tài khoản.
// Google Play yêu cầu một đường link web cho việc này (người đã gỡ app vẫn xoá được tài khoản).
export default function DeleteAccountPage() {
  const { t } = useTranslation();

  // returnObjects: lấy nguyên mảng các bước trong bản dịch
  const steps = t("deleteAccount.steps", { returnObjects: true });
  const removed = t("deleteAccount.removed", { returnObjects: true });

  let stepList = null;
  if (Array.isArray(steps)) {
    stepList = (
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-slate-700 dark:text-slate-300">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    );
  }

  let removedList = null;
  if (Array.isArray(removed)) {
    removedList = (
      <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
        {removed.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  }

  return (
    <Container className="py-8">
      <article className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-50">
          {t("deleteAccount.title")}
        </h1>
        <p className="mt-4 text-slate-700 dark:text-slate-300">{t("deleteAccount.intro")}</p>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {t("deleteAccount.stepsTitle")}
          </h2>
          {stepList}
          <Link
            to="/profile"
            className="mt-4 inline-block rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
          >
            {t("deleteAccount.goProfile")}
          </Link>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {t("deleteAccount.removedTitle")}
          </h2>
          {removedList}
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {t("deleteAccount.helpTitle")}
          </h2>
          <p className="mt-3 text-slate-700 dark:text-slate-300">{t("deleteAccount.help")}</p>
        </section>
      </article>
    </Container>
  );
}
