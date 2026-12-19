"use client";

import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { looksLikeMarkdown, normalizeLinkUrl, scriptExtensions } from "@/lib/cards/script-markdown";
import { cn } from "@/lib/utils";

type BlockId = "h1" | "h2" | "h3" | "bullet" | "numbered" | "task" | "quote" | "divider";

const BLOCKS: readonly {
  id: BlockId;
  icon: LucideIcon;
  hint: string;
  run: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>;
}[] = [
  { id: "h1", icon: Heading1, hint: "#", run: (c) => c.setHeading({ level: 1 }) },
  { id: "h2", icon: Heading2, hint: "##", run: (c) => c.setHeading({ level: 2 }) },
  { id: "h3", icon: Heading3, hint: "###", run: (c) => c.setHeading({ level: 3 }) },
  { id: "bullet", icon: List, hint: "-", run: (c) => c.toggleBulletList() },
  { id: "numbered", icon: ListOrdered, hint: "1.", run: (c) => c.toggleOrderedList() },
  { id: "task", icon: ListChecks, hint: "[]", run: (c) => c.toggleTaskList() },
  { id: "quote", icon: Quote, hint: ">", run: (c) => c.setBlockquote() },
  { id: "divider", icon: Minus, hint: "---", run: (c) => c.setHorizontalRule() },
];

/** "/" digitado no começo de uma linha ou depois de um espaço, com o que veio depois dele. */
const SLASH = /(?:^|\s)\/([^\s/]*)$/;

type SlashState = { from: number; to: number; query: string; top: number; left: number };

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Editor do roteiro no estilo do Notion. Mostra o texto já formatado enquanto a pessoa digita
 * (atalhos de Markdown, menu "/", barrinha ao selecionar) e entrega o texto em Markdown.
 */
export function ScriptEditor({
  id,
  label,
  value,
  max,
  placeholder,
  page,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  /** Markdown guardado no campo `script`. */
  value: string;
  max: number;
  placeholder: string;
  page: boolean;
  onChange: (markdown: string) => void;
  onBlur: () => void;
}) {
  const t = useTranslations("studio.card.editor");
  const tc = useTranslations("studio.card");
  const wrapRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  /** Último Markdown que o editor e o campo combinaram; evita reescrever o editor com o que ele mesmo enviou. */
  const lastMarkdown = useRef(value);
  const onChangeRef = useRef(onChange);
  const onBlurRef = useRef(onBlur);
  const slashKeyRef = useRef<(e: globalThis.KeyboardEvent) => boolean>(() => false);
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [active, setActive] = useState(0);
  const [length, setLength] = useState(value.length);
  const [limitHit, setLimitHit] = useState(false);
  useEffect(() => {
    onChangeRef.current = onChange;
    onBlurRef.current = onBlur;
  }, [onChange, onBlur]);

  const syncSlash = useCallback((editor: Editor) => {
    const { selection } = editor.state;
    const { $from, empty } = selection;
    if (!empty || $from.parent.type.name !== "paragraph" || !wrapRef.current) {
      setSlash(null);
      return;
    }
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
    const match = SLASH.exec(before);
    if (!match) {
      setSlash(null);
      return;
    }
    const query = match[1] ?? "";
    const caret = editor.view.coordsAtPos($from.pos);
    const box = wrapRef.current.getBoundingClientRect();
    setSlash((prev) => {
      const next = {
        from: $from.pos - query.length - 1,
        to: $from.pos,
        query,
        top: caret.bottom - box.top + 4,
        left: Math.max(0, Math.min(caret.left - box.left, box.width - 240)),
      };
      return prev && prev.query === query && prev.from === next.from && prev.top === next.top
        ? prev
        : next;
    });
  }, []);

  const editor = useEditor(
    {
      extensions: scriptExtensions(placeholder, (text) =>
        t("taskItem", { text: text.trim() || t("taskEmpty") }),
      ),
      content: value,
      contentType: "markdown",
      immediatelyRender: false,
      editorProps: {
        attributes: {
          id,
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": label,
          class: "script-prose",
          spellcheck: "true",
        },
        handleKeyDown: (_view, event) => slashKeyRef.current(event),
        // Markdown colado (do Claude, de um .md): entra já formatado, não como texto cru.
        handlePaste: (_view, event) => {
          const data = event.clipboardData;
          const text = data?.getData("text/plain") ?? "";
          if (!editorRef.current || data?.getData("text/html") || !looksLikeMarkdown(text))
            return false;
          editorRef.current.commands.insertContent(text, { contentType: "markdown" });
          return true;
        },
      },
      onUpdate: ({ editor: ed }) => {
        const md = ed.getMarkdown();
        if (md.length > max) {
          // passou do limite: desfaz o que acabou de entrar
          setLimitHit(true);
          ed.commands.undo();
          return;
        }
        setLimitHit(false);
        lastMarkdown.current = md;
        setLength(md.length);
        onChangeRef.current(md);
        syncSlash(ed);
      },
      onSelectionUpdate: ({ editor: ed }) => syncSlash(ed),
      onBlur: () => {
        setSlash(null);
        onBlurRef.current();
      },
    },
    // se o idioma trocar, o editor nasce de novo com os textos novos (o conteúdo vem do campo)
    [placeholder],
  );

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Mudança vinda de fora (o Claude pelo conector, ou "Ver versão nova"): mostra o Markdown novo.
  useEffect(() => {
    if (!editor || value === lastMarkdown.current) return;
    lastMarkdown.current = value;
    editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
    setLength(value.length);
  }, [editor, value]);

  const items = slash
    ? BLOCKS.filter((b) => {
        const q = fold(slash.query);
        return q === "" || fold(t(b.id)).includes(q) || b.hint.startsWith(slash.query);
      })
    : [];
  const activeIndex = Math.min(active, Math.max(items.length - 1, 0));

  function choose(block: (typeof BLOCKS)[number]) {
    if (!editor || !slash) return;
    block.run(editor.chain().focus().deleteRange({ from: slash.from, to: slash.to })).run();
    setSlash(null);
  }

  useEffect(() => {
    slashKeyRef.current = (event) => {
      if (!slash) return false;
      if (items.length === 0) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((activeIndex + step + items.length) % items.length);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const block = items[activeIndex];
        if (block) choose(block);
        return true;
      }
      return false;
    };
  });

  // O painel lateral fecha com Esc; com o menu "/" aberto, o Esc só fecha o menu.
  useEscapeGuard(slash !== null, () => setSlash(null));

  const nearLimit = length >= max * 0.9;

  return (
    <div className="grid gap-1.5">
      <div
        ref={wrapRef}
        className={cn(
          "script-editor relative min-h-48 rounded-md border px-3 py-2 transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
          page ? "max-w-[68ch] border-transparent hover:border-input" : "border-input",
        )}
      >
        {editor ? (
          <>
            <EditorContent editor={editor} />
            <SelectionBar editor={editor} />
            {slash ? (
              <div
                role="listbox"
                aria-label={t("slashLabel")}
                style={{ top: slash.top, left: slash.left }}
                className="absolute z-20 max-h-64 w-60 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
                onMouseDown={(e) => e.preventDefault()}
              >
                {items.length === 0 ? (
                  <p className="px-2 py-1.5 text-sm text-muted-foreground">{t("noResults")}</p>
                ) : (
                  items.map((block, i) => (
                    <button
                      key={block.id}
                      type="button"
                      role="option"
                      aria-selected={i === activeIndex}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none",
                        i === activeIndex ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                      )}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(block)}
                    >
                      <block.icon aria-hidden="true" className="size-4 text-muted-foreground" />
                      <span className="flex-1">{t(block.id)}</span>
                      <kbd className="font-mono text-xs text-muted-foreground">{block.hint}</kbd>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
      {limitHit || nearLimit ? (
        <p
          role={limitHit ? "alert" : undefined}
          className={cn(
            "text-xs tabular-nums text-muted-foreground",
            limitHit && "font-medium text-destructive",
          )}
        >
          {limitHit ? `${t("limit")} ` : ""}
          {tc("counter", { count: length, max })}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Enquanto `active`, o Esc fecha só o que está aberto aqui dentro (menu, campo de link) e não chega ao painel
 * lateral, que também fecha com Esc. Escuta na fase de captura da janela para chegar antes dele.
 */
function useEscapeGuard(active: boolean, onEscape: () => void) {
  const handler = useRef(onEscape);
  useEffect(() => {
    handler.current = onEscape;
  }, [onEscape]);
  useEffect(() => {
    if (!active) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      handler.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active]);
}

/** Barrinha que aparece sobre o texto selecionado: negrito, itálico e link. */
function SelectionBar({ editor }: { editor: Editor }) {
  const t = useTranslations("studio.card.editor");
  const [linking, setLinking] = useState(false);
  const [url, setUrl] = useState("");
  const [invalid, setInvalid] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      bold: ed.isActive("bold"),
      italic: ed.isActive("italic"),
      link: ed.isActive("link"),
      href: (ed.getAttributes("link").href as string | undefined) ?? "",
    }),
  });

  function startLink() {
    setUrl(state.href);
    setInvalid(false);
    setLinking(true);
  }

  function applyLink() {
    const href = normalizeLinkUrl(url);
    if (!href) {
      setInvalid(true);
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinking(false);
  }

  function removeLink() {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinking(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      applyLink();
    }
  }

  useEscapeGuard(linking, () => {
    setLinking(false);
    editor.commands.focus();
  });

  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: ed, state: s, from, to }) =>
        ed.isEditable && !s.selection.empty && from !== to && !ed.isActive("codeBlock")
      }
      className="z-30 flex items-center gap-0.5 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
    >
      {linking ? (
        <div className="flex items-center gap-1">
          <Input
            autoFocus
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setInvalid(false);
            }}
            onKeyDown={onKeyDown}
            placeholder="example.test"
            aria-label={t("linkUrl")}
            aria-invalid={invalid}
            title={invalid ? t("linkInvalid") : undefined}
            className="h-8 w-52"
          />
          <Button type="button" size="sm" onClick={applyLink}>
            {t("linkApply")}
          </Button>
          {state.link ? (
            <Button type="button" size="sm" variant="ghost" onClick={removeLink}>
              {t("linkRemove")}
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <BarButton
            label={t("bold")}
            active={state.bold}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold aria-hidden="true" />
          </BarButton>
          <BarButton
            label={t("italic")}
            active={state.italic}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic aria-hidden="true" />
          </BarButton>
          <BarButton label={t("link")} active={state.link} onClick={startLink}>
            <Link2 aria-hidden="true" />
          </BarButton>
        </>
      )}
    </BubbleMenu>
  );
}

function BarButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(active && "bg-accent text-accent-foreground")}
      // não tira o foco (e a seleção) do texto
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
