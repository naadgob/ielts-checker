import type { SyncChange, SyncItem } from "@/types/sync";

// Object member order does not change a draft. Array order is meaningful.
export function equalValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  return Object.keys(left).length === Object.keys(right).length &&
    Object.keys(left).every(key => Object.hasOwn(right, key) && equalValue(left[key], right[key]));
}

export function resolve(current: SyncItem | null, change: SyncChange): {
  item: SyncItem; replaced: SyncItem | null; lost: SyncChange | null;
} {
  const { base, ...entry } = change;
  const accept = { item: { ...entry, version: (current?.version ?? 0) + 1 }, replaced: current, lost: null };
  if (!current) return accept;
  const keep = { item: current, replaced: null, lost: null };
  if (equalValue(current.value, change.value)) return keep;
  // The same check: the analysis came later than the bands and must not be lost, whatever the versions say.
  if (current.kind === "review" && change.kind === "review") {
    const [old, next] = [current.value, change.value];
    if ("format" in old && "format" in next && old.checkId && old.checkId === next.checkId
      && !old.analysis !== !next.analysis) return next.analysis ? accept : { ...keep, lost: change };
  }
  if (base === current.version) return accept;
  if (current.kind === "phrases" && change.kind === "phrases") {
    const value = [...new Set([...current.value, ...change.value])];
    if (equalValue(value, current.value)) return keep;
    return { item: { ...current, version: current.version + 1, value }, replaced: current, lost: null };
  }
  const time = (row: SyncChange | SyncItem) => row.kind === "draft" ? Date.parse(row.value.updatedAt)
    : row.kind === "review" ? Date.parse(row.value.createdAt) : 0;
  return time(change) > time(current) ? accept : { ...keep, lost: change };
}
