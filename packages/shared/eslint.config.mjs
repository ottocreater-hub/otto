import base from "../../eslint.config.base.mjs";

/** Módulos de Node que não podem entrar no entry do navegador (o tsconfig tem tipos de Node, então só o lint pega). */
const NODE_ONLY_MODULES = ["dns", "net", "tls", "fs", "http", "https", "child_process"];

export default [
  ...base,
  {
    files: ["src/**/*.ts"],
    ignores: ["src/server/**", "src/test-support/**", "src/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: NODE_ONLY_MODULES.flatMap((name) => [
            { name, message: "Módulo só de Node: mova o código para src/server/**." },
            {
              name: `${name}/promises`,
              message: "Módulo só de Node: mova o código para src/server/**.",
            },
          ]),
          patterns: [
            { group: ["node:*"], message: "Imports node:* só são permitidos em src/server/**." },
          ],
        },
      ],
    },
  },
];
