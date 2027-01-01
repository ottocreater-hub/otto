"use client";

import { useEffect, useRef } from "react";
import { sessionWatch, type UnsavedWork } from "./session-gone";

/**
 * Diz ao aviso de sessão encerrada o que este componente perderia se a tela trocasse. As funções são chamadas quando
 * o aviso pergunta: podem ler refs.
 */
export function useUnsavedWork(work: UnsavedWork) {
  const latest = useRef(work);
  useEffect(() => {
    latest.current = work;
  });
  useEffect(
    () =>
      sessionWatch.register({
        pending: () => latest.current.pending(),
        text: () => latest.current.text?.() ?? "",
      }),
    [],
  );
}
