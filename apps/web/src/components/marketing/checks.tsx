import { useTranslations } from "next-intl";
import { CATEGORY, type TestCategory } from "@/lib/ui/labels";
import { Reveal } from "./reveal";
import { Container, SectionHeading } from "./section-heading";

const CHECK_CATEGORIES: readonly TestCategory[] = [
  "navigation",
  "auth",
  "form",
  "responsive",
  "ux",
  "console_network",
];

export function Checks() {
  const t = useTranslations("marketing.checks");
  return (
    <section id="checks" className="scroll-mt-24 py-16 md:py-24">
      <Container>
        <Reveal>
          <SectionHeading eyebrow={t("eyebrow")} title={t("title")}>
            {t("lead")}
          </SectionHeading>
        </Reveal>
        <Reveal>
          <ul className="mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {CHECK_CATEGORIES.map((category) => {
              const Icon = CATEGORY[category].icon;
              return (
                <li key={category} className="bg-card p-6 md:p-8">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold">{t(`${category}.title`)}</h3>
                  <p className="mt-1.5 text-[15px] text-muted-foreground">
                    {t(`${category}.text`)}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="mt-6 text-sm text-muted-foreground">{t("note")}</p>
        </Reveal>
      </Container>
    </section>
  );
}
