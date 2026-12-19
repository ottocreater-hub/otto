import { isScanErrorCode, type ScanErrorCode } from "@dino/shared";

/**
 * Como a tela de scan `failed` trata cada `error_code`: qual frase de motivo (`errors.scan.<code>`),
 * qual frase de apoio (`scan.failed.support.<support>`) e se "Try again" faz sentido.
 * Código ausente ou desconhecido cai em `internal_error`.
 */
export type ScanFailureView = {
  code: ScanErrorCode;
  support: "targetBlocked" | "invalidTarget" | "ourSide";
  canRetry: boolean;
};

export function scanFailureKey(errorCode: string | null | undefined): ScanFailureView {
  const code: ScanErrorCode = isScanErrorCode(errorCode) ? errorCode : "internal_error";
  if (code === "target_blocked") return { code, support: "targetBlocked", canRetry: false };
  if (code === "invalid_target") return { code, support: "invalidTarget", canRetry: false };
  return { code, support: "ourSide", canRetry: true };
}
