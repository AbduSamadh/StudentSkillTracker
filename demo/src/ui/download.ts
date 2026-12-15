/** Downloads go through the platform when it is there; a plain link otherwise. Never alert, confirm or window.open. */
export const csvEscape = (v: unknown) => { const t = String(v ?? ""); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
/** UTF-8 with a byte order mark so Excel shows Arabic correctly. */
export const toCsv = (rows: unknown[][]) => "﻿" + rows.map((r) => r.map(csvEscape).join(",")).join("\r\n") + "\r\n";

type Host = { use?: (n: string) => Promise<{ save: (o: { filename: string; data: string | Blob }) => Promise<unknown> } | null> };
const host = () => (window as unknown as { claude?: Host }).claude;
/** "unknown" until asked; "none" when the host says downloads are not available (the buttons are then hidden). */
export const cap = { state: "unknown" as "unknown" | "ok" | "none" | "fallback" };
export async function initDownloads(): Promise<void> {
  if (cap.state !== "unknown") return;
  const h = host();
  if (!h?.use) { cap.state = "fallback"; return; }
  try { cap.state = (await h.use("downloads")) ? "ok" : "none"; } catch { cap.state = "none"; }
}
export type SaveResult = "saved" | "declined" | "rate_limited" | "unavailable" | "fallback" | "error";
export const mimeOf = (name: string) => (name.endsWith(".csv") ? "text/csv;charset=utf-8" : name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".html") ? "text/html;charset=utf-8" : name.endsWith(".json") ? "application/json" : "text/plain");

/** Called from a click. One attempt only: a refusal is reported, never retried. */
export async function saveFile(filename: string, data: string | Blob): Promise<SaveResult> {
  const h = host();
  if (h?.use) {
    try {
      const dl = await h.use("downloads");
      if (!dl) { cap.state = "none"; return "unavailable"; }
      await dl.save({ filename, data });
      return "saved";
    } catch (e) {
      const code = String((e as { code?: string })?.code ?? (e as Error)?.message ?? e);
      return /rate/i.test(code) ? "rate_limited" : /declin/i.test(code) ? "declined" : /unavail/i.test(code) ? "unavailable" : "error";
    }
  }
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeOf(filename) });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "fallback";
}
export const saveMessage = (r: SaveResult, what: string): string => r === "saved" || r === "fallback" ? what : r === "declined" ? "The download was declined." : r === "rate_limited" ? "Try again in a moment." : r === "unavailable" ? "Downloads are not available here. You can read it on screen." : "The download did not work. You can read it on screen.";
