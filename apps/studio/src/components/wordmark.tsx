import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { DinoMark } from "@/components/brand/dino-mark";
import { landingHref } from "@/i18n/links";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { mark: "size-6", text: "text-[18px]" },
  md: { mark: "size-7", text: "text-[22px]" },
  lg: { mark: "size-10", text: "text-[32px]" },
} as const;

/** Ícone do Otto + "dino" em Fredoka. Decorativo no ícone; o link tem nome acessível próprio. */
export function Wordmark({
  className,
  href,
  size = "md",
  linked = true,
}: {
  className?: string;
  href?: string;
  size?: keyof typeof SIZES;
  /** Falso só mostra a marca (no aplicativo não há caminho para a página de divulgação). */
  linked?: boolean;
}) {
  const t = useTranslations("common.wordmark");
  const locale = useLocale();
  const target = href ?? landingHref(locale);
  const s = SIZES[size];
  // Para a landing é `<a>` comum, de propósito: navegação de verdade passa pelo proxy, que assim percebe quem
  // saiu do login (e esquece o pedido pendente do aplicativo).
  const Anchor = href ? Link : "a";
  const brand = (
    <>
      <DinoMark className={s.mark} />
      <span
        className={cn(
          "font-logo leading-none font-semibold tracking-[-0.01em] text-foreground",
          s.text,
        )}
      >
        otto
      </span>
    </>
  );
  if (!linked)
    return <span className={cn("inline-flex items-center gap-2", className)}>{brand}</span>;
  return (
    <Anchor
      href={target}
      aria-label={target === "/board" || target === "/today" ? t("dashboard") : t("home")}
      className={cn(
        "inline-flex items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      {brand}
    </Anchor>
  );
}
