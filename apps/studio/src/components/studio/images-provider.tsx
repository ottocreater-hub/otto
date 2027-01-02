"use client";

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
import { useTranslations } from "next-intl";
import {
  coverOf,
  truncateName,
  validateSelection,
  type CardImage,
  type ImageIssue,
  type UploadFailure,
} from "@/lib/cards/card-images";
import { useCardUrl } from "@/components/studio/card-url";
import {
  downloadUrl as signDownload,
  listCardImages,
  listImages,
  removeCardImages,
  removeImages,
  signImages,
  uploadImage,
} from "@/lib/cards/images-backend";
import { canHoldLeave } from "@/lib/desktop/leave";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";

/** Quantos envios sobem ao mesmo tempo. */
const UPLOAD_CONCURRENCY = 2;
const URL_BATCH_MS = 40;
/** De quanto em quanto tempo a aba visível confere, só no cartão aberto, se chegaram imagens de fora (o conector do Claude). */
const RELOAD_MS = 15_000;

function sameImages(a: readonly CardImage[], b: readonly CardImage[]): boolean {
  if (a.length !== b.length) return false;
  const key = (i: CardImage) => `${i.id}|${i.is_cover ? 1 : 0}`;
  const seen = new Set(a.map(key));
  return b.every((i) => seen.has(key(i)));
}

export type UploadPhase = "queued" | "uploading" | "failed";

export type UploadItem = {
  id: string;
  cardId: string;
  /** Nome original; só vira texto na tela. */
  name: string;
  /** Prévia local (blob:) até o envio terminar. */
  previewUrl: string;
  phase: UploadPhase;
  failure: UploadFailure | null;
};

/**
 * Fechar a aba com envio em andamento: pergunta, mas só onde a pergunta aparece (no aplicativo anterior à 0.3.0 a
 * janela ficava presa, sem dizer por quê). Devolve como desligar.
 */
export function holdLeaveWhileSending(
  items: readonly Pick<UploadItem, "phase">[],
  target: Pick<Window, "addEventListener" | "removeEventListener">,
  userAgent: string,
): (() => void) | undefined {
  if (!items.some((item) => item.phase !== "failed")) return;
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (canHoldLeave(userAgent)) event.preventDefault();
  };
  target.addEventListener("beforeunload", onBeforeUnload);
  return () => target.removeEventListener("beforeunload", onBeforeUnload);
}

/** Último lote terminado de um cartão (para anunciar "N imagens adicionadas"). */
export type Finished = { count: number; seq: number };

type DataValue = {
  loaded: boolean;
  images: readonly CardImage[];
  /** URLs assinadas por id; "" = não deu para assinar. */
  urls: Readonly<Record<string, string>>;
  imagesOf: (cardId: string) => CardImage[];
  coverFor: (cardId: string) => CardImage | null;
  requestUrl: (id: string) => void;
  refreshUrl: (id: string) => Promise<string | null>;
  downloadUrl: (id: string) => Promise<string | null>;
  remove: (id: string) => Promise<boolean>;
  /** Apaga as imagens de um cartão que foi excluído. */
  removeForCard: (cardId: string) => void;
};

type UploadsValue = {
  items: readonly UploadItem[];
  issues: Readonly<Record<string, ImageIssue[]>>;
  finished: Readonly<Record<string, Finished>>;
  /** Quantos envios do cartão ainda não terminaram (fila ou subindo). */
  activeCount: (cardId: string) => number;
  addFiles: (cardId: string, files: readonly File[]) => void;
  retry: (itemId: string) => void;
  discard: (itemId: string) => void;
  cancelCard: (cardId: string) => void;
  dismissIssues: (cardId: string) => void;
};

const DataContext = createContext<DataValue | null>(null);
const UploadsContext = createContext<UploadsValue | null>(null);

export function useImagesData(): DataValue {
  const value = useContext(DataContext);
  if (!value) throw new Error("useImagesData fora do ImagesProvider");
  return value;
}

export function useImageUploads(): UploadsValue {
  const value = useContext(UploadsContext);
  if (!value) throw new Error("useImageUploads fora do ImagesProvider");
  return value;
}

type Entry = { item: UploadItem; file: File; controller: AbortController | null };

export function ImagesProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("studio.images");
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const [loaded, setLoaded] = useState(false);
  const [images, setImages] = useState<CardImage[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [items, setItems] = useState<UploadItem[]>([]);
  const [issues, setIssues] = useState<Record<string, ImageIssue[]>>({});
  const [finished, setFinished] = useState<Record<string, Finished>>({});

  const imagesRef = useRef<CardImage[]>([]);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  const entries = useRef<Map<string, Entry>>(new Map());
  const doneByCard = useRef<Record<string, number>>({});
  const mutating = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Envio por terminar (ou que dá para tentar de novo) segura a pessoa na tela se a sessão acabar.
  useUnsavedWork({
    pending: () =>
      [...entries.current.values()].some(
        (e) => e.item.phase !== "failed" || e.item.failure?.retryable === true,
      ),
  });

  // --- leitura -------------------------------------------------------------------------------

  const reload = useCallback(async () => {
    if (mutating.current > 0) return;
    const list = await listImages();
    if (!mounted.current || !list || mutating.current > 0) return;
    // Só troca o estado se mudou: a checagem periódica não deve redesenhar a grade à toa.
    setImages((prev) => (sameImages(prev, list) ? prev : list));
    setLoaded(true);
  }, []);

  // Só a pasta do cartão aberto (1 pedido): a lista completa fica para montagem e volta de foco.
  const reloadCard = useCallback(async (cardId: string) => {
    if (mutating.current > 0) return;
    const list = await listCardImages(cardId);
    if (!mounted.current || !list || mutating.current > 0) return;
    setImages((prev) => {
      const mine = prev.filter((i) => i.card_id === cardId);
      if (sameImages(mine, list)) return prev;
      return [...prev.filter((i) => i.card_id !== cardId), ...list];
    });
    setLoaded(true);
  }, []);

  useEffect(() => {
    void reload();
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [reload]);

  // O Claude pode anexar imagens pelo conector com o cartão aberto: confere só esse cartão.
  // Sem cartão aberto (ou cartão novo, ainda sem pasta), sem intervalo.
  const { current: openCardId } = useCardUrl();
  useEffect(() => {
    if (!openCardId || openCardId === "new") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reloadCard(openCardId);
    }, RELOAD_MS);
    return () => window.clearInterval(timer);
  }, [openCardId, reloadCard]);

  // --- URLs assinadas ------------------------------------------------------------------------

  const wanted = useRef<Set<string>>(new Set());
  const asked = useRef<Set<string>>(new Set());
  const timer = useRef<number | null>(null);

  const flushUrls = useCallback(async () => {
    timer.current = null;
    const ids = [...wanted.current];
    wanted.current.clear();
    if (ids.length === 0) return;
    const signed = await signImages(ids);
    if (!mounted.current) return;
    setUrls((prev) => {
      const next = { ...prev };
      // "" = não deu para assinar: a tela mostra "Não carregou" em vez de esperar para sempre.
      for (const id of ids) next[id] = signed[id] ?? "";
      return next;
    });
  }, []);

  const requestUrl = useCallback(
    (id: string) => {
      if (asked.current.has(id)) return;
      asked.current.add(id);
      wanted.current.add(id);
      if (timer.current === null) {
        timer.current = window.setTimeout(() => void flushUrls(), URL_BATCH_MS);
      }
    },
    [flushUrls],
  );

  const refreshUrl = useCallback(async (id: string) => {
    const signed = await signImages([id]);
    if (!mounted.current) return null;
    const url = signed[id] ?? null;
    setUrls((prev) => ({ ...prev, [id]: url ?? "" }));
    return url;
  }, []);

  // --- exclusão ------------------------------------------------------------------------------

  const remove = useCallback(async (id: string) => {
    mutating.current += 1;
    try {
      const ok = await removeImages([id]);
      if (!ok) {
        toast.error(tRef.current("deleteError"));
        return false;
      }
      setImages((prev) => {
        const gone = prev.find((i) => i.id === id);
        const rest = prev.filter((i) => i.id !== id);
        if (!gone?.is_cover) return rest;
        // A capa é a primeira por nome: a próxima assume.
        const next = rest.find((i) => i.card_id === gone.card_id);
        return next ? rest.map((i) => (i.id === next.id ? { ...i, is_cover: true } : i)) : rest;
      });
      toast(tRef.current("deleted"));
      return true;
    } finally {
      mutating.current -= 1;
    }
  }, []);

  const removeForCard = useCallback((cardId: string) => {
    setImages((prev) => prev.filter((i) => i.card_id !== cardId));
    void removeCardImages(cardId);
  }, []);

  // --- envio ---------------------------------------------------------------------------------

  const publish = useCallback(() => {
    if (!mounted.current) return;
    setItems([...entries.current.values()].map((e) => e.item));
  }, []);

  const finishIfIdle = useCallback((cardId: string) => {
    const busy = [...entries.current.values()].some(
      (e) => e.item.cardId === cardId && e.item.phase !== "failed",
    );
    if (busy) return;
    const done = doneByCard.current[cardId] ?? 0;
    if (done > 0) {
      setFinished((prev) => ({
        ...prev,
        [cardId]: { count: done, seq: (prev[cardId]?.seq ?? 0) + 1 },
      }));
    }
    delete doneByCard.current[cardId];
  }, []);

  const dropEntry = useCallback(
    (id: string) => {
      const entry = entries.current.get(id);
      if (!entry) return;
      entry.controller?.abort();
      URL.revokeObjectURL(entry.item.previewUrl);
      entries.current.delete(id);
      publish();
    },
    [publish],
  );

  const pumpRef = useRef<() => void>(() => {});
  const pump = useCallback(() => {
    const running = [...entries.current.values()].filter(
      (e) => e.item.phase === "uploading",
    ).length;
    let slots = UPLOAD_CONCURRENCY - running;
    for (const entry of entries.current.values()) {
      if (slots <= 0) break;
      if (entry.item.phase !== "queued") continue;
      slots -= 1;
      const controller = new AbortController();
      entry.controller = controller;
      entry.item = { ...entry.item, phase: "uploading" };
      publish();
      const id = entry.item.id;
      const cardId = entry.item.cardId;
      void uploadImage(cardId, entry.file, controller.signal).then((outcome) => {
        const current = entries.current.get(id);
        if (!current || !mounted.current) return;
        if (outcome.ok) {
          const row = outcome.image;
          setImages((prev) => {
            // Mesma ordem do Storage (por nome, que começa pela hora do envio); a primeira é a capa.
            const mine = [...prev.filter((i) => i.card_id === cardId && i.id !== row.id), row]
              .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
              .map((i, index) => ({ ...i, position: index, is_cover: index === 0 }));
            return [...prev.filter((i) => i.card_id !== cardId), ...mine];
          });
          asked.current.delete(row.id);
          requestUrl(row.id);
          doneByCard.current[cardId] = (doneByCard.current[cardId] ?? 0) + 1;
          URL.revokeObjectURL(current.item.previewUrl);
          entries.current.delete(id);
        } else if (outcome.aborted) {
          URL.revokeObjectURL(current.item.previewUrl);
          entries.current.delete(id);
        } else {
          const { failure } = outcome;
          const shown: ImageIssue = {
            id: `srv-${id}`,
            key: failure.key,
            // Tipo, tamanho e arquivo ilegível falam de um arquivo; cartão cheio e sem espaço viram um aviso só.
            name:
              failure.key === "errType" || failure.key === "errSize" || failure.key === "errInvalid"
                ? truncateName(current.item.name)
                : undefined,
            count: 0,
          };
          setIssues((prev) => {
            const list = prev[cardId] ?? [];
            const same = list.some((i) => i.key === shown.key && i.name === shown.name);
            return same ? prev : { ...prev, [cardId]: [...list, shown] };
          });
          if (failure.retryable) {
            // Fica na grade como "Não enviada", com "Tentar de novo".
            current.controller = null;
            current.item = { ...current.item, phase: "failed", failure };
          } else {
            URL.revokeObjectURL(current.item.previewUrl);
            entries.current.delete(id);
          }
        }
        publish();
        pumpRef.current();
        finishIfIdle(cardId);
      });
    }
  }, [finishIfIdle, publish, requestUrl]);
  useEffect(() => {
    pumpRef.current = pump;
  }, [pump]);

  const addFiles = useCallback(
    (cardId: string, files: readonly File[]) => {
      if (files.length === 0) return;
      const existing = imagesRef.current.filter((i) => i.card_id === cardId).length;
      const active = [...entries.current.values()].filter(
        (e) => e.item.cardId === cardId && e.item.phase !== "failed",
      ).length;
      const { accepted, issues: found } = validateSelection(files, existing + active);
      // Uma nova tentativa limpa os avisos anteriores deste cartão.
      setIssues((prev) => ({ ...prev, [cardId]: found }));
      for (const file of accepted) {
        const id = crypto.randomUUID();
        entries.current.set(id, {
          file,
          controller: null,
          item: {
            id,
            cardId,
            name: file.name,
            previewUrl: URL.createObjectURL(file),
            phase: "queued",
            failure: null,
          },
        });
      }
      publish();
      pump();
    },
    [publish, pump],
  );

  const retry = useCallback(
    (itemId: string) => {
      const entry = entries.current.get(itemId);
      if (!entry || entry.item.phase !== "failed") return;
      entry.item = { ...entry.item, phase: "queued", failure: null };
      publish();
      pump();
    },
    [publish, pump],
  );

  const cancelCard = useCallback(
    (cardId: string) => {
      for (const [id, entry] of [...entries.current.entries()]) {
        if (entry.item.cardId === cardId) dropEntry(id);
      }
      delete doneByCard.current[cardId];
      void reload();
    },
    [dropEntry, reload],
  );

  const dismissIssues = useCallback((cardId: string) => {
    setIssues((prev) => ({ ...prev, [cardId]: [] }));
  }, []);

  const activeCount = useCallback(
    (cardId: string) => items.filter((i) => i.cardId === cardId && i.phase !== "failed").length,
    [items],
  );

  useEffect(() => holdLeaveWhileSending(items, window, navigator.userAgent), [items]);

  // Ao desmontar, solta as prévias e cancela o que ficou no ar.
  useEffect(() => {
    const live = entries.current;
    return () => {
      for (const entry of live.values()) {
        entry.controller?.abort();
        URL.revokeObjectURL(entry.item.previewUrl);
      }
      live.clear();
    };
  }, []);

  const byCard = useMemo(() => {
    const map = new Map<string, CardImage[]>();
    for (const image of images) {
      const list = map.get(image.card_id);
      if (list) list.push(image);
      else map.set(image.card_id, [image]);
    }
    for (const list of map.values()) list.sort((a, b) => a.position - b.position);
    return map;
  }, [images]);
  const imagesOf = useCallback((cardId: string) => byCard.get(cardId) ?? [], [byCard]);
  const coverFor = useCallback((cardId: string) => coverOf(byCard.get(cardId) ?? []), [byCard]);

  const data = useMemo<DataValue>(
    () => ({
      loaded,
      images,
      urls,
      imagesOf,
      coverFor,
      requestUrl,
      refreshUrl,
      downloadUrl: signDownload,
      remove,
      removeForCard,
    }),
    [loaded, images, urls, imagesOf, coverFor, requestUrl, refreshUrl, remove, removeForCard],
  );

  const uploads = useMemo<UploadsValue>(
    () => ({
      items,
      issues,
      finished,
      activeCount,
      addFiles,
      retry,
      discard: dropEntry,
      cancelCard,
      dismissIssues,
    }),
    [items, issues, finished, activeCount, addFiles, retry, dropEntry, cancelCard, dismissIssues],
  );

  return (
    <DataContext.Provider value={data}>
      <UploadsContext.Provider value={uploads}>{children}</UploadsContext.Provider>
    </DataContext.Provider>
  );
}
