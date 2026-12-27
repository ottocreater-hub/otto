"use client";

import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  BoldIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  LinkIcon,
  UnlinkIcon,
  BulletListIcon,
  ChecklistIcon,
  NumberedListIcon,
  DividerIcon,
  QuoteIcon,
  type Icon,
} from "@/components/icons";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { placeSlashMenu, SLASH_GAP } from "@/lib/cards/slash-menu";
import {
  changedByPerson,
  compactLinks,
  looksLikeMarkdown,
  normalizeLinkUrl,
  scriptExtensions,
} from "@/lib/cards/script-markdown";
import { cn } from "@/lib/utils";

type BlockId = "h1" | "h2" | "h3" | "bullet" | "numbered" | "task" | "quote" | "divider";

const BLOCKS: readonly {
  id: BlockId;
  icon: Icon;
  hint: string;
  run: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>;
}[] = [
  { id: "h1", icon: Heading1Icon, hint: "#", run: (c) => c.setHeading({ level: 1 }) },
  { id: "h2", icon: Heading2Icon, hint: "##", run: (c) => c.setHeading({ level: 2 }) },
  { id: "h3", icon: Heading3Icon, hint: "###", run: (c) => c.setHeading({ level: 3 }) },
  { id: "bullet", icon: BulletListIcon, hint: "-", run: (c) => c.toggleBulletList() },
  { id: "numbered", icon: NumberedListIcon, hint: "1.", run: (c) => c.toggleOrderedList() },
  { id: "task", icon: ChecklistIcon, hint: "[]", run: (c) => c.toggleTaskList() },
  { id: "quote", icon: QuoteIcon, hint: ">", run: (c) => c.setBlockquote() },
  { id: "divider", icon: DividerIcon, hint: "---", run: (c) => c.setHorizontalRule() },
];

/** "/" digitado no começo de uma linha ou depois de um espaço, com o que veio depois dele. */
const SLASH = /(?:^|\s)\/([^\s/]*)$/;

type SlashState = {
  from: number;
  to: number;
  query: string;
  left: number;
  maxHeight: number;
} & ({ top: number; bottom?: never } | { bottom: number; top?: never });

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** O pedaço da janela em que o menu aparece inteiro: o cartão lateral rola por dentro e corta o resto. */
function visibleArea(element: HTMLElement): { areaTop: number; areaBottom: number } {
  const viewport = window.visualViewport;
  let areaTop = 0;
  // No celular o teclado aberto encolhe a área visível.
  let areaBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = window.getComputedStyle(node);
    if (overflowY !== "auto" && overflowY !== "scroll") continue;
    const box = node.getBoundingClientRect();
    areaTop = Math.max(areaTop, box.top);
    areaBottom = Math.min(areaBottom, box.bottom);
  }
  return { areaTop, areaBottom };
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
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  /** Markdown guardado no campo `script`. */
  value: string;
  max: number;
  placeholder: string;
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
    const { above, maxHeight } = placeSlashMenu({
      caretTop: caret.top,
      caretBottom: caret.bottom,
      ...visibleArea(wrapRef.current),
    });
    const next: SlashState = {
      from: $from.pos - query.length - 1,
      to: $from.pos,
      query,
      left: Math.max(0, Math.min(caret.left - box.left, box.width - 240)),
      maxHeight,
      ...(above
        ? { bottom: box.bottom - caret.top + SLASH_GAP }
        : { top: caret.bottom - box.top + SLASH_GAP }),
    };
    setSlash((prev) =>
      prev &&
      prev.query === query &&
      prev.from === next.from &&
      prev.top === next.top &&
      prev.bottom === next.bottom
        ? prev
        : next,
    );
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
      onUpdate: ({ editor: ed, transaction }) => {
        if (!changedByPerson(transaction)) return;
        const md = compactLinks(ed.getMarkdown());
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

  // Com o menu encolhido, a opção marcada pelas setas continua à vista.
  useEffect(() => {
    wrapRef.current
      ?.querySelector('[role="option"][aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, slash]);

  // O painel lateral fecha com Esc; com o menu "/" aberto, o Esc só fecha o menu.
  useEscapeGuard(slash !== null, () => setSlash(null));

  const nearLimit = length >= max * 0.9;

  return (
    <div className="grid gap-1.5">
      <div
        ref={wrapRef}
        className="script-editor relative -mx-2 rounded-md px-2 py-1 transition-colors focus-within:bg-secondary/60 hover:bg-secondary/60"
      >
        {editor ? (
          <>
            <EditorContent editor={editor} />
            <SelectionBar editor={editor} />
            {slash ? (
              <div
                role="listbox"
                aria-label={t("slashLabel")}
                style={{
                  top: slash.top,
                  bottom: slash.bottom,
                  left: slash.left,
                  maxHeight: slash.maxHeight,
                }}
                className="absolute z-50 w-60 overflow-y-auto rounded-xl bg-popover p-1 text-popover-foreground shadow-float"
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
                        i === activeIndex
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-secondary",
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

/** Nome do menu de seleção, para pedir que ele se reposicione. */
const SELECTION_BAR = "selectionBar";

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

  // A barra muda de largura ao virar a barra do link: reposicionar, para não passar da tela.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      editor.view.dispatch(editor.state.tr.setMeta(SELECTION_BAR, "updatePosition"));
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, linking]);

  useEscapeGuard(linking, () => {
    setLinking(false);
    editor.commands.focus();
  });

  return (
    <BubbleMenu
      editor={editor}
      pluginKey={SELECTION_BAR}
      options={{ placement: "top", offset: 8, shift: { padding: 16 } }}
      shouldShow={({ editor: ed, state: s, from, to }) =>
        ed.isEditable && !s.selection.empty && from !== to && !ed.isActive("codeBlock")
      }
      // No celular a barra do link ocupa a largura da tela, para "Aplicar" caber inteiro. O "!" vence a largura
      // que o menu põe no próprio elemento.
      className={cn(
        "z-30 flex items-center gap-0.5 rounded-xl bg-popover p-1 text-popover-foreground shadow-float",
        linking && "max-md:!w-[calc(100vw-2rem)]",
      )}
    >
      {linking ? (
        <div className="flex items-center gap-1 max-md:w-full">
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
            className="h-8 w-52 max-md:h-11 max-md:min-w-0 max-md:flex-1"
          />
          <Button type="button" size="sm" onClick={applyLink}>
            {t("linkApply")}
          </Button>
          {state.link ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              title={t("linkRemove")}
              className="max-md:size-11 max-md:px-0"
              onClick={removeLink}
            >
              <UnlinkIcon aria-hidden="true" className="md:hidden" />
              <span className="max-md:sr-only">{t("linkRemove")}</span>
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
            <BoldIcon aria-hidden="true" />
          </BarButton>
          <BarButton
            label={t("italic")}
            active={state.italic}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <ItalicIcon aria-hidden="true" />
          </BarButton>
          <BarButton label={t("link")} active={state.link} onClick={startLink}>
            <LinkIcon aria-hidden="true" />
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
