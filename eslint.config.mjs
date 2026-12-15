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
    // The browser agent runtime is copied unchanged from the Open Agentic Web
    // starter (Apache 2.0). It is third-party code served as-is, not ours to
    // restyle; see public/runtime/README.md for the documented edits.
    "public/runtime/**",
  ]),
]);

export default eslintConfig;
