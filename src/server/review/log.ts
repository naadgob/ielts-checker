// Never the essay, the key, the answer or a name: only what failed.
export function logFailure(what: string, status?: number, requestId?: string | null) {
  console.error("AI review failed.", what, status ?? "", requestId ?? "");
}
