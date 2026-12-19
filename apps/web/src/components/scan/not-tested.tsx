import { CircleMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { SCOPE_CHECKS } from "@/lib/ui/scan-scope";

/**
 * "What Dino didn't test" (spec 06 §5). Sempre presente em `completed`. A lista vem de `SCOPE_CHECKS`
 * (os checks ainda não disponíveis); o motivo e o nome gravados em `summary.checks_skipped` são ignorados:
 * a web traduz pelo código do check, nunca por texto do banco (docs/planos/i18n.md §3, item 4).
 */
export function NotTested() {
  const t = useTranslations("scan.notTested");
  const tCheck = useTranslations("scope.check");
  const items = SCOPE_CHECKS.filter((c) => c.status === "coming_soon");
  return (
    <section id="not-tested" aria-labelledby="not-tested-heading" className="mt-12 scroll-mt-20">
      <h2 id="not-tested-heading" className="font-display text-2xl font-semibold">
        {t("title")}
      </h2>
      <Card className="mt-4 py-0">
        {items.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <ItemGroup className="gap-0 divide-y">
            {items.map((item) => (
              <Item key={item.id} size="sm" className="rounded-none border-0 px-5 py-3">
                <ItemMedia variant="icon">
                  <CircleMinus aria-hidden="true" className="text-muted-foreground" />
                </ItemMedia>
                <ItemContent className="flex-row items-center justify-between gap-3">
                  <ItemTitle>{tCheck(item.id)}</ItemTitle>
                  <span className="text-sm text-muted-foreground">{t("reason")}</span>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        )}
      </Card>
      <p className="mt-3 text-sm text-muted-foreground">{t("footnote")}</p>
    </section>
  );
}
