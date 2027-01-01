import { fileURLToPath } from "node:url";
import ts from "typescript";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * French typography: the space before ":" ";" "?" "!" "%" "$", inside « » and between thousands must not break, or a line
 * can start with the sign alone. The texts are typed with a plain space and get the no-break one (U+00A0) here, at build time.
 * Touches French texts only: the last item of an (English, Arabic, French) list, anything under a "fr" key, and *.fr.ts files.
 */
const frenchSpaces = (): Plugin => {
  const SIGN = /([\p{L}\d)}»"'’]) (?=[:;?!%$€»](?![\p{L}]))|(\d) (?=\d{3}(?!\d))|(«) /gu, ARABIC = /[\u0600-\u06ff]/;
  return {
    name: "mizan-french-spaces",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0];
      if (!/\/src\/.*\.tsx?$/.test(file) || code.search(SIGN) < 0) return null;
      const src = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const out = code.split("");
      const visit = (n: ts.Node, french: boolean): void => {
        const fr = french || ((ts.isPropertyAssignment(n) || ts.isVariableDeclaration(n)) && /^fr$/i.test(n.name.getText(src)));
        if (fr && (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n))) {
          const from = n.getStart(src);
          for (const m of n.getText(src).matchAll(SIGN)) out[from + m.index + m[0].length - 1] = "\u00a0";
          return;
        }
        const list = ts.isCallExpression(n) ? n.arguments : ts.isArrayLiteralExpression(n) ? n.elements : null, last = list ? list.length - 1 : 0;
        const trio = !!list && last >= 2 && ARABIC.test(list[last - 1].getText(src)) && !ARABIC.test(list[last].getText(src));
        ts.forEachChild(n, (c) => visit(c, fr || (trio && c === list![last])));
      };
      visit(src, /\.fr\.ts$/.test(file));
      return { code: out.join(""), map: null }; // same length, same positions: the source map stays right
    },
  };
};

export default defineConfig({
  plugins: [frenchSpaces(), react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    host: true,
    allowedHosts: [".trycloudflare.com"],
  },
  build: {
    rollupOptions: {
      output: {
        // Each of these is large and changes far less often than the app code, so it caches separately across deploys.
        manualChunks: {
          "vendor-react": ["react", "react-dom"],
          "vendor-supabase": ["@supabase/supabase-js"],
          "vendor-motion": ["motion"],
          "vendor-charts": ["@visx/group", "@visx/responsive", "@visx/shape", "d3-shape", "perfect-freehand"],
        },
      },
    },
  },
});