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
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";
import { useCardText } from "@/lib/cards/use-card-text";
import { cardSaves } from "@/lib/cards/card-saves";
import { addDeleted, dropDeleted, type DeletedHere } from "@/lib/cards/deletions";
import { getCardsClient } from "@/lib/cards/client";
import {
  CARD_COLUMNS,
  type CardFields,
  type CardStatus,
  type ContentCard,
  type NewCard,
} from "@/lib/cards/model";
import { createWriteGuard, mergeRead, withCreated } from "@/lib/cards/sync";
import { readCards, withUnsaved } from "@/lib/cards/read";
import type { CardSave } from "@/lib/cards/save-queue";
import { insertSeriesWeek } from "@/lib/series/create-week";

/** Passou disto sem resposta, a leitura conta como falha. */
const READ_TIMEOUT_MS = 15_000;
/** Intervalo da checagem de mudanças (aba visível). Realtime está desligado no stack local. */
const POLL_MS = 4000;
const FRESH_MS = 3000;
/** Quanto uma ação espera a releitura de um cartão antes de seguir com o que a tela tem. */
const REREAD_WAIT_MS = 2500;

type LoadState = "loading" | "ready" | "error";

type CardsContextValue = {
  cards: ContentCard[];
  state: LoadState;
  /** `false` quando a última checagem falhou: a tela mostra "Atualize para ver mudanças". */
  live: boolean;
  /** Cartões que acabaram de chegar (animação de entrada). */
  freshIds: ReadonlySet<string>;
  refresh: () => Promise<void>;
  /** Lê tudo agora, mesmo com outra checagem no ar, e devolve o que leu; `null` se a leitura falhar. */
  reload: () => Promise<ContentCard[] | null>;
  /** O grupo de um conteúdo (o original e as outras redes) direto do banco; `null` se a leitura falhar. */
  readVersions: (
    root: string,
  ) => Promise<Pick<ContentCard, "id" | "platform" | "version_of">[] | null>;
  create: (fields: NewCard) => Promise<ContentCard | null>;
  /** Vários de uma vez, tudo ou nada (`null` se falhar). São desta aba: sem aviso de "chegaram cartões". */
  createMany: (rows: NewCard[]) => Promise<ContentCard[] | null>;
  /**
   * Cria a semana de uma série sem sobrescrever nada. Devolve só o que entrou (`[]` = já estava criada, é sucesso);
   * `null` se falhar.
   */
  createSeriesWeek: (rows: NewCard[]) => Promise<ContentCard[] | null>;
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
  /**
   * O cartão como está agora, relido do banco (o Claude pode ter acabado de escrever) e com a fila por cima. Sem
   * rede, o que há aqui. Para quem responde depois de a tela ter fechado.
   */
  reread: (id: string) => Promise<ContentCard | undefined>;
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
/**
 * Lista vazia só vale depois de o banco confirmar a sessão: sessão encerrada responde erro em `account_access`, e
 * o `fetch` dos cartões marca. Só pesa para conta sem cartões.
 */
async function emptyIsReal(): Promise<boolean> {
  const { error } = await getCardsClient()
    .rpc("account_access")
    .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));
  return !error;
}

function signatureOf(rows: { id: string; updated_at: string }[]): Signature {
  let max = "";
  for (const r of rows) if (r.updated_at > max) max = r.updated_at;
  return `${rows.length}:${max}`;
}

export function CardsProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("studio");
  const cardText = useCardText();
  const [rows, setCards] = useState<ContentCard[]>([]);
  const [saves, setSaves] = useState(() => cardSaves.snapshot());
  const [state, setState] = useState<LoadState>("loading");
  const [live, setLive] = useState(true);
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(new Set());
  // ids que a aba já conhece (inclui o que ela criou antes de a primeira carga chegar)
  const knownIds = useRef<Set<string>>(new Set());
  const loaded = useRef(false);
  // apagados nesta aba: a primeira carga pode ter sido lida antes da exclusão
  const removed = useRef(new Set<string>());
  const signature = useRef<Signature>("");
  const inFlight = useRef(false);
  const [writes] = useState(createWriteGuard);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const applyRows = useCallback((rows: ContentCard[]) => {
    const read = mergeRead(knownIds.current, !loaded.current, rows, removed.current);
    if (read.added.length > 0) {
      const fromClaude = read.added.filter((r) => r.source === "mcp").length;
      const message =
        fromClaude > 0
          ? tRef.current("live.toastClaude", { count: fromClaude })
          : tRef.current("live.toastNew", { count: read.added.length });
      toast(message);
      setFreshIds(new Set(read.added.map((r) => r.id)));
      window.setTimeout(() => setFreshIds(new Set()), FRESH_MS);
    }
    loaded.current = true;
    knownIds.current = read.known;
    setCards(read.next);
  }, []);

  const loadAll = useCallback(
    () =>
      readCards<ContentCard>({
        async select() {
          const { data, error } = await getCardsClient()
            .from("content_cards")
            .select(CARD_COLUMNS)
            .order("created_at", { ascending: true })
            .limit(2000)
            .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));
          if (error || !data) return null;
          if (data.length === 0 && !(await emptyIsReal())) return null;
          return data as unknown as ContentCard[];
        },
        queue: cardSaves,
        writes,
        loaded: () => loaded.current,
        apply(rows) {
          signature.current = signatureOf(rows);
          applyRows(rows);
        },
      }),
    [applyRows, writes],
  );

  /** Checagem leve (id + updated_at); só relê tudo se algo mudou. */
  const check = useCallback(
    async (force: boolean) => {
      if (inFlight.current || writes.busy() || (loaded.current && cardSaves.busy())) return;
      inFlight.current = true;
      try {
        if (!force) {
          const { data, error } = await getCardsClient()
            .from("content_cards")
            .select("id,updated_at")
            .limit(2000);
          if (error || !data || (data.length === 0 && !(await emptyIsReal()))) {
            setLive(false);
            return;
          }
          setLive(true);
          if (signatureOf(data as { id: string; updated_at: string }[]) === signature.current)
            return;
        }
        // uma gravação começou durante a checagem leve: a releitura seria descartada, fica para a próxima
        if ((writes.busy() || cardSaves.busy()) && loaded.current) return;
        const ok = (await loadAll()) !== null;
        setLive(ok);
        setState((s) => (ok ? "ready" : s === "loading" ? "error" : s));
      } catch {
        setLive(false);
        setState((s) => (s === "loading" ? "error" : s));
      } finally {
        inFlight.current = false;
      }
    },
    [loadAll, writes],
  );

  const refresh = useCallback(() => check(true), [check]);
  const reload = useCallback(() => loadAll().catch(() => null), [loadAll]);
  const readVersions: CardsContextValue["readVersions"] = useCallback(async (root) => {
    try {
      const { data, error } = await getCardsClient()
        .from("content_cards")
        .select("id,platform,version_of")
        .or(`id.eq.${root},version_of.eq.${root}`)
        .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));
      return error || !data
        ? null
        : (data as Pick<ContentCard, "id" | "platform" | "version_of">[]);
    } catch {
      return null;
    }
  }, []);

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
        knownIds.current.delete(event.id);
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

  // Com a sessão encerrada, a fila segura a pessoa na tela e entra no "Copiar texto".
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  useUnsavedWork({
    pending: () => cardSaves.hasUnsaved(),
    text: () =>
      [...cardSaves.snapshot()]
        .map(([id, save]) =>
          cardText(rowsRef.current.find((c) => c.id === id)?.title ?? "", save.unsaved),
        )
        .filter(Boolean)
        .join("\n\n"),
  });

  // O que ainda não salvou vale por cima do servidor: reabrir o cartão mostra o texto da pessoa.
  const cards = useMemo(() => withUnsaved(rows, saves), [rows, saves]);

  const create: CardsContextValue["create"] = useCallback(
    async (fields) => {
      writes.begin();
      try {
        const { data, error } = await getCardsClient()
          .from("content_cards")
          .insert(fields)
          .select(CARD_COLUMNS)
          .single();
        if (error || !data) return null;
        const row = data as unknown as ContentCard;
        knownIds.current.add(row.id);
        cardSaves.observe([row]);
        setCards((prev) => withCreated(prev, [row]));
        return row;
      } finally {
        writes.end();
        signature.current = "";
      }
    },
    [writes],
  );

  const createMany: CardsContextValue["createMany"] = useCallback(
    async (rows) => {
      if (rows.length === 0) return [];
      writes.begin();
      try {
        // `defaultToNull: false`: campo que uma linha não manda usa o padrão do banco, não `null`.
        const { data, error } = await getCardsClient()
          .from("content_cards")
          .insert(rows, { defaultToNull: false })
          .select(CARD_COLUMNS);
        if (error || !data) return null;
        const created = data as unknown as ContentCard[];
        for (const row of created) knownIds.current.add(row.id);
        cardSaves.observe(created);
        setCards((prev) => withCreated(prev, created));
        return created;
      } finally {
        writes.end();
        signature.current = "";
      }
    },
    [writes],
  );

  const createSeriesWeek: CardsContextValue["createSeriesWeek"] = useCallback(
    async (rows) => {
      writes.begin();
      let created: ContentCard[] | null;
      try {
        created = await insertSeriesWeek(getCardsClient(), rows);
        if (!created) return null;
        const added = created;
        for (const row of added) knownIds.current.add(row.id);
        cardSaves.observe(added);
        setCards((prev) => withCreated(prev, added));
      } finally {
        writes.end();
        signature.current = "";
      }
      // veio menos que o pedido: outra aba ou o conector já criou; relê para a tela mostrar.
      // Só depois de encerrar a gravação, senão a releitura seria descartada.
      if (created.length < rows.length) await loadAll().catch(() => null);
      return created;
    },
    [loadAll, writes],
  );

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

  const remove: CardsContextValue["remove"] = useCallback(
    async (id) => {
      writes.begin();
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
        knownIds.current.delete(id);
        removed.current.add(id);
        cardSaves.drop(id);
        setCards((prev) => prev.filter((c) => c.id !== id));
        return true;
      } finally {
        writes.end();
        signature.current = "";
      }
    },
    [writes],
  );

  const latest = useCallback(
    (id: string) =>
      withUnsaved(
        rowsRef.current.filter((c) => c.id === id),
        cardSaves.snapshot(),
      )[0],
    [],
  );

  const reread: CardsContextValue["reread"] = useCallback(
    async (id) => {
      // só depois de gravar o que falta, senão a releitura mostraria o valor de antes
      const rows = await Promise.race([
        cardSaves.flush(id).then((ok) => (ok ? reload() : null)),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), REREAD_WAIT_MS)),
      ]);
      if (!rows) return latest(id);
      return withUnsaved(
        rows.filter((c) => c.id === id),
        cardSaves.snapshot(),
      )[0];
    },
    [reload, latest],
  );

  const value = useMemo(
    () => ({
      cards,
      state,
      live,
      freshIds,
      refresh,
      reload,
      readVersions,
      create,
      createMany,
      createSeriesWeek,
      update,
      save,
      flushSaves,
      reread,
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
      reload,
      readVersions,
      create,
      createMany,
      createSeriesWeek,
      update,
      save,
      flushSaves,
      reread,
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
