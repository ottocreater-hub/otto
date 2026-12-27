"use client";

import { useLocale, useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { toast } from "sonner";
import { DinoMascot } from "@/components/brand/dino-mascot";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  DividerIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RetryIcon,
} from "@/components/icons";
import { useCards } from "@/components/studio/cards-provider";
import { RecorderScript } from "@/components/studio/recorder/recorder-script";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { parseScript } from "@/lib/cards/script-markdown";
import {
  advance,
  buildPrompter,
  DEFAULT_SIZE,
  FONT_SIZES,
  formatClock,
  LINE_HEIGHT,
  PREFS_KEY,
  readPrefs,
  screenKind,
  scriptSource,
  secondsLeft,
  SPEED_MAX,
  SPEED_MIN,
  stepSize,
  stepSpeed,
  writePrefs,
  type Prefs,
  type ScreenKind,
} from "@/lib/cards/teleprompter";
import { cn } from "@/lib/utils";

/** O que foi lido do cartão na hora de abrir. Não muda enquanto o modo está aberto. */
export type Take = { cardId: string; title: string; hook: string; script: string };

type Phase = "paused" | "countdown" | "playing" | "end";

/** Quanto tempo o painel fica à mostra depois de mexer o mouse com o texto rolando. */
const PEEK_MS = 2500;
/** Onde fica a linha de leitura, em % da altura da tela. */
const MARKER: Record<ScreenKind, number> = { tall: 34, short: 36, wide: 34 };
const RECORDABLE = ["idea", "script", "recording"];

function subscribeResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

function useScreenKind(): ScreenKind {
  return useSyncExternalStore<ScreenKind>(
    subscribeResize,
    () => screenKind(window.innerWidth, window.innerHeight),
    () => "tall",
  );
}

function storedPrefs(): Prefs {
  try {
    return readPrefs(window.localStorage.getItem(PREFS_KEY));
  } catch {
    return readPrefs(null);
  }
}

function IconButton({
  label,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={label}
      title={label}
      className={cn("size-11 shrink-0 rounded-[12px] p-0", className)}
      {...props}
    />
  );
}

/** "− 1,0× +" ou "A 32 A". */
function Stepper({
  label,
  value,
  less,
  more,
  className,
}: {
  label: string;
  value: string;
  less: React.ComponentProps<typeof IconButton>;
  more: React.ComponentProps<typeof IconButton>;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex h-11 items-center justify-between rounded-[12px] bg-secondary",
        className,
      )}
    >
      <IconButton {...less} />
      <span className="min-w-10 text-center text-sm font-medium tabular-nums">{value}</span>
      <IconButton {...more} />
    </div>
  );
}

/**
 * Modo gravação: o roteiro em tela cheia, sempre escuro, rolando no ritmo da fala. Não grava nada.
 * A posição é contada em pixels de texto já passados pela linha de leitura (é o próprio `scrollTop`).
 */
export function Recorder({
  take,
  onClose,
  onWrite,
  onCloseFocus,
}: {
  take: Take;
  onClose: () => void;
  /** Sem roteiro: fechar e pôr o cursor nele. */
  onWrite: () => void;
  onCloseFocus: (event: Event) => void;
}) {
  const t = useTranslations("studio.recorder");
  const tCard = useTranslations("studio.card");
  const tToday = useTranslations("studio.today");
  const locale = useLocale();
  const { cards, update } = useCards();

  const { blocks, words } = useMemo(
    () => buildPrompter(take.hook, parseScript(scriptSource(take.script))),
    [take],
  );
  const empty = blocks.length === 0;
  const hookOnly = take.script.trim() === "" && take.hook.trim() !== "";

  const screen = useScreenKind();
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const screenOn = useWakeLock();

  const [prefs, setPrefs] = useState(storedPrefs);
  const size = prefs.size ?? DEFAULT_SIZE[screen];
  const [phase, setPhase] = useState<Phase>("paused");
  const [count, setCount] = useState(3);
  const [peek, setPeek] = useState(false);
  const [left, setLeft] = useState(() => secondsLeft(0, 1, words, prefs.speed));
  const [marking, setMarking] = useState<"idle" | "saving" | "failed">("idle");

  // O menos movimento pode ser ligado no meio da leitura.
  if (reduced && (phase === "playing" || phase === "countdown")) setPhase("paused");

  const scroller = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement | null>(null);
  // O diálogo só monta o conteúdo depois do primeiro desenho: os efeitos precisam saber quando.
  const [textNode, setTextNode] = useState<HTMLDivElement | null>(null);
  const setText = useCallback((node: HTMLDivElement | null) => {
    text.current = node;
    setTextNode(node);
  }, []);
  const playButton = useRef<HTMLButtonElement>(null);
  const bars = useRef<(HTMLElement | null)[]>([]);
  const position = useRef(0);
  const playing = useRef(false);
  const textHeight = useRef(0);
  /** Bloco na linha de leitura e quanto dele já passou: sobrevive à troca de letra e ao giro. */
  const anchor = useRef({ index: 0, ratio: 0 });
  const peekTimer = useRef<number | null>(null);

  /** Leva a posição para a barra de progresso, o tempo que falta e a âncora. */
  const paint = useCallback(() => {
    const node = text.current;
    if (!node) return;
    const height = node.offsetHeight;
    const at = position.current;
    const done = height > 0 ? Math.min(1, at / height) : 0;
    for (const bar of bars.current) if (bar) bar.style.transform = `scaleX(${done})`;
    setLeft(secondsLeft(at, height, words, prefs.speed));
    // Se o texto acabou de mudar de tamanho, a âncora antiga é a que vale.
    if (height !== textHeight.current) return;
    const children = node.children as HTMLCollectionOf<HTMLElement>;
    let low = 0;
    let high = children.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (children[middle]!.offsetTop <= at) low = middle;
      else high = middle - 1;
    }
    const block = children[low];
    if (block)
      anchor.current = {
        index: low,
        ratio: (at - block.offsetTop) / Math.max(1, block.offsetHeight),
      };
  }, [words, prefs.speed]);

  const moveTo = useCallback(
    (to: number) => {
      const height = text.current?.offsetHeight ?? 0;
      position.current = Math.min(height, Math.max(0, to));
      if (scroller.current) scroller.current.scrollTop = position.current;
      paint();
    },
    [paint],
  );

  // Letra nova, aparelho girado ou fonte que acabou de carregar: volta para o mesmo trecho.
  useLayoutEffect(() => {
    if (!textNode) return;
    const node = textNode;
    const observer = new ResizeObserver(() => {
      const height = node.offsetHeight;
      if (height !== textHeight.current) {
        textHeight.current = height;
        const block = node.children[anchor.current.index] as HTMLElement | undefined;
        if (block) moveTo(block.offsetTop + anchor.current.ratio * block.offsetHeight);
      }
      paint();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [textNode, moveTo, paint]);

  const pause = useCallback(() => {
    playing.current = false;
    setPeek(false);
    setPhase((p) => (p === "end" ? p : "paused"));
  }, []);

  // Aba escondida pausa.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") pause();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [pause]);

  useEffect(() => {
    if (phase !== "countdown") return;
    const id = window.setTimeout(
      () => (count > 1 ? setCount(count - 1) : setPhase("playing")),
      1000,
    );
    return () => window.clearTimeout(id);
  }, [phase, count]);

  // A rolagem, um quadro por vez.
  useEffect(() => {
    if (phase !== "playing") return;
    playing.current = true;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      const distance = text.current?.offsetHeight ?? 0;
      if (!playing.current || !scroller.current || distance === 0) return;
      if (last !== null) {
        position.current = advance(position.current, now - last, {
          distance,
          words,
          speed: prefs.speed,
        });
        scroller.current.scrollTop = position.current;
        paint();
      }
      last = now;
      if (position.current >= distance) {
        playing.current = false;
        setPhase("end");
      } else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [phase, words, prefs.speed, paint]);

  useEffect(
    () => () => {
      if (peekTimer.current !== null) window.clearTimeout(peekTimer.current);
    },
    [],
  );

  const focusText = () => scroller.current?.focus({ preventScroll: true });

  function save(next: Prefs) {
    setPrefs(next);
    try {
      window.localStorage.setItem(PREFS_KEY, writePrefs(next));
    } catch {
      /* sem armazenamento: vale só agora */
    }
  }
  const changeSpeed = (direction: 1 | -1) =>
    save({ ...prefs, speed: stepSpeed(prefs.speed, direction) });
  const changeSize = (direction: 1 | -1) => save({ ...prefs, size: stepSize(size, direction) });

  const lines = (count: number) => count * size * LINE_HEIGHT;

  /** Menos movimento: três linhas por vez, sem animação. */
  function forward() {
    const height = text.current?.offsetHeight ?? 0;
    if (position.current >= height - 1) setPhase("end");
    else moveTo(position.current + lines(3));
  }

  function restart() {
    pause();
    setPhase("paused");
    moveTo(0);
  }

  function toggle() {
    if (reduced) return forward();
    if (words === 0) return;
    if (phase === "playing" || phase === "countdown") return pause();
    if (position.current >= (text.current?.offsetHeight ?? 0) - 1) moveTo(0);
    focusText();
    // Conta 3, 2, 1 só quando começa do começo.
    if (position.current < 1) {
      setCount(3);
      setPhase("countdown");
    } else setPhase("playing");
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // As teclas daqui não chegam ao painel do cartão nem à busca.
    event.stopPropagation();
    if (event.metaKey || event.ctrlKey || event.altKey || phase === "end" || empty) return;
    const onButton = (event.target as HTMLElement).closest("button") !== null;
    const actions: Record<string, () => void> = {
      // Com o foco num botão, o Espaço aciona o botão (o navegador faz sozinho).
      " ": toggle,
      ArrowLeft: () => changeSpeed(-1),
      ArrowRight: () => changeSpeed(1),
      ArrowUp: () => moveTo(position.current - lines(1)),
      ArrowDown: () => moveTo(position.current + lines(1)),
      Home: restart,
      r: restart,
      R: restart,
      "+": () => changeSize(1),
      "=": () => changeSize(1),
      "-": () => changeSize(-1),
      _: () => changeSize(-1),
    };
    const action = actions[event.key];
    if (!action || (event.key === " " && onButton)) return;
    event.preventDefault();
    if (event.key === " " && event.repeat) return;
    action();
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType !== "mouse" || phase !== "playing") return;
    setPeek(true);
    if (peekTimer.current !== null) window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => setPeek(false), PEEK_MS);
  }

  // Só anda para a frente: em Edição ou Publicado não há o que marcar.
  const status = cards.find((c) => c.id === take.cardId)?.status;
  const canMark = marking === "saving" || (status !== undefined && RECORDABLE.includes(status));

  async function markRecorded() {
    if (!status) return;
    const before = status;
    setMarking("saving");
    const ok = await update(take.cardId, { status: "editing" });
    if (!ok) {
      setMarking("failed");
      return;
    }
    onClose();
    toast(tToday("markedRecorded", { title: take.title }), {
      action: {
        label: tToday("undo"),
        onClick: () => {
          void update(take.cardId, { status: before }).then((undone) => {
            if (!undone) toast.error(tToday("markError"));
          });
        },
      },
    });
  }

  const rolling = phase === "playing" || phase === "countdown";
  const chrome = !rolling || (peek && phase === "playing");
  const reading = !empty && phase !== "end";

  const speedText = `${new Intl.NumberFormat(locale, { minimumFractionDigits: 1 }).format(prefs.speed)}×`;
  const restartButton = (
    <IconButton label={t("restart")} onClick={restart}>
      <RetryIcon aria-hidden="true" className="size-5" />
    </IconButton>
  );
  const speedControl = (
    <Stepper
      label={t("speed")}
      value={speedText}
      less={{
        label: t("slower"),
        disabled: prefs.speed <= SPEED_MIN,
        onClick: () => changeSpeed(-1),
        children: <DividerIcon aria-hidden="true" />,
      }}
      more={{
        label: t("faster"),
        disabled: prefs.speed >= SPEED_MAX,
        onClick: () => changeSpeed(1),
        children: <PlusIcon aria-hidden="true" />,
      }}
    />
  );
  const sizeControl = (className?: string) => (
    <Stepper
      className={className}
      label={t("size")}
      value={String(size)}
      less={{
        label: t("smaller"),
        disabled: size <= FONT_SIZES[0],
        onClick: () => changeSize(-1),
        children: (
          <span aria-hidden="true" className="text-[13px] font-semibold">
            {"A"}
          </span>
        ),
      }}
      more={{
        label: t("bigger"),
        disabled: size >= FONT_SIZES.at(-1)!,
        onClick: () => changeSize(1),
        children: (
          <span aria-hidden="true" className="text-xl font-semibold">
            {"A"}
          </span>
        ),
      }}
    />
  );
  const playControl = (
    <Button
      ref={playButton}
      type="button"
      aria-label={t(rolling ? "pause" : "play")}
      title={t(rolling ? "pause" : "play")}
      disabled={words === 0}
      onClick={toggle}
      className={cn(
        "shrink-0 rounded-full p-0",
        screen === "short" ? "size-12" : "size-16 max-sm:size-16",
      )}
    >
      {rolling ? (
        <PauseIcon aria-hidden="true" className="size-6" />
      ) : (
        <PlayIcon aria-hidden="true" className="size-6" />
      )}
    </Button>
  );
  const jumpControls = (
    <>
      <Button
        type="button"
        variant="secondary"
        aria-label={t("up")}
        title={t("up")}
        onClick={() => moveTo(position.current - lines(3))}
        className="h-14 w-16 shrink-0 rounded-[14px] p-0 max-sm:h-14"
      >
        <ChevronUpIcon aria-hidden="true" className="size-6" />
      </Button>
      <Button
        ref={playButton}
        type="button"
        aria-label={t("down")}
        title={t("down")}
        onClick={forward}
        className="h-14 w-30 shrink-0 rounded-[14px] p-0 max-sm:h-14"
      >
        <ChevronDownIcon aria-hidden="true" className="size-6" />
      </Button>
    </>
  );
  const time =
    words > 0 ? (
      <span className="min-w-10 text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">
        {screen === "wide" ? t("left", { time: formatClock(left) }) : formatClock(left)}
      </span>
    ) : null;
  const notes = [
    reduced ? t("reduced") : null,
    hookOnly ? t("hookOnly") : null,
    screenOn ? null : t("wakeLock"),
  ].filter((note) => note !== null);
  const bar = (index: number) => (
    <div
      ref={(node) => {
        bars.current[index] = node;
      }}
      className="h-full origin-left scale-x-0 bg-primary"
    />
  );
  const fade =
    "transition-[opacity,translate,visibility] duration-[180ms] ease-[var(--ease-dino)] motion-reduce:transition-none";

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // O cartaz do lembrete espera enquanto isto existir.
          data-recorder=""
          onKeyDown={onKeyDown}
          onPointerMove={onPointerMove}
          // Depois de um clique de mouse, o foco volta ao texto e o Espaço continua tocando e pausando.
          onClick={(e) => {
            if (e.detail > 0 && (e.target as HTMLElement).closest("button")) focusText();
          }}
          onOpenAutoFocus={(e) => {
            if (empty) return;
            e.preventDefault();
            if (playButton.current && !playButton.current.disabled) playButton.current.focus();
            else focusText();
          }}
          onCloseAutoFocus={onCloseFocus}
          // Cobre a tela toda: "fora" só pode ser um aviso, e tocar nele não fecha o modo.
          onInteractOutside={(e) => e.preventDefault()}
          className="dark fixed inset-0 z-50 h-dvh overflow-hidden bg-background text-foreground outline-none"
        >
          {reading ? (
            <>
              <div
                ref={scroller}
                tabIndex={0}
                role="region"
                aria-label={take.title}
                onScroll={(e) => {
                  // Só o que a pessoa rolou: as nossas próprias mudanças já estão na posição.
                  if (text.current?.offsetHeight !== textHeight.current) return;
                  const at = e.currentTarget.scrollTop;
                  if (Math.abs(at - position.current) <= 1.5) return;
                  position.current = at;
                  paint();
                }}
                onWheel={() => {
                  if (rolling) pause();
                }}
                onPointerDown={() => {
                  if (rolling) pause();
                }}
                onClick={() => {
                  if (reduced) forward();
                }}
                className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain outline-none [scrollbar-width:none]"
              >
                <div
                  style={{
                    paddingTop: `${MARKER[screen]}dvh`,
                    paddingBottom: `${100 - MARKER[screen]}dvh`,
                  }}
                  className={cn(
                    "mx-auto box-content max-w-[900px]",
                    screen === "tall"
                      ? "px-6"
                      : "pr-[max(3rem,env(safe-area-inset-right))] pl-[max(3rem,env(safe-area-inset-left))]",
                  )}
                >
                  <RecorderScript
                    ref={setText}
                    blocks={blocks}
                    size={size}
                    hookLabel={tCard("hook")}
                  />
                </div>
              </div>
              <span
                aria-hidden="true"
                style={{ top: `${MARKER[screen]}dvh`, height: size * LINE_HEIGHT }}
                className={cn(
                  "pointer-events-none absolute w-1.5 bg-primary",
                  screen === "tall"
                    ? "left-0 rounded-r-full"
                    : "left-[max(calc(env(safe-area-inset-left)+1rem),calc((100%-900px)/2-3rem))] rounded-full",
                )}
              />
            </>
          ) : null}

          {phase === "countdown" ? (
            <p
              aria-live="assertive"
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-[96px] font-semibold tabular-nums [text-shadow:0_0_24px_var(--background),0_0_8px_var(--background)]"
            >
              {count}
            </p>
          ) : null}

          <header
            className={cn(
              "absolute inset-x-0 top-0 z-10 flex min-h-14 items-center gap-4 bg-background pt-[env(safe-area-inset-top)] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(1.25rem,env(safe-area-inset-left))] desktop:pr-[max(12px,var(--win-right))] desktop:pl-[max(20px,var(--win-left))] desktop:[-webkit-app-region:drag]",
              fade,
              !chrome && "invisible -translate-y-2 opacity-0",
            )}
          >
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate text-sm font-normal text-muted-foreground">
              {take.title}
            </DialogPrimitive.Title>
            {screen === "wide" && reading && !reduced ? (
              <p className="shrink-0 text-[13px] text-muted-foreground max-lg:hidden">
                {t("keys")}
              </p>
            ) : null}
            <DialogPrimitive.Close asChild>
              <IconButton label={t("close")}>
                <CloseIcon aria-hidden="true" className="size-5" />
              </IconButton>
            </DialogPrimitive.Close>
          </header>

          {reading ? (
            <>
              <div
                className={cn(
                  "absolute inset-x-0 bottom-0 z-10 bg-popover text-popover-foreground",
                  fade,
                  !chrome && "invisible translate-y-4 opacity-0",
                )}
              >
                <div className="h-[3px] bg-border">{bar(0)}</div>
                <div className="space-y-3 px-3 pt-3 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]">
                  {screen === "tall" && !reduced ? (
                    <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <p aria-hidden="true" className="text-[13px] text-muted-foreground">
                          {t("speed")}
                        </p>
                        {speedControl}
                      </div>
                      <div className="space-y-1">
                        <p aria-hidden="true" className="text-[13px] text-muted-foreground">
                          {t("size")}
                        </p>
                        {sizeControl()}
                      </div>
                    </div>
                  ) : null}
                  {screen === "tall" && reduced ? (
                    <div className="mx-auto max-w-md space-y-1">
                      <p aria-hidden="true" className="text-[13px] text-muted-foreground">
                        {t("size")}
                      </p>
                      {sizeControl()}
                    </div>
                  ) : null}
                  {notes.length > 0 ? (
                    <div className="mx-auto max-w-md text-[13px] leading-[18px] text-muted-foreground">
                      {notes.map((note) => (
                        <p key={note}>{note}</p>
                      ))}
                    </div>
                  ) : null}
                  {screen === "tall" ? (
                    <div
                      className={cn(
                        "mx-auto max-w-md items-center",
                        reduced ? "flex justify-center gap-3" : "grid grid-cols-[1fr_auto_1fr]",
                      )}
                    >
                      <div className={cn(reduced && "mr-auto")}>{restartButton}</div>
                      {reduced ? jumpControls : playControl}
                      <div className={cn("justify-self-end", reduced && "mr-auto w-0")}>
                        {reduced ? null : time}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-4">
                      {restartButton}
                      {reduced ? null : (
                        <div className="flex items-center gap-3">
                          {screen === "wide" ? (
                            <span aria-hidden="true" className="text-[13px] text-muted-foreground">
                              {t("speed")}
                            </span>
                          ) : null}
                          {speedControl}
                        </div>
                      )}
                      {reduced ? null : playControl}
                      <div className="flex items-center gap-3">
                        {sizeControl()}
                        {screen === "wide" ? (
                          <span aria-hidden="true" className="text-[13px] text-muted-foreground">
                            {t("size")}
                          </span>
                        ) : null}
                      </div>
                      {reduced ? jumpControls : time}
                    </div>
                  )}
                </div>
              </div>
              <div
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-0 bottom-0 h-[3px] bg-border",
                  chrome && "invisible",
                )}
              >
                {bar(1)}
              </div>
            </>
          ) : null}

          {empty || phase === "end" ? (
            <div className="absolute inset-0 flex flex-col overflow-y-auto px-6 pt-16 pb-6">
              <div className="m-auto flex max-w-sm flex-col items-center gap-3 text-center">
                <DinoMascot
                  pose={empty ? "couldnt-test" : "no-issues"}
                  className="size-30"
                  sizes="120px"
                />
                <h2 className="text-2xl font-semibold tracking-[-0.014em]">
                  {t(empty ? "emptyTitle" : "endTitle")}
                </h2>
                <p className="text-base text-muted-foreground">
                  {t(empty ? "emptyText" : canMark ? "endText" : "endTextLate")}
                </p>
                <div className="mt-2 flex w-full max-w-[280px] flex-col gap-3">
                  {empty ? (
                    <Button autoFocus className="h-11 rounded-[12px]" onClick={onWrite}>
                      {t("emptyCta")}
                    </Button>
                  ) : (
                    <>
                      {canMark ? (
                        <Button
                          autoFocus
                          className="h-11 rounded-[12px]"
                          disabled={marking === "saving"}
                          onClick={() => void markRecorded()}
                        >
                          {t("done")}
                        </Button>
                      ) : null}
                      <Button
                        autoFocus={!canMark}
                        variant={canMark ? "secondary" : "default"}
                        className="h-11 rounded-[12px]"
                        onClick={() => {
                          position.current = 0;
                          anchor.current = { index: 0, ratio: 0 };
                          setMarking("idle");
                          setPhase("paused");
                        }}
                      >
                        <RetryIcon aria-hidden="true" data-icon="inline-start" />
                        {t("again")}
                      </Button>
                    </>
                  )}
                </div>
                {marking === "failed" ? (
                  <p role="alert" className="text-sm text-destructive">
                    {tToday("markError")}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <p role="status" className="sr-only">
            {phase === "end" ? t("endTitle") : reading ? t(rolling ? "rolling" : "paused") : null}
          </p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
