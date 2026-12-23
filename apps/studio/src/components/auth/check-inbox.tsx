import { MailDuotoneIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Sucesso de cadastro e de "esqueci a senha". Substitui cabeçalho e formulário. */
export function CheckInbox({
  children,
  onStartOver,
}: {
  children: ReactNode;
  onStartOver: () => void;
}) {
  const t = useTranslations("auth.checkInbox");
  return (
    <div role="status" className="flex flex-col">
      <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        <MailDuotoneIcon aria-hidden="true" className="size-6" />
      </div>
      <h1 className="mt-6 text-[32px] leading-[38px] font-semibold tracking-[-0.022em] text-balance">
        {t("title")}
      </h1>
      <p className="mt-2 text-[15px] text-muted-foreground">{children}</p>
      <Button asChild variant="outline" size="xl" className="mt-8 w-full">
        <Link prefetch={false} href="/login">
          {t("backToLogin")}
        </Link>
      </Button>
      <Button type="button" variant="link" className="mt-3 self-center" onClick={onStartOver}>
        {t("startOver")}
      </Button>
    </div>
  );
}

/** Tag `<mail>…</mail>` das frases de sucesso: o e-mail em destaque, sem estourar o layout. */
export function mailTag(chunks: ReactNode) {
  return <span className="font-medium break-all text-foreground">{chunks}</span>;
}
