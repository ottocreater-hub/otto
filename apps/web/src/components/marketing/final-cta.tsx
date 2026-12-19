import { useTranslations } from "next-intl";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { WaitlistForm } from "@/components/waitlist/waitlist-form";
import { Reveal } from "./reveal";
import { Container } from "./section-heading";

/** CTA final. Beta fechado: WaitlistForm (quando abrir, troque pelo HeroUrlForm). */
export function FinalCta() {
  const t = useTranslations("marketing.cta");
  return (
    <section id="join" className="scroll-mt-24 py-16 md:py-24">
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border bg-card px-6 py-16 text-center md:py-24">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-40 left-1/2 size-[600px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(47_191_98/0.14),transparent)]"
            />
            <div className="relative">
              <DinoMascot pose="hero" sizes="160px" className="mx-auto w-40" />
              <h2 className="mx-auto mt-6 max-w-[18ch] font-display text-[40px] leading-[44px] font-semibold tracking-[-0.04em] md:text-[64px] md:leading-[66px]">
                {t("title")}
              </h2>
              <WaitlistForm variant="pill" note="landing" className="mt-10" />
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
