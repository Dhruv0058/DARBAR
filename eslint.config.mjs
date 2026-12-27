import tseslint from 'typescript-eslint';
export default [
  {ignores:['dist/**','node_modules/**','vite.config.js','vite.config.d.ts']},
  ...tseslint.configs.recommended,
  {rules:{'@typescript-eslint/no-non-null-assertion':'off'}}
];
