import firebaseRulesPlugin from "@firebase/eslint-plugin-security-rules";

export default [
  {
    ignores: ["dist/**/*", "octobrowse/**/*", "node_modules/**/*"],
  },
  firebaseRulesPlugin.configs["flat/recommended"],
];
