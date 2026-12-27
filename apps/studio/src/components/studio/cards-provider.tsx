"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { cardSaves } from "@/lib/cards/card-saves";
import { addDeleted, dropDeleted, type DeletedHere } from "@/lib/cards/deletions";
import { getCardsClient } from "@/lib/cards/client";
import {
  CARD_COLUMNS,
  type CardFields,
  type CardStatus,
  type ContentCard,
} from "@/lib/cards/model";
import type { CardSave } from "@/lib/cards/save-queue";

/** Intervalo da checagem de mudanças (aba visível). Realtime está desligado no stack local. */
const POLL_MS = 4000;
const FRESH_MS = 3000;

type LoadState = "loading" | "ready" | "error";

type CardsContextValue = {
  cards: ContentCard[];
  state: LoadState;
  /** `false` quando a última checagem falhou: a tela mostra "Atualize para ver mudanças". */
  live: boolean;
  /** Cartões que acabaram de chegar (animação de entrada). */
  freshIds: ReadonlySet<string>;
  refresh: () => Promise<void>;
  create: (
    fields: Partial<CardFields> & Pick<CardFields, "title" | "platform">,
  ) => Promise<ContentCard | null>;
  /** Ação pontual: `false` se não gravou (o valor volta ao que era). */
  update: (id: string, patch: Partial<CardFields>) => Promise<boolean>;
  /** Texto da ficha: se não gravar, fica na fila e é tentado de novo. `onSaved` chega quando salvar. */
  save: (
    id: string,
    patch: Partial<CardFields>,
    onSaved?: (row: ContentCard) => void,
  ) => Promise<boolean>;
  /** Tenta já o que falta salvar do cartão. `true` quando não sobra nada. */
  flushSaves: (id: string) => Promise<boolean>;
  /** Estado da fila por cartão. */
  saves: ReadonlyMap<string, CardSave>;
  /** Campo parado porque mudou por fora: fica a versão de fora (devolve) ou a da pessoa (grava). */
  takeTheirs: (id: string) => Partial<CardFields>;
  keepMine: (id: string) => void;
  move: (id: string, status: CardStatus) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** Apagados nesta aba: o endereço deles fecha em silêncio. */
  deletedHere: DeletedHere;
};

const CardsContext = createContext<CardsContextValue | null>(null);

export function useCards(): CardsContextValue {
  const value = useContext(CardsContext);
  if (!value) throw new Error("useCards fora do CardsProvider");
  return value;
}

type Signature = string;
function signatureOf(rows: { id: string; updated_at: string }[]): Signature {
  let max = "";
  for (const r of rows) if (r.updated_at > max) max = r.updated_at;
  return `${rows.length}:${max}`;
}

export function CardsProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("studio");
  const [rows, setCards] = useState<ContentCard[]>([]);
  const [saves, setSaves] = useState(() => cardSaves.snapshot());
  const [state, setState] = useState<LoadState>("loading");
  const [live, setLive] = useState(true);
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(new Set());
  const knownIds = useRef<Set<string> | null>(null);
  const signature = useRef<Signature>("");
  const inFlight = useRef(false);
  const mutating = useRef(0);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const applyRows = useCallback((rows: ContentCard[]) => {
    const known = knownIds.current;
    if (known) {
      const added = rows.filter((r) => !known.has(r.id));
      if (added.length > 0) {
        const fromClaude = added.filter((r) => r.source === "mcp").length;
        const message =
          fromClaude > 0
            ? tRef.current("live.toastClaude", { count: fromClaude })
            : tRef.current("live.toastNew", { count: added.length });
        toast(message);
        const ids = new Set(added.map((r) => r.id));
        setFreshIds(ids);
        window.setTimeout(() => setFreshIds(new Set()), FRESH_MS);
      }
    }
    knownIds.current = new Set(rows.map((r) => r.id));
    setCards(rows);
  }, []);

  const loadAll = useCallback(async (): Promise<boolean> => {
    const epoch = cardSaves.epoch();
    const { data, error } = await getCardsClient()
      .from("content_cards")
      .select(CARD_COLUMNS)
      .order("created_at", { ascending: true })
      .limit(2000);
    if (error || !data) return false;
    // Uma gravação começou ou terminou durante a leitura: ela está velha. A próxima checagem relê.
    if (epoch !== cardSaves.epoch()) {
      signature.current = "";
      return true;
    }
    const rows = data as unknown as ContentCard[];
    signature.current = signatureOf(rows);
    cardSaves.observe(rows);
    applyRows(rows);
    return true;
  }, [applyRows]);

  /** Checagem leve (id + updated_at); só relê tudo se algo mudou. */
  const check = useCallback(
    async (force: boolean) => {
      if (inFlight.current || mutating.current > 0 || cardSaves.busy()) return;
      inFlight.current = true;
      try {
        if (!force) {
          const { data, error } = await getCardsClient()
            .from("content_cards")
            .select("id,updated_at")
            .limit(2000);
          if (error || !data) {
            setLive(false);
            return;
          }
          setLive(true);
          if (signatureOf(data as { id: string; updated_at: string }[]) === signature.current)
            return;
        }
        const ok = await loadAll();
        setLive(ok);
        setState((s) => (ok ? "ready" : s === "loading" ? "error" : s));
      } catch {
        setLive(false);
        setState((s) => (s === "loading" ? "error" : s));
      } finally {
        inFlight.current = false;
      }
    },
    [loadAll],
  );

  const refresh = useCallback(() => check(true), [check]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única ao montar (ou carga inicial assíncrona)
    void check(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check(false);
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [check]);

  // A fila grava mesmo sem esta tela; enquanto ela existe, acompanha.
  useEffect(() => {
    const unsubscribe = cardSaves.subscribe((event) => {
      // Na mesma passada de desenho: a linha gravada entra quando o valor sai da fila.
      if (event.type === "row") {
        signature.current = "";
        setCards((prev) => prev.map((c) => (c.id === event.row.id ? event.row : c)));
      } else if (event.type === "gone") {
        knownIds.current?.delete(event.id);
        setCards((prev) => prev.filter((c) => c.id !== event.id));
      }
      setSaves(cardSaves.snapshot());
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o que mudou antes da assinatura
    setSaves(cardSaves.snapshot());
    void (async () => {
      const { data } = await getCardsClient().auth.getSession();
      if (data.session) cardSaves.bind(data.session.user.id);
    })();
    return unsubscribe;
  }, []);

  // O que ainda não salvou vale por cima do servidor: reabrir o cartão mostra o texto da pessoa.
  const cards = useMemo(
    () =>
      rows.map((card) => {
        const unsaved = saves.get(card.id)?.unsaved;
        return unsaved && Object.keys(unsaved).length > 0 ? { ...card, ...unsaved } : card;
      }),
    [rows, saves],
  );

  const create: CardsContextValue["create"] = useCallback(async (fields) => {
    mutating.current += 1;
    try {
      const { data, error } = await getCardsClient()
        .from("content_cards")
        .insert(fields)
        .select(CARD_COLUMNS)
        .single();
      if (error || !data) return null;
      const row = data as unknown as ContentCard;
      knownIds.current?.add(row.id);
      cardSaves.observe([row]);
      setCards((prev) => [...prev, row]);
      return row;
    } finally {
      mutating.current -= 1;
      signature.current = "";
    }
  }, []);

  const update: CardsContextValue["update"] = useCallback(
    (id, patch) => cardSaves.push(id, patch, { retry: false }),
    [],
  );
  const save: CardsContextValue["save"] = useCallback(
    (id, patch, onSaved) => cardSaves.push(id, patch, { retry: true, onSaved }),
    [],
  );
  const flushSaves: CardsContextValue["flushSaves"] = useCallback((id) => cardSaves.flush(id), []);
  const takeTheirs: CardsContextValue["takeTheirs"] = useCallback(
    (id) => cardSaves.takeTheirs(id),
    [],
  );
  const keepMine: CardsContextValue["keepMine"] = useCallback((id) => cardSaves.keepMine(id), []);

  const move: CardsContextValue["move"] = useCallback(
    async (id, status) => {
      const ok = await update(id, { status });
      if (!ok) toast.error(tRef.current("card.moveError"));
      return ok;
    },
    [update],
  );

  const [deletedHere, setDeletedHere] = useState<DeletedHere>(() => new Set());

  const remove: CardsContextValue["remove"] = useCallback(async (id) => {
    mutating.current += 1;
    // Marca antes de pedir: uma leitura em andamento pode tirar o cartão da lista antes da resposta.
    setDeletedHere((prev) => addDeleted(prev, id));
    cardSaves.hold(id);
    try {
      const { error } = await getCardsClient().from("content_cards").delete().eq("id", id);
      if (error) {
        setDeletedHere((prev) => dropDeleted(prev, id));
        cardSaves.release(id);
        return false;
      }
      knownIds.current?.delete(id);
      cardSaves.drop(id);
      setCards((prev) => prev.filter((c) => c.id !== id));
      return true;
    } finally {
      mutating.current -= 1;
      signature.current = "";
    }
  }, []);

  const value = useMemo(
    () => ({
      cards,
      state,
      live,
      freshIds,
      refresh,
      create,
      update,
      save,
      flushSaves,
      saves,
      takeTheirs,
      keepMine,
      move,
      remove,
      deletedHere,
    }),
    [
      cards,
      state,
      live,
      freshIds,
      refresh,
      create,
      update,
      save,
      flushSaves,
      saves,
      takeTheirs,
      keepMine,
      move,
      remove,
      deletedHere,
    ],
  );
  return <CardsContext.Provider value={value}>{children}</CardsContext.Provider>;
}
