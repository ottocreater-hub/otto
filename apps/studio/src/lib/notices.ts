/**
 * Um aviso por vez: "versão nova" primeiro. Depois que um é fechado, o outro só volta a poder aparecer na
 * próxima vez que a pessoa abrir o Otto.
 */
export type Notice = "update" | "whatsNew";

export function noticeToShow({
  update,
  checking,
  news,
  stepsPending,
  closed,
}: {
  /** Há versão nova que não está fechada neste aparelho. */
  update: boolean;
  /** No app que recebe o aviso, ainda sem a primeira resposta: as novidades esperam. */
  checking: boolean;
  /** Há novidade que esta conta ainda não viu. */
  news: boolean;
  /** "Primeiros passos" na tela nesta visita. */
  stepsPending: boolean;
  /** O aviso que a pessoa fechou nesta visita. */
  closed: Notice | null;
}): Notice | null {
  if (update && closed !== "whatsNew") return "update";
  if (!news || checking || stepsPending || closed !== null) return null;
  return "whatsNew";
}
