import { createBrowserClient } from "@supabase/ssr";
import { sessionWatch, watchedFetch } from "@/lib/auth/session-gone";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Cliente do navegador para as tabelas de criadores (`content_cards`, `api_tokens`).
 * Sem tipo gerado ainda para elas: o acesso é validado por RLS no banco e por `model.ts` aqui.
 * Só a chave publishable; a sessão do usuário vem dos cookies.
 * Os pedidos passam por `watchedFetch`, que reconhece a sessão encerrada no banco.
 */
let client: ReturnType<typeof createBrowserClient> | null = null;

export function getCardsClient() {
  if (!client) {
    const { url, publishableKey } = getSupabaseConfig();
    const created = createBrowserClient(url, publishableKey, {
      // O singleton do `@supabase/ssr` é de quem criar primeiro; este precisa ser o que tem o `fetch` que observa.
      isSingleton: false,
      global: {
        fetch: watchedFetch(sessionWatch, publishableKey, () => {
          // Sem sessão e sem erro: ela sumiu. Com erro é rede, e não marca.
          void created.auth.getSession().then(({ data, error }) => {
            if (!error && !data.session) sessionWatch.signedOut();
          });
        }),
      },
    });
    created.auth.onAuthStateChange((event, session) => {
      if (session) sessionWatch.seen(session.access_token);
      else if (event === "SIGNED_OUT") sessionWatch.signedOut();
    });
    client = created;
  }
  return client;
}
