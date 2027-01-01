"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { seriesTable, templatesTable } from "@/lib/series/store";

export type ListState = "loading" | "ready" | "error";

/** Lista de uma tabela da pessoa. Relê ao voltar para a aba: outra aba pode ter mexido. */
function useTableList<R extends { id: string }>(table: { list: () => Promise<R[] | null> }) {
  const [rows, setRows] = useState<R[]>([]);
  const [state, setState] = useState<ListState>("loading");
  // a leitura mais antiga que uma gravação desta aba é descartada
  const turn = useRef(0);
  const stateNow = useRef(state);
  useEffect(() => {
    stateNow.current = state;
  }, [state]);

  /** `strict`: se a leitura falhar, mostra o erro de carga em vez de manter uma lista que pode estar velha. */
  const reload = useCallback(
    async (strict = false) => {
      const mine = ++turn.current;
      const next = await table.list().catch(() => null);
      if (mine !== turn.current) return;
      if (next) {
        setRows(next);
        setState("ready");
      } else setState((s) => (s === "ready" && !strict ? s : "error"));
    },
    [table],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial assíncrona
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

  const retry = useCallback(() => {
    setState("loading");
    void reload();
  }, [reload]);

  /** Depois de gravar aqui: põe (ou troca) a linha sem esperar a releitura. */
  const put = useCallback(
    (row: R) => {
      turn.current++;
      setRows((prev) =>
        prev.some((r) => r.id === row.id)
          ? prev.map((r) => (r.id === row.id ? row : r))
          : [...prev, row],
      );
      // Gravou, então a rede voltou. Com a lista em erro (ou uma leitura que acabou de ser descartada), relê.
      if (stateNow.current !== "ready") void reload();
    },
    [reload],
  );

  const drop = useCallback((id: string) => {
    turn.current++;
    setRows((prev) => prev.filter((r) => r.id !== id));
  }, []);

  /** Depois de uma gravação sem confirmação. */
  const recheck = useCallback(() => void reload(true), [reload]);

  return { rows, state, retry, recheck, put, drop };
}

export const useSeriesList = () => useTableList(seriesTable);
export const useTemplateList = () => useTableList(templatesTable);
