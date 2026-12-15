/** Downloads go through the platform when it is there; a plain link otherwise. Never alert, confirm or window.open. */
export const csvEscape = (v: unknown) => { const t = String(v ?? ""); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
/** UTF-8 with a byte order mark so Excel shows Arabic correctly. */
export const toCsv = (rows: unknown[][]) => "﻿" + rows.map((r) => r.map(csvEscape).join(",")).join("\r\n") + "\r\n";

export async function saveFile(filename: string, data: string, mime = "text/csv;charset=utf-8"): Promise<"saved" | "declined" | "fallback" | "unavailable"> {
  const host = (window as unknown as { claude?: { use?: (n: string) => Promise<{ save: (o: { filename: string; data: string }) => Promise<unknown> } | null> } }).claude;
  if (host?.use) {
    try {
      const dl = await host.use("downloads");
      if (!dl) return "unavailable";
      await dl.save({ filename, data });
      return "saved";
    } catch { return "declined"; }
  }
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "fallback";
}
