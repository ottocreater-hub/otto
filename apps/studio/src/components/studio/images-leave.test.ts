/** Fechar a aba com foto subindo: só segura onde o navegador ou o aplicativo mostra a pergunta. */
import { describe, expect, it, vi } from "vitest";
import { holdLeaveWhileSending, type UploadPhase } from "./images-provider";

const BROWSER = "Mozilla/5.0 (Macintosh) Chrome/140.0 Safari/537.36";

/** Dispara o fechamento e diz se a aba foi segurada. */
function leave(phases: UploadPhase[], userAgent: string) {
  const target = new EventTarget();
  holdLeaveWhileSending(
    phases.map((phase) => ({ phase })),
    target,
    userAgent,
  );
  const event = new Event("beforeunload", { cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("sair com envio de imagem em andamento", () => {
  it("pergunta no navegador e no aplicativo 0.3.0 em diante", () => {
    expect(leave(["uploading"], BROWSER)).toBe(true);
    expect(leave(["queued"], `${BROWSER} OttoDesktop/0.4.0`)).toBe(true);
  });

  it("não prende o aplicativo antigo, que não mostra a pergunta", () => {
    expect(leave(["uploading"], `${BROWSER} OttoDesktop/0.2.0`)).toBe(false);
  });

  it("sem envio em andamento, não segura nada", () => {
    expect(leave([], BROWSER)).toBe(false);
    expect(leave(["failed"], BROWSER)).toBe(false);
  });

  it("desliga quando os envios acabam", () => {
    const target = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    holdLeaveWhileSending([{ phase: "uploading" }], target, BROWSER)!();
    expect(target.removeEventListener).toHaveBeenCalledWith(
      "beforeunload",
      target.addEventListener.mock.calls[0]![1],
    );
  });
});
