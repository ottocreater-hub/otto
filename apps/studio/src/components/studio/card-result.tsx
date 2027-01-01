"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CardFields } from "@/lib/cards/model";
import {
  httpsUrl,
  parseResultNumber,
  RESULT_METRICS,
  type ResultMetric,
} from "@/lib/results/model";
import { cn } from "@/lib/utils";

export type ResultKey = "result_url" | ResultMetric;

const LABELS = {
  result_views: "views",
  result_likes: "likes",
  result_comments: "comments",
  result_saves: "saves",
  result_followers: "followers",
} as const satisfies Record<ResultMetric, string>;

type Parsed<V> = { ok: true; value: V | null } | { ok: false };

const parseLink = (text: string): Parsed<string> => {
  if (text.trim() === "") return { ok: true, value: null };
  const url = httpsUrl(text);
  return url ? { ok: true, value: url } : { ok: false };
};

/**
 * Um campo do resultado. O que está certo entra na gravação enquanto a pessoa digita; o que está errado fica no campo,
 * com o aviso ao sair dele, e não é gravado. Fora da digitação mostra o valor do cartão, já formatado.
 */
function ResultField<V>({
  id,
  label,
  value,
  format,
  parse,
  error,
  onValue,
  onRefused,
  onBlur,
  action,
  labelClassName,
  className,
  ...input
}: {
  id: string;
  label: string;
  value: V | null;
  format: (value: V) => string;
  parse: (text: string) => Parsed<V>;
  error: string;
  onValue: (value: V | null) => void;
  /** `before`: o valor do cartão quando a pessoa começou a mexer no campo. */
  onRefused: (before: V | null) => void;
  onBlur: () => void;
  /** Ao lado do campo; recebe o que está escrito nele. */
  action?: (text: string) => ReactNode;
  labelClassName?: string;
} & Omit<ComponentProps<typeof Input>, "value" | "onChange" | "onBlur">) {
  const [typing, setTyping] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const before = useRef(value);
  const text = typing ?? (value === null ? "" : format(value));
  const invalid = left && typing !== null && !parse(typing).ok;

  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id} className={labelClassName}>
        {label}
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          {...input}
          id={id}
          className={cn("h-9 max-md:h-11", className)}
          value={text}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : input["aria-describedby"]}
          onChange={(e) => {
            const next = e.target.value;
            if (typing === null) before.current = value;
            setTyping(next);
            const parsed = parse(next);
            if (parsed.ok) onValue(parsed.value);
            else onRefused(before.current);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            if (typing !== null && parse(typing).ok) {
              setTyping(null);
              setLeft(false);
            } else if (typing !== null) setLeft(true);
            onBlur();
          }}
        />
        {action?.(text)}
      </div>
      {invalid ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** "Resultado" do cartão publicado: o link do post e os números que a pessoa anota. Tudo opcional. */
export function CardResult({
  values,
  onChange,
  onDiscard,
  flush,
}: {
  values: Pick<CardFields, ResultKey>;
  onChange: <K extends ResultKey>(key: K, value: CardFields[K]) => void;
  /** O que está no campo não vale: o cartão volta a ter `before`, mesmo que um pedaço já tenha salvado. */
  onDiscard: <K extends ResultKey>(key: K, before: CardFields[K]) => void;
  flush: () => Promise<boolean>;
}) {
  const t = useTranslations("studio.result");
  const locale = useLocale();
  const router = useRouter();
  const number = new Intl.NumberFormat(locale);
  const hasNumber = RESULT_METRICS.some((key) => values[key] !== null);

  return (
    <section aria-labelledby="card-result-title" className="grid gap-3">
      <h3 id="card-result-title" className="text-[15px] font-semibold">
        {t("title")}
      </h3>
      <ResultField<string>
        id="card-result-url"
        label={t("link")}
        labelClassName="text-[13px]"
        type="url"
        inputMode="url"
        autoComplete="off"
        className="min-w-40 flex-1"
        value={values.result_url}
        format={(url) => url}
        parse={parseLink}
        error={t("badLink")}
        onValue={(v) => onChange("result_url", v)}
        onRefused={(before) => onDiscard("result_url", before)}
        onBlur={() => void flush()}
        action={(text) => {
          const url = httpsUrl(text);
          return url ? (
            <Button asChild variant="secondary" className="max-md:h-11">
              <a href={url} target="_blank" rel="noopener noreferrer">
                {t("open")}
                <span className="sr-only">{` (${t("newTab")})`}</span>
              </a>
            </Button>
          ) : null;
        }}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {RESULT_METRICS.map((key) => (
          <ResultField<number>
            key={key}
            id={`card-${key}`}
            label={t(LABELS[key])}
            labelClassName="text-[13px]"
            inputMode="numeric"
            autoComplete="off"
            className="w-full tabular-nums"
            placeholder={t("empty")}
            aria-describedby="card-result-help"
            value={values[key]}
            format={(n) => number.format(n)}
            parse={parseResultNumber}
            error={t("badNumber")}
            onValue={(v) => onChange(key, v)}
            onRefused={(before) => onDiscard(key, before)}
            onBlur={() => void flush()}
          />
        ))}
      </div>
      <p id="card-result-help" className="text-xs text-muted-foreground">
        {t("help")}
      </p>
      {hasNumber ? (
        <Button asChild variant="link" className="justify-self-start px-0 max-md:h-11">
          <Link
            href="/numbers"
            onClick={async (e) => {
              // Grava o que falta antes de trocar de tela; se não salvar, fica no cartão.
              e.preventDefault();
              if (await flush()) router.push("/numbers");
            }}
          >
            {t("compare")}
          </Link>
        </Button>
      ) : null}
    </section>
  );
}
