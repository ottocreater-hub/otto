import { useTranslations } from "next-intl";
import { ListChecks, ShieldCheck, Unplug } from "lucide-react";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { Reveal } from "./reveal";
import { Container, SectionHeading } from "./section-heading";

const CARDS = [
  { key: "card1", icon: ListChecks, iconClass: "text-muted-foreground" },
  { key: "card2", icon: Unplug, iconClass: "text-status-inconclusive-fg" },
  { key: "card3", icon: ShieldCheck, iconClass: "text-muted-foreground" },
] as const;

export function Honesty() {
  const t = useTranslations("marketing.honesty");
  return (
    <section id="honesty" className="scroll-mt-24 py-16 text-center md:py-24">
      <Container>
        <Reveal>
          <DinoMascot pose="no-issues" sizes="176px" className="mx-auto w-36 md:w-44" />
          <SectionHeading centered eyebrow={t("eyebrow")} title={t("title")} className="mt-6">
            {t("lead")}
          </SectionHeading>
        </Reveal>
        <Reveal className="mt-12 grid gap-4 text-left md:grid-cols-3">
          {CARDS.map(({ key, icon: Icon, iconClass }) => (
            <article key={key} className="rounded-2xl border bg-card p-6">
              <Icon aria-hidden="true" className={`size-6 ${iconClass}`} />
              <h3 className="mt-4 text-lg font-semibold">{t(`${key}.title`)}</h3>
              <p className="mt-1.5 text-[15px] text-muted-foreground">{t(`${key}.text`)}</p>
            </article>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}
