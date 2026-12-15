/**
 * Weighted performance index. Port of backend/app/services/performance.py.
 *   Index = 100 · (0.72 · (F − P)/(F − 1) + 0.28 · min(log10 F / log10 300, 1)) · T
 * A missing field size gives no index and a data-quality flag, never a silent default.
 */
import { roundHalfUp } from "./dates";

export const FLAG_MISSING_FIELD_SIZE = "missing_field_size";
export const FLAG_MISSING_PLACEMENT = "missing_placement";
export const FLAG_PLACEMENT_EXCEEDS_FIELD = "placement_exceeds_field_size";
export const INDEX_FORMULA = "100 · (0.72 · (F−P)/(F−1) + 0.28 · min(log10 F / log10 300, 1)) · T";

export interface IndexResult {
  value: number | null;
  flags: string[];
  components?: { placement: number; fieldSize: number; placementScore: number; fieldScore: number; tierWeight: number; formula: string };
}

export function performanceIndex(placement: number | null | undefined, fieldSize: number | null | undefined, tierWeight: number): IndexResult {
  const flags: string[] = [];
  if (fieldSize == null || fieldSize < 1) flags.push(FLAG_MISSING_FIELD_SIZE);
  if (placement == null || placement < 1) flags.push(FLAG_MISSING_PLACEMENT);
  if (flags.length) return { value: null, flags };
  const P = placement as number;
  const F = fieldSize as number;
  if (P > F) return { value: null, flags: [FLAG_PLACEMENT_EXCEEDS_FIELD] };
  const placementScore = F === 1 ? 1 : (F - P) / (F - 1);
  const fieldScore = Math.min(Math.log10(F) / Math.log10(300), 1);
  const raw = 100 * (0.72 * placementScore + 0.28 * fieldScore) * tierWeight;
  return {
    value: roundHalfUp(raw, 2),
    flags: [],
    components: { placement: P, fieldSize: F, placementScore: roundHalfUp(placementScore, 4), fieldScore: roundHalfUp(fieldScore, 4), tierWeight, formula: INDEX_FORMULA },
  };
}

export const FLAG_TEXT: Record<string, string> = {
  [FLAG_MISSING_FIELD_SIZE]: "Field size not recorded, so there is no performance index for this result.",
  [FLAG_MISSING_PLACEMENT]: "Placement not recorded, so there is no performance index for this result.",
  [FLAG_PLACEMENT_EXCEEDS_FIELD]: "Placement is larger than the field size, so there is no performance index for this result.",
};
