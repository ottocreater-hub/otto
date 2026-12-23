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
import { addDeleted, dropDeleted, keepDeleted, type DeletedHere } from "@/lib/cards/deletions";
import { getCardsClient } from "@/lib/cards/client";
import {
  CARD_COLUMNS,
  type CardFields,
  type CardStatus,
  type ContentCard,
} from "@/lib/cards/model";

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
  update: (id: string, patch: Partial<CardFields>) => Promise<boolean>;
  move: (id: string, status: CardStatus) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** Apagados nesta aba cuja URL ainda não fechou. */
  deletedHere: DeletedHere;
  forgetDeleted: (current: string | null) => void;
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
  const [cards, setCards] = useState<ContentCard[]>([]);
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
    const { data, error } = await getCardsClient()
      .from("content_cards")
      .select(CARD_COLUMNS)
      .order("created_at", { ascending: true })
      .limit(2000);
    if (error || !data) return false;
    const rows = data as unknown as ContentCard[];
    signature.current = signatureOf(rows);
    applyRows(rows);
    return true;
  }, [applyRows]);

  /** Checagem leve (id + updated_at); só relê tudo se algo mudou. */
  const check = useCallback(
    async (force: boolean) => {
      if (inFlight.current || mutating.current > 0) return;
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

  const replaceCard = useCallback((row: ContentCard) => {
    setCards((prev) => prev.map((c) => (c.id === row.id ? row : c)));
  }, []);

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
      setCards((prev) => [...prev, row]);
      return row;
    } finally {
      mutating.current -= 1;
      signature.current = "";
    }
  }, []);

  const update: CardsContextValue["update"] = useCallback(
    async (id, patch) => {
      mutating.current += 1;
      let before: ContentCard | undefined;
      setCards((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          before = c;
          return { ...c, ...patch };
        }),
      );
      try {
        const { data, error } = await getCardsClient()
          .from("content_cards")
          .update(patch)
          .eq("id", id)
          .select(CARD_COLUMNS)
          .single();
        if (error || !data) {
          if (before) replaceCard(before);
          return false;
        }
        replaceCard(data as unknown as ContentCard);
        return true;
      } finally {
        mutating.current -= 1;
        signature.current = "";
      }
    },
    [replaceCard],
  );

  const move: CardsContextValue["move"] = useCallback(
    async (id, status) => {
      const ok = await update(id, { status });
      if (!ok) toast.error(tRef.current("card.moveError"));
      return ok;
    },
    [update],
  );

  const [deletedHere, setDeletedHere] = useState<DeletedHere>(() => new Set());
  const forgetDeleted = useCallback(
    (current: string | null) => setDeletedHere((prev) => keepDeleted(prev, current)),
    [],
  );

  const remove: CardsContextValue["remove"] = useCallback(async (id) => {
    mutating.current += 1;
    // Marca antes de pedir: uma leitura em andamento pode tirar o cartão da lista antes da resposta.
    setDeletedHere((prev) => addDeleted(prev, id));
    try {
      const { error } = await getCardsClient().from("content_cards").delete().eq("id", id);
      if (error) {
        setDeletedHere((prev) => dropDeleted(prev, id));
        return false;
      }
      knownIds.current?.delete(id);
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
      move,
      remove,
      deletedHere,
      forgetDeleted,
    }),
    [
      cards,
      state,
      live,
      freshIds,
      refresh,
      create,
      update,
      move,
      remove,
      deletedHere,
      forgetDeleted,
    ],
  );
  return <CardsContext.Provider value={value}>{children}</CardsContext.Provider>;
}
