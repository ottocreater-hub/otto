import { Ban, CircleCheck, CircleDashed } from "lucide-react";
import { useTranslations } from "next-intl";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  SCOPE_COMING_SOON,
  SCOPE_FOOTNOTES,
  SCOPE_IN_SCAN,
  SCOPE_NEVER,
} from "@/lib/ui/scan-scope";

function Group({
  title,
  items,
  icon,
  iconClass,
}: {
  title: string;
  items: readonly { id: string; text: string }[];
  icon: React.ReactNode;
  iconClass: string;
}) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="mb-2.5 text-xs font-medium tracking-wider text-muted-foreground uppercase">
        {title}
      </h3>
      <ul className="space-y-2.5 text-sm">
        {items.map(({ id, text }) => (
          <li key={id} className="flex gap-2.5">
            <span className={`mt-0.5 shrink-0 ${iconClass}`} aria-hidden="true">
              {icon}
            </span>
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Conteúdo do painel "What Dino will do" (spec 04 §3). Vem de `lib/ui/scan-scope.ts`. */
export function ScopeList() {
  const t = useTranslations("scope");
  return (
    <>
      <Group
        title={t("heading.inScan")}
        items={SCOPE_IN_SCAN.map((id) => ({ id, text: t(`inScan.${id}`) }))}
        icon={<CircleCheck className="size-4" />}
        iconClass="text-status-passed-fg"
      />
      <Group
        title={t("heading.comingSoon")}
        items={SCOPE_COMING_SOON.map((id) => ({ id, text: t(`comingSoon.${id}`) }))}
        icon={<CircleDashed className="size-4" />}
        iconClass="text-muted-foreground"
      />
      <Group
        title={t("heading.never")}
        items={SCOPE_NEVER.map((id) => ({ id, text: t(`never.${id}`) }))}
        icon={<Ban className="size-4" />}
        iconClass="text-muted-foreground"
      />
      <div className="mt-6 space-y-1 text-xs text-muted-foreground">
        {SCOPE_FOOTNOTES.map((id) => (
          <p key={id}>{t(`footnote.${id}`)}</p>
        ))}
      </div>
    </>
  );
}

export function ScopePanel() {
  const t = useTranslations("scope");
  return (
    <Card className="bg-muted/40 lg:sticky lg:top-24">
      <CardHeader>
        <CardTitle className="font-display text-lg">{t("panelTitle")}</CardTitle>
        <CardAction className="max-lg:hidden">
          <DinoMascot pose="scanning" className="w-24" sizes="96px" />
        </CardAction>
      </CardHeader>
      <CardContent>
        <ScopeList />
      </CardContent>
    </Card>
  );
}
