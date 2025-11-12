import js from "@eslint/js";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";

export default [
  {
    ...js.configs.recommended,
    rules: {
      // Disable no-unused-vars for JavaScript/JSX files
      "no-unused-vars": "off",
    },
    parserOptions: {
      ecmaVersion: 2020,
      sourceType: "module",
      ecmaFeatures: { jsx: true },
    },
    env: { browser: true, es2020: true, node: true },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    ...tseslint.configs.recommended,
    rules: {
      // Explicitly disable no-unused-vars for TypeScript/TSX files
      "@typescript-eslint/no-unused-vars": "off",
    },
    parserOptions: {
      project: "./tsconfig.json",
    },
  },
  {
    ...react.configs.recommended,
    settings: { react: { version: "detect" } },
  },
];
