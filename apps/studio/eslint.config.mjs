import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Cópia literal do Liquid Glass (MIT): o autor pede "copy verbatim"; não se reformata nem se corrige.
  ]),
  // Ícones: um ponto de entrada só (src/components/icons.tsx), para trocar de biblioteca num arquivo.
  {
    files: ["**/*.{js,mjs,ts,tsx}"],
    ignores: ["src/components/icons.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["lucide-react", "lucide-react/**", "@solar-icons/**"],
              message: "Importe os ícones de @/components/icons.",
            },
          ],
        },
      ],
    },
  },
  // i18n: nenhum texto solto no JSX. Tudo que o usuário lê vem de messages/*.json (docs/planos/i18n.md §6).
  // Atributos (aria-label, alt, placeholder) são cobertos pela revisão e pelo teste de chaves.
  {
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    ignores: ["src/components/ui/**"],
    rules: {
      "react/jsx-no-literals": [
        "error",
        {
          noStrings: false,
          allowedStrings: [
            "Dino",
            "·",
            "—",
            "/",
            "|",
            "•",
            "→",
            "…",
            "dino",
            "Otto",
            "otto",
            "https://your-app.com",
            "POST /api/signup → 500",
          ],
          ignoreProps: true,
        },
      ],
    },
  },
]);

export default eslintConfig;
