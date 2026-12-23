/**
 * Quantas vezes a tela pode travar e voltar sozinha antes de o aplicativo perguntar à pessoa. Sem
 * limite, uma página que sempre derruba o processo recarrega para sempre.
 */
export function createCrashLimit(max = 3, windowMs = 60_000, now: () => number = Date.now) {
  let recent: number[] = [];
  return {
    /** Registra uma queda e diz se ainda dá para recarregar sem perguntar. */
    allow(): boolean {
      const at = now();
      recent = recent.filter((time) => at - time < windowMs);
      if (recent.length >= max) return false;
      recent.push(at);
      return true;
    },
    /** A pessoa mandou tentar de novo: a contagem recomeça. */
    reset() {
      recent = [];
    },
  };
}
