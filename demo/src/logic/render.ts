/** Tiny template renderer for message templates: {{ var }} and {% if var %}...{% endif %}. */
export function renderTemplate(tpl: string, vars: Record<string, string | undefined>): string {
  const withIf = tpl.replace(/\{%\s*if\s+(\w+)\s*%\}([\s\S]*?)\{%\s*endif\s*%\}/g, (_m, k, inner) => (vars[k] ? inner : ""));
  return withIf.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k) => vars[k] ?? "");
}
export const variablesIn = (tpl: string): string[] => [...new Set([...tpl.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))];
