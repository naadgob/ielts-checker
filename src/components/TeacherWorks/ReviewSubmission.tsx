"use client";

import { useActionState } from "react";
import { setSubmissionReviewedAction } from "@/app/teacher/actions";
import { Button } from "../Button/Button";
import { When } from "../When/When";
import css from "./TeacherWorks.module.css";

export function ReviewSubmission({ studentId, id, reviewedAt }: {
  studentId: string; id: string; reviewedAt: string | null;
}) {
  const [error, action, pending] = useActionState(setSubmissionReviewedAction.bind(null, studentId, id), "");
  return <form className={css.reviewAction} action={action}>
    <input type="hidden" name="reviewed" value={reviewedAt ? "no" : "yes"} />
    {reviewedAt && <p role="status">Reviewed <When iso={reviewedAt} day /></p>}
    <Button type="submit" primary={!reviewedAt} disabled={pending}>{reviewedAt ? "Undo" : "Mark as reviewed"}</Button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
