"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { ChartDuotoneIcon, InfoIcon, LayersIcon } from "@/components/icons";
import { showUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { ScreenBody } from "@/components/studio/frame";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { LoadError, ListSkeleton, PlainHeader } from "@/components/studio/series/screen-parts";
import { useTemplateLookup } from "@/components/studio/series/templates";
import { useSeriesList, useTemplateList } from "@/components/studio/series/use-library";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isPlatform } from "@/lib/cards/model";
import { RESULT_METRICS, type ResultGroup } from "@/lib/results/model";
import { summarize } from "@/lib/results/summary";
import { cn } from "@/lib/utils";
import { metricFromParam, metricParam } from "./metric";

/** Um grupo da comparação. As barras são enfeite: o número escrito é a informação. */
function Group({
  title,
  group,
  label,
}: {
  title: string;
  group: ResultGroup;
  label: (key: string) => { icon: ReactNode; name: string };
}) {
  const t = useTranslations("studio.results");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const max = Math.max(0, ...group.rows.map((r) => r.median ?? 0));
  if (group.rows.length === 0) return null;
  return (
    <section className="min-w-0">
      <h2 className="mb-2 text-[17px] leading-6 font-semibold">{title}</h2>
      <ul>
        {group.rows.map((row) => {
          const { icon, name } = label(row.key);
          return (
            <li
              key={row.key}
              className={cn("-mx-4 rounded-xl px-4 py-3.5", row.best && "bg-accent/60")}
            >
              <div className="flex min-w-0 items-center gap-2">
                {icon}
                <span className="min-w-0 truncate text-[15px] font-medium">{name}</span>
                {row.best ? (
                  <Badge className="shrink-0 text-xs font-semibold">{t("best")}</Badge>
                ) : null}
                <span className="ml-auto shrink-0 text-[13px] text-muted-foreground">
                  {t("posts", { count: row.posts })}
                </span>
              </div>
              {row.median === null ? (
                <p className="mt-1.5 text-[13px] leading-[18px] text-muted-foreground">
                  {t("missing", { count: row.missing })}
                </p>
              ) : (
                <div className="mt-2 flex items-center gap-4">
                  <div aria-hidden="true" className="h-2 min-w-0 flex-1">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        row.best ? "bg-primary" : "bg-muted-foreground/45",
                      )}
                      style={{ width: max > 0 ? `${(row.median / max) * 100}%` : 0 }}
                    />
                  </div>
                  <span className="min-w-14 shrink-0 text-right text-[15px] font-semibold tabular-nums">
                    {number.format(row.median)}
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {group.tie ? <p className="mt-1 text-[13px] text-muted-foreground">{t("tie")}</p> : null}
    </section>
  );
}

/** Tela "Números": o que foi melhor, por rede, série e modelo, com os números anotados nos cartões. */
export function NumbersView() {
  const t = useTranslations("studio");
  const pathname = usePathname();
  const params = useSearchParams();
  const { cards, state, refresh } = useCards();
  const series = useSeriesList();
  const templates = useTemplateList();
  const templateOf = useTemplateLookup(templates.rows);
  const metric = metricFromParam(params.get("by"));
  const summary = useMemo(() => summarize(cards, metric), [cards, metric]);

  const states = [state, series.state, templates.state];
  const failed = states.includes("error");
  const loading = !failed && states.includes("loading");

  const retry = () => {
    if (state === "error") void refresh();
    if (series.state === "error") series.retry();
    if (templates.state === "error") templates.retry();
  };

  let body: ReactNode;
  if (failed) {
    body = <LoadError message={t("results.loadError")} onRetry={retry} />;
  } else if (loading) {
    body = <ListSkeleton />;
  } else if (!summary.hasResults) {
    body = (
      <Empty>
        <EmptyHeader>
          <EmptyMedia className="size-16 rounded-full bg-accent text-accent-foreground">
            <ChartDuotoneIcon aria-hidden="true" className="size-8" />
          </EmptyMedia>
          <EmptyTitle className="text-[17px] font-semibold">{t("results.emptyTitle")}</EmptyTitle>
          <EmptyDescription>{t("results.emptyText")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="secondary" className="max-md:h-11">
            <Link href="/board">{t("results.emptyAction")}</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  } else {
    body = (
      <>
        <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span id="numbers-by" className="text-sm text-muted-foreground">
            {t("results.by")}
          </span>
          <Select
            value={metric}
            onValueChange={(value) => {
              const next = new URLSearchParams(params.toString());
              next.set("by", metricParam(value));
              // Só o endereço: pedir a tela ao servidor levaria ao login com a sessão encerrada.
              showUrl(`${pathname}?${next.toString()}`, { replace: true });
            }}
          >
            <SelectTrigger
              aria-labelledby="numbers-by"
              className="min-w-48 data-[size=default]:h-9 max-md:data-[size=default]:h-11"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESULT_METRICS.map((m) => (
                <SelectItem key={m} value={m}>
                  {t(`result.${metricParam(m)}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
          <Group
            title={t("results.network")}
            group={summary.byPlatform}
            label={(key) =>
              isPlatform(key)
                ? {
                    icon: <PlatformIcon platform={key} className="size-4.5" />,
                    name: t(`platform.${key}`),
                  }
                : { icon: null, name: key }
            }
          />
          <Group
            title={t("results.series")}
            group={summary.bySeries}
            label={(key) => ({
              icon: <LayersIcon aria-hidden="true" className="size-4.5 shrink-0" />,
              // série criada em outra aba agora há pouco: o nome chega na próxima releitura
              name: series.rows.find((s) => s.id === key)?.name ?? t("series.title"),
            })}
          />
          <Group
            title={t("results.template")}
            group={summary.byTemplate}
            label={(key) => ({
              icon: null,
              name: templateOf(key)?.name ?? t("series.templateGone"),
            })}
          />
        </div>
        <p className="mt-8 flex max-w-[36rem] gap-2.5 rounded-xl bg-muted p-4 text-[13px] leading-[18px]">
          <InfoIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          {t("results.middle")}
        </p>
      </>
    );
  }

  return (
    <div className="desktop:sm:flex desktop:sm:min-h-0 desktop:sm:flex-1 desktop:sm:flex-col">
      <PlainHeader title={t("results.title")} />
      <ScreenBody className="desktop:sm:max-w-[1080px]">{body}</ScreenBody>
    </div>
  );
}
