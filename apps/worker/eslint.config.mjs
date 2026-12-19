import base from "../../eslint.config.base.mjs";

/**
 * O orchestrator NUNCA acessa o alvo por conta própria (plano 5.x, SSRF L2): quem navega é o Chromium, via egress-proxy.
 * Por isso `src/orchestrator` não pode usar `fetch`, `http(s)`, `undici`, nem sockets de baixo nível. A conversa com o
 * Supabase passa pelo `@supabase/supabase-js` (criado só em `db.ts`) e pelo `storage.ts`.
 */
const NETWORK_MODULES = [
  ...["http", "https", "http2", "net", "tls", "dgram", "dns", "dns/promises"].flatMap((name) => [
    name,
    `node:${name}`,
  ]),
  "undici",
  "node-fetch",
  "axios",
  "got",
  "ws",
];

export default [
  ...base,
  {
    files: ["src/orchestrator/**/*.ts"],
    ignores: ["src/orchestrator/**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message: "O orchestrator não faz requisições: quem navega é o browser, via egress-proxy.",
        },
        { name: "XMLHttpRequest", message: "Sem requisições diretas no orchestrator." },
        { name: "WebSocket", message: "Sem sockets diretos no orchestrator." },
        { name: "EventSource", message: "Sem requisições diretas no orchestrator." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "globalThis", property: "fetch", message: "Sem fetch no orchestrator." },
        { object: "global", property: "fetch", message: "Sem fetch no orchestrator." },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: NETWORK_MODULES.map((name) => ({
            name,
            message:
              "O orchestrator não abre conexões de rede por conta própria (use o supabase-js em db.ts).",
          })),
          patterns: [
            { group: ["undici/*", "node:http*"], message: "Sem cliente HTTP no orchestrator." },
          ],
        },
      ],
    },
  },
];
