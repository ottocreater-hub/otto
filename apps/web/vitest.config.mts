import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` lança erro fora do bundle do Next; nos testes vira um módulo vazio.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "tests/unit/**/*.test.{ts,tsx}"],
    environment: "node",
    // Estabilidade sob carga: vários agentes rodam suítes ao mesmo tempo na mesma máquina. Com um worker por núcleo, cada
    // suíte disputa CPU com as outras e testes de poucos ms estouravam os 5 s só por falta de CPU. Poucos workers evitam a
    // briga; o teto maior só cobre a fila de CPU (nenhum teste espera relógio de verdade) e não mascara bug.
    maxWorkers: 4,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
