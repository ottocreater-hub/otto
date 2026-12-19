"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useCardUrl } from "@/components/studio/card-url";

export function NewCardButton() {
  const t = useTranslations("app.header");
  const { open } = useCardUrl();
  return (
    <>
      <Button size="lg" className="hidden sm:inline-flex" onClick={() => open("new")}>
        <Plus aria-hidden="true" data-icon="inline-start" />
        {t("newProject")}
      </Button>
      <Button
        size="icon"
        className="sm:hidden"
        aria-label={t("newProject")}
        onClick={() => open("new")}
      >
        <Plus aria-hidden="true" />
      </Button>
    </>
  );
}
