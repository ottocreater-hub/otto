"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { ScopeList } from "@/components/project/scope-panel";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

/** Mobile: o escopo vem depois do formulário, recolhido. */
export function ScopeCollapsible() {
  const t = useTranslations("scope");
  return (
    <Collapsible className="rounded-xl border bg-muted/40 lg:hidden">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="group w-full justify-between">
          {t("collapsibleTitle")}
          <ChevronDown
            aria-hidden="true"
            className="transition-transform group-data-[state=open]:rotate-180"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="px-4 pb-4">
        <ScopeList />
      </CollapsibleContent>
    </Collapsible>
  );
}
