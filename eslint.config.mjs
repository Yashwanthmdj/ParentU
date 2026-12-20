import js from "@eslint/js";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";
import ts from "typescript-eslint";
export default ts.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/.expo/**",
      ".local/**",
      "test-results/**",
      "**/next-env.d.ts",
      "**/expo-env.d.ts",
      "packages/api-client/src/database.ts",
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser, Deno: "readonly" } },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
      "@typescript-eslint/no-explicit-any": "error",
      "no-console": ["error", { allow: ["error"] }],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-eval": "error",
      "prefer-const": ["error", { destructuring: "all" }],
      // A browser bundle must never mention a server secret.
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    files: ["apps/**/*.{ts,tsx}"],
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "no-restricted-syntax": [
        "error",
        { selector: "Literal[value=/SERVICE_ROLE|ANTHROPIC_API_KEY|STRIPE_SECRET|RAZORPAY_KEY_SECRET/]", message: "Server secrets never belong in an app." },
        { selector: "MemberExpression[property.name=/SERVICE_ROLE|ANTHROPIC|STRIPE_SECRET|RAZORPAY_KEY_SECRET/]", message: "Server secrets never belong in an app." },
      ],
    },
  },
  { files: ["**/plugins/*.js"], rules: { "@typescript-eslint/no-require-imports": "off" } }, // Expo loads config plugins as CommonJS
  { files: ["scripts/**", "supabase/**", "tests/**"], rules: { "no-console": "off" } },
);
