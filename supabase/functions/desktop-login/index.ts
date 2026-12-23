// Edge Function `desktop-login` (verify_jwt = false: quem chama ainda não tem sessão; a credencial é o código
// junto do verificador PKCE). As chaves vêm do próprio Supabase; nada a configurar. Publicação: docs/deploy.md.
import { handle, readEnv } from "./handler.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): unknown;
};

const env = readEnv((name) => Deno.env.get(name));
Deno.serve((request) => handle(request, env));
