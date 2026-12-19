import { IMAGE_BUCKET } from "@dino/shared";
import { getSupabaseConfig } from "@/lib/env";
import { createMcpClient } from "./client";
import type { McpDeps } from "./handlers";
import type { McpImageDeps } from "./images";

/** Dependências reais das rotas: RPC com a chave publishable, sem sessão. Um cliente novo por request. */
export function mcpDeps(): McpDeps {
  const client = createMcpClient();
  return {
    rpc: (fn, args) =>
      // O nome da função vem só das rotas (constantes), nunca da entrada do usuário.
      (
        client.rpc as unknown as (
          f: string,
          a: Record<string, unknown>,
        ) => PromiseLike<{
          data: unknown;
          error: { code?: string | null; message?: string | null; details?: string | null } | null;
        }>
      )(fn, args),
  };
}

/**
 * Dependências da rota de imagem: as mesmas RPC + o envio ao Storage. O envio é um POST cru (não multipart: o tamanho
 * que o Storage mostra à política precisa ser o do arquivo) com a chave publishable, sem service role, e
 * `x-upsert: false`. O caminho vem do banco (uuid/uuid/número-hex.ext), nunca do cliente. Nada disso vai para log.
 */
export function mcpImageDeps(): McpImageDeps {
  const { url, publishableKey } = getSupabaseConfig();
  return {
    ...mcpDeps(),
    upload: async (path, bytes, mime) => {
      try {
        const res = await fetch(
          `${url}/storage/v1/object/${IMAGE_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`,
          {
            method: "POST",
            headers: {
              apikey: publishableKey,
              Authorization: `Bearer ${publishableKey}`,
              "Content-Type": mime,
              "x-upsert": "false",
            },
            body: bytes as BodyInit,
            cache: "no-store",
          },
        );
        await res.body?.cancel().catch(() => {});
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}
