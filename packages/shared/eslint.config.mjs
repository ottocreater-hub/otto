import base from "../../eslint.config.base.mjs";

/** Módulos de Node que não podem entrar no entry do navegador (o tsconfig tem tipos de Node, então só o lint pega). */
const NODE_ONLY_MODULES = ["dns", "net", "tls", "fs", "http", "https", "child_process"];

export default [
  ...base,
  {
    files: ["src/**/*.ts"],
    ignores: ["src/test-support/**", "src/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: NODE_ONLY_MODULES.flatMap((name) => [
            {
              name,
              message: "Módulo só de Node: não entra no código compartilhado com o navegador.",
            },
            {
              name: `${name}/promises`,
              message: "Módulo só de Node: não entra no código compartilhado com o navegador.",
            },
          ]),
          patterns: [
            {
              group: ["node:*"],
              message: "Imports node:* não entram no código compartilhado com o navegador.",
            },
          ],
        },
      ],
    },
  },
];
