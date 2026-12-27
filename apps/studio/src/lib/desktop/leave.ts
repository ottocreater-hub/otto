/**
 * Segurar a saída (`preventDefault` no `beforeunload`) só serve onde a pessoa vê uma pergunta: no navegador e no
 * aplicativo a partir da 0.3.0. Antes dela a janela só não fechava, sem dizer por quê.
 */
export function canHoldLeave(userAgent: string): boolean {
  if (!/\bOttoDesktop\b/.test(userAgent)) return true;
  // Versão ilegível conta como antiga: melhor deixar fechar.
  const [, major = "0", minor = "0"] = /\bOttoDesktop\/(\d+)\.(\d+)/.exec(userAgent) ?? [];
  return Number(major) > 0 || Number(minor) >= 3;
}
