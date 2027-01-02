"use client";

import { TEMPLATE_LIMITS } from "@otto/shared/creators";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { toast } from "sonner";
import { LayersIcon } from "@/components/icons";
import { ConfirmDialog } from "@/components/studio/series/confirm-dialog";
import { sameTemplate } from "@/components/studio/series/template-sheet";
import { useReadyTemplates, type TemplateDraft } from "@/components/studio/series/templates";
import { useTemplateList } from "@/components/studio/series/use-library";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cardTemplateSaver } from "@/lib/series/card-template-save";
import { ownTemplateRef } from "@/lib/series/model";
import { templatesTable } from "@/lib/series/store";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";

type Picked = TemplateDraft & { name: string };

const ITEM = "max-md:min-h-11";

/** Os modelos da pessoa e os prontos. Montado só com a lista aberta: cada abertura relê os dela. */
function TemplateOptions({ onPick }: { onPick: (picked: Picked) => void }) {
  const t = useTranslations("studio.templates");
  const own = useTemplateList();
  const ready = useReadyTemplates();

  const option = (key: string, name: string, draft: TemplateDraft) => (
    <DropdownMenuItem key={key} className={ITEM} onSelect={() => onPick({ ...draft, name })}>
      <span className="min-w-0 wrap-anywhere">{name}</span>
    </DropdownMenuItem>
  );

  return (
    <>
      {own.state === "error" ? (
        <DropdownMenuItem
          className={ITEM}
          onSelect={(event) => {
            event.preventDefault();
            own.retry();
          }}
        >
          {t("loadError")}
        </DropdownMenuItem>
      ) : own.rows.length > 0 ? (
        <>
          <DropdownMenuLabel>{t("mine")}</DropdownMenuLabel>
          {own.rows.map((row) =>
            option(row.id, row.name, {
              hook: row.hook,
              script: row.script,
              template_ref: ownTemplateRef(row.id),
            }),
          )}
          <DropdownMenuSeparator />
        </>
      ) : null}
      <DropdownMenuLabel>{t("readyTitle")}</DropdownMenuLabel>
      {ready.map((r) =>
        option(r.id, r.name, { hook: r.hook, script: r.script, template_ref: r.ref }),
      )}
    </>
  );
}

/**
 * "Usar um modelo", abaixo do roteiro vazio. Pergunta antes de trocar um gancho já escrito; modelo sem gancho
 * não troca nada, então não pergunta. Quem aplica é o editor: os três campos vão numa gravação só.
 */
export function UseTemplate({
  hasHook,
  onApply,
}: {
  hasHook: boolean;
  onApply: (draft: TemplateDraft) => void;
}) {
  const t = useTranslations("studio.templates");
  const trigger = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState<Picked | null>(null);
  const [open, setOpen] = useState(false);

  const apply = ({ hook, script, template_ref }: Picked) => onApply({ hook, script, template_ref });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2.5 justify-self-start text-muted-foreground max-md:h-11"
          >
            <LayersIcon aria-hidden="true" data-icon="inline-start" />
            {t("pick")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <TemplateOptions
            onPick={(picked) => {
              if (!hasHook || picked.hook.trim() === "") return apply(picked);
              setAsking(picked);
              setOpen(true);
            }}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("replaceTitle")}
        text={t("replaceText", { name: asking?.name ?? "" })}
        cancel={t("keep")}
        confirm={t("replace")}
        variant="default"
        onConfirm={() => asking && apply(asking)}
        onCloseFocus={() => trigger.current?.focus()}
      />
    </>
  );
}

/** "Salvar como modelo" no menu do cartão. Sem gancho e sem roteiro, desligado e com o porquê. */
export function SaveTemplateItem({
  card,
  onSelect,
}: {
  card: { hook: string; script: string };
  onSelect: () => void;
}) {
  const t = useTranslations("studio.templates");
  const empty = card.hook.trim() === "" && card.script.trim() === "";
  return (
    <DropdownMenuItem disabled={empty} onSelect={onSelect}>
      <LayersIcon aria-hidden="true" />
      <span className="min-w-0">
        {t("saveAs")}
        {empty ? <span className="block text-xs leading-4">{t("needText")}</span> : null}
      </span>
    </DropdownMenuItem>
  );
}

type CardText = { title: string; hook: string; script: string };

/** Fora do diálogo: o envio sem confirmação continua lembrado depois de ele (e o cartão) fechar. */
const saver = cardTemplateSaver(templatesTable, sameTemplate);

/** Pede só o nome, já com o título do cartão. */
export function SaveTemplateDialog({
  open,
  onOpenChange,
  card,
  returnTo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: CardText;
  /** Aberto por um menu, que já fechou: sem isto o foco do teclado se perde ao sair. */
  returnTo?: RefObject<HTMLElement | null>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-sm:p-4 motion-reduce:animate-none! *:min-w-0"
        onCloseAutoFocus={(e) => {
          if (!returnTo?.current) return;
          e.preventDefault();
          returnTo.current.focus();
        }}
      >
        {/* Desmonta ao fechar: cada abertura começa do cartão como ele está. */}
        <SaveTemplateForm card={card} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function SaveTemplateForm({ card, onClose }: { card: CardText; onClose: () => void }) {
  const t = useTranslations("studio.templates");
  const tc = useTranslations("studio.card");
  const ts = useTranslations("studio.series");
  const [name, setName] = useState(() => card.title.slice(0, TEMPLATE_LIMITS.name));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = useState(() => saver.form());
  /** O diálogo fechou: a resposta que ainda vier não fecha nem mexe no que estiver aberto. */
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const input = useRef<HTMLInputElement>(null);
  const noName = name.trim() === "";
  // Nome trocado, ou um envio que falhou: ainda não está salvo.
  useUnsavedWork({
    pending: () => name !== card.title.slice(0, TEMPLATE_LIMITS.name) || error !== null,
    text: () => (name.trim() ? `${t("name")}: ${name.trim()}` : ""),
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (noName) return input.current?.focus();
    setBusy(true);
    setError(null);
    const result = await form.send({ name: name.trim(), hook: card.hook, script: card.script });
    setBusy(false);
    if (result.ok) {
      toast(t("saved"));
      // com o diálogo fechado, só o aviso: não mexe no que estiver aberto
      if (gone.current) return;
      form.seen();
      onClose();
      return;
    }
    const why =
      result.reason === "limit"
        ? t("limit")
        : ts(result.reason === "failed" ? "error" : "unconfirmed");
    // sem a caixa, o motivo vai num aviso; sem confirmação, o envio fica guardado e salvar de novo não duplica
    if (gone.current) toast.error(ts("templateName", { name: name.trim() }), { description: why });
    else setError(why);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-1.5 pr-8">
        <DialogTitle>{t("saveAs")}</DialogTitle>
        <DialogDescription>{t("saveText")}</DialogDescription>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="save-template-name">{t("name")}</Label>
        <Input
          id="save-template-name"
          ref={input}
          autoFocus
          className="h-11"
          maxLength={TEMPLATE_LIMITS.name}
          value={name}
          aria-invalid={tried && noName}
          aria-describedby={tried && noName ? "save-template-error" : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {tried && noName ? (
          <p id="save-template-error" role="alert" className="text-xs text-destructive">
            {t("needName")}
          </p>
        ) : error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" className="max-md:h-11" onClick={onClose}>
          {tc("cancel")}
        </Button>
        <Button type="submit" className="max-md:h-11" disabled={busy}>
          {busy ? tc("saving") : t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
