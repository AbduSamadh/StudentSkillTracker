import csv from "../../../backend/app/seed/data/skills_taxonomy.csv";
import type { Domain, Skill } from "../types";

/** Minimal RFC 4180 parser: quoted fields, commas and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
    else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/** The real taxonomy, embedded at build time from backend/app/seed/data/skills_taxonomy.csv. */
export function loadTaxonomy(text: string = csv as unknown as string): Skill[] {
  const [head, ...rows] = parseCsv(text.replace(/^﻿/, ""));
  const ix = (n: string) => head.indexOf(n);
  return rows.map((r) => ({
    code: r[ix("code")],
    domain: r[ix("domain")] as Domain,
    strand: r[ix("strand")],
    name: r[ix("name")],
    parentEn: r[ix("parent_label_en")],
    parentAr: r[ix("parent_label_ar")],
    typicalYear: r[ix("typical_year_group")] ? Number(r[ix("typical_year_group")]) : null,
    refs: (r[ix("framework_refs")] || "").split(";").filter(Boolean),
  }));
}
