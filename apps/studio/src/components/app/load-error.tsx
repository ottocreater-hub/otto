"use client";

import { CloudOffIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Erro de carga das páginas do app (spec 03 §2.6). Não mostra o texto do erro. */
export function LoadError({
  kind,
  reset,
}: {
  kind: "projects" | "project" | "report";
  reset: () => void;
}) {
  const t = useTranslations("app.loadError");
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
      <Alert>
        <CloudOffIcon aria-hidden="true" />
        <AlertTitle>{t(`${kind}.title`)}</AlertTitle>
        <AlertDescription>
          <p>{t(`${kind}.description`)}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={reset}>
            {t("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    </main>
  );
}
