// ESLint flat config. Import boundaries come from boundaries.json so they are defined once;
// scripts/check-boundaries.mjs enforces the same rules (plus core feature isolation) without ESLint.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { readFileSync } from "node:fs";

const boundaries = JSON.parse(readFileSync(new URL("./boundaries.json", import.meta.url), "utf8"));
const allWorkspace = Object.keys(boundaries.packages);

const perPackage = Object.values(boundaries.packages).map((p) => {
  const forbidden = allWorkspace.filter((n) => !p.workspace.includes(n));
  return {
    files: [`${p.dir}/**/*.{ts,tsx}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: forbidden, message: "This import crosses a module boundary (see boundaries.json)." },
            { group: ["**/packages/*/**", "**/apps/*/**"], message: "Relative imports may not reach into another package." },
          ],
        },
      ],
    },
  };
});

export default tseslint.config(
  { ignores: ["**/dist/**", "**/.wrangler/**", "**/node_modules/**", "docs/**", "**/*.d.ts", "packages/core/src/lib/words/enable.ts", "packages/core/src/lib/geo/atlas.ts", "packages/core/src/lib/geo/regions-atlas.ts"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    // Plain scripts run in Node or the browser; declare the globals they use (TypeScript files are checked by tsc).
    files: ["**/*.{js,mjs}"],
    languageOptions: {
      globals: {
        console: "readonly", process: "readonly", setTimeout: "readonly", clearTimeout: "readonly",
        fetch: "readonly", AbortSignal: "readonly", WebSocket: "readonly", window: "readonly", document: "readonly", URL: "readonly",
      },
    },
  },
  {
    rules: {
      // Room state keeps connections in plain objects keyed by id; deleting by key is intended.
      "@typescript-eslint/no-dynamic-delete": "off",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  ...perPackage,
  {
    // The client's browser check runs the real game room (@dtg/core) behind a fake socket. It is a test
    // harness outside src/, so the "client never imports core" rule does not apply to it.
    files: ["apps/client/e2e/**/*.ts"],
    rules: { "no-restricted-imports": "off" },
  },
);
