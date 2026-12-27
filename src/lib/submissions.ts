export const submissionMinWords = 20;
export const submissionMaxLength = 8000;

export function submissionText(essay: string) {
  // PostgreSQL text cannot store NUL or an unpaired UTF-16 surrogate.
  return essay.replaceAll("\0", "").toWellFormed();
}

export function submittedHref(id: string, submissionId: string) {
  return "/teacher/students/" + id + "/submitted/" + submissionId;
}
