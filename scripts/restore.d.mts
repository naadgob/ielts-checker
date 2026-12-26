export function restore(
  query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>,
  backup: unknown,
): Promise<{ students: number; works: number }>;
