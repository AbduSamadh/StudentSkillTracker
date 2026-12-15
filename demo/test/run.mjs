// Bundles each test with esbuild (so TypeScript and the embedded CSV work), then runs node --test.
import { build } from "esbuild";
import { readdirSync, rmSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "../.test-build");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const files = readdirSync(here).filter((f) => f.endsWith(".test.ts"));
await build({
  entryPoints: files.map((f) => join(here, f)),
  outdir: out,
  bundle: true,
  platform: "node",
  format: "esm",
  outExtension: { ".js": ".mjs" },
  loader: { ".csv": "text" },
  plugins: [{ name: "stub-optional", setup(b) { b.onResolve({ filter: /^(html2canvas|dompurify|canvg)$/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default undefined;", loader: "js" })); } }],
  logLevel: "warning",
});
const r = spawnSync(process.execPath, ["--test", "--test-reporter=spec", ...files.map((f) => join(out, f.replace(/\.ts$/, ".mjs")))], { stdio: "inherit" });
process.exit(r.status ?? 1);
