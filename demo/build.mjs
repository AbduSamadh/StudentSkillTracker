// Builds dist/skills-tracker.html: one file, everything inline (CSS, JS, data, icons).
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// jsPDF can import these three lazily for features this model does not use (HTML to PDF, SVG, sanitising). They are stubbed out.
const stubOptional = { name: "stub-optional", setup(b) { b.onResolve({ filter: /^(html2canvas|dompurify|canvg)$/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default undefined;", loader: "js" })); } };
const js = (
  await build({
    entryPoints: [join(here, "src/main.ts")],
    bundle: true,
    write: false,
    format: "iife",
    target: "es2020",
    minify: true,
    legalComments: "none",
    loader: { ".csv": "text" },
    plugins: [stubOptional],
  })
).outputFiles[0].text;
const css = readFileSync(join(here, "src/tokens.css"), "utf8") + "\n" + readFileSync(join(here, "src/app.css"), "utf8");
const html = readFileSync(join(here, "src/index.html"), "utf8")
  .replace("__CSS__", () => css)
  .replace("__JS__", () => js.replace(/<\/script/gi, "<\\/script"));
mkdirSync(join(here, "dist"), { recursive: true });
const out = join(here, "dist/skills-tracker.html");
writeFileSync(out, html);
// The published page is wrapped by the host (doctype, charset, viewport). This copy does the same for local use and the smoke test.
const preview = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>\n${html}\n</body></html>`;
writeFileSync(join(here, "dist/skills-tracker.preview.html"), preview);
console.log(`${out} (${(html.length / 1024).toFixed(0)} KB, ${(html.length / 1048576).toFixed(2)} MB)`);
