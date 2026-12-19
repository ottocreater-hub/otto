import { useTranslations } from "next-intl";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Reveal } from "./reveal";
import { Container, SectionHeading } from "./section-heading";

/** As 7 perguntas de `faq.q1`…`faq.a7`. A âncora `#faq` não muda entre idiomas. */
const FAQ_KEYS = ["1", "2", "3", "4", "5", "6", "7"] as const;

export function Faq() {
  const t = useTranslations("faq");
  return (
    <section id="faq" className="scroll-mt-24 py-16 md:py-24">
      <Container className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
        <Reveal>
          <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
        </Reveal>
        <Reveal>
          <Accordion type="single" collapsible>
            {FAQ_KEYS.map((n) => (
              <AccordionItem key={n} value={n} className="border-b">
                <AccordionTrigger className="py-5 text-left text-lg font-medium hover:no-underline aria-expanded:no-underline">
                  {t(`q${n}`)}
                </AccordionTrigger>
                <AccordionContent className="pb-5 leading-7 text-muted-foreground">
                  {t(`a${n}`)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </Container>
    </section>
  );
}
