"use client";

import { ArrowRight, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { newProjectHref, normalizeAppUrl } from "@/lib/marketing/normalize-url";

/**
 * Campo de URL da landing (Check my app). Pronto, mas SEM USO enquanto o beta é fechado: o herói e o
 * CTA final mostram o WaitlistForm. Quando o beta abrir, troque um pelo outro em `hero.tsx` e
 * `final-cta.tsx`.
 */
export function HeroUrlForm() {
  const t = useTranslations("marketing.urlForm");
  const router = useRouter();
  const errorId = useId();
  const [error, setError] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get("url");
    const url = normalizeAppUrl(typeof raw === "string" ? raw : "");
    if (!url) {
      setError(true);
      return;
    }
    setError(false);
    router.push(newProjectHref(url));
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto max-w-[600px]">
      <InputGroup className="h-13 rounded-full bg-card pr-1.5 pl-2 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 sm:h-14">
        <InputGroupAddon>
          <Link2 aria-hidden="true" className="size-5 text-muted-foreground" />
        </InputGroupAddon>
        <InputGroupInput
          type="text"
          name="url"
          inputMode="url"
          autoComplete="url"
          placeholder="https://your-app.com"
          aria-label={t("ariaLabel")}
          aria-invalid={error || undefined}
          aria-describedby={error ? errorId : undefined}
          className="text-base"
        />
        <InputGroupAddon align="inline-end" className="max-sm:hidden">
          <Button type="submit" size="cta" className="h-11 shadow-glow">
            {t("button")}
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </Button>
        </InputGroupAddon>
      </InputGroup>
      <Button type="submit" size="cta" className="mt-3 w-full shadow-glow sm:hidden">
        {t("button")}
        <ArrowRight aria-hidden="true" data-icon="inline-end" />
      </Button>
      {error ? (
        <p id={errorId} role="alert" className="mt-3 text-sm text-destructive">
          {t("error")}
        </p>
      ) : null}
    </form>
  );
}
