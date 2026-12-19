/* eslint-disable react/jsx-no-literals -- seção escondida (SHOW_PRICING=false); os textos entram em messages/*.json quando o dono aprovar os valores */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Reveal } from "./reveal";
import { Container, SectionHeading } from "./section-heading";

/**
 * Preços: ESCONDIDOS até o dono aprovar valores (spec 02-landing §8). Quando aprovar, ligue a
 * constante e preencha `PRICING_PLANS`. Nenhum valor entra no código antes disso.
 */
export const SHOW_PRICING = false;

export type PricingPlan = {
  name: string;
  price: string;
  period: string;
  limit: string;
  recommended?: boolean;
  href: string;
  cta: string;
};

export const PRICING_PLANS: PricingPlan[] = [];

export function Pricing({ plans = PRICING_PLANS }: { plans?: PricingPlan[] }) {
  return (
    <section id="pricing" className="scroll-mt-24 py-16 md:py-24">
      <Container>
        <Reveal>
          <SectionHeading eyebrow="Pricing" title="Pay for scans, not seats." />
        </Reveal>
        <Reveal className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <article
              key={plan.name}
              className={`rounded-2xl border bg-card p-6 ${plan.recommended ? "border-primary" : ""}`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                {plan.recommended ? <Badge>Most popular</Badge> : null}
              </div>
              <p className="mt-4 font-display text-5xl font-semibold">{plan.price}</p>
              <p className="text-muted-foreground">{plan.period}</p>
              <p className="mt-4 text-sm">{plan.limit}</p>
              <Button
                asChild
                size="cta"
                variant={plan.recommended ? "default" : "outline"}
                className="mt-6 w-full"
              >
                <Link href={plan.href}>{plan.cta}</Link>
              </Button>
            </article>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}
