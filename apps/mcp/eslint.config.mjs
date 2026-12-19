import base from "../../eslint.config.base.mjs";

/** stdout é o canal do protocolo MCP: qualquer `console.log` corrompe a conexão. Só stderr, via logger. */
export default [
  ...base,
  {
    files: ["src/**/*.ts"],
    ignores: ["src/**/*.test.ts"],
    rules: { "no-console": "error" },
  },
];
