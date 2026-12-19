import { useTranslations } from "next-intl";
import { DinoMark } from "@/components/brand/dino-mark";
import { Badge } from "@/components/ui/badge";
import { WaitlistForm } from "@/components/waitlist/waitlist-form";
import { Container } from "./section-heading";

const WORKS_WITH = ["Lovable", "Bolt", "Replit", "Cursor", "Claude Code"] as const;

/** Herói (estático, Server Component). Beta fechado: o formulário é o da lista de espera. */
export function Hero() {
  const t = useTranslations("marketing.hero");
  const names = WORKS_WITH.map((name, i) => (
    <span key={name}>
      <span className="font-medium text-foreground/80">{name}</span>
      {i < WORKS_WITH.length - 1 ? ", " : ""}
    </span>
  ));
  return (
    <section
      id="top"
      className="relative overflow-hidden pt-32 pb-16 text-center md:pt-48 md:pb-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-24 left-1/2 size-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(47_191_98/0.18),transparent)] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)] bg-[size:56px_56px] opacity-40"
      />
      <Container className="relative">
        <Badge
          variant="outline"
          className="h-8 gap-2 rounded-full bg-card/60 px-3 text-sm font-medium text-muted-foreground"
        >
          <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
          {t("chip")}
        </Badge>

        <h1 className="mx-auto mt-6 max-w-[16ch] font-display text-[44px] leading-[46px] font-semibold tracking-[-0.045em] text-balance sm:max-w-none sm:text-[56px] sm:leading-[58px] lg:text-[88px] lg:leading-[88px]">
          {t("title1")}
          <br />
          {t.rich("title2", {
            mark: () => (
              <span className="ml-[0.08em] mr-[0.02em] inline-flex size-[0.9em] items-center justify-center rounded-[0.22em] border bg-card align-[-0.12em]">
                <DinoMark blink className="size-[0.72em]" />
              </span>
            ),
            dino: (chunks) => <span className="text-primary">{chunks}</span>,
          })}
        </h1>

        <p className="mx-auto mt-6 max-w-[620px] text-lg leading-7 text-muted-foreground md:text-xl md:leading-8">
          {t("subtitle")}
        </p>

        <WaitlistForm variant="pill" note="landing" className="mt-10" />

        <p className="mt-8 text-sm text-muted-foreground">
          {t.rich("worksWith", { names: () => <>{names}</> })}
        </p>
      </Container>
    </section>
  );
}
