"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { renameStudentAction } from "@/app/teacher/actions";
import { Button } from "../Button/Button";
import { Input } from "../Input/Input";
import css from "./StudentProfile.module.css";

export function EditName({ id, name }: { id: string; name: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await renameStudentAction(id, value);
        if (result.ok) setEditing(false);
        else setError(result.error);
      } catch (failure) {
        unstable_rethrow(failure);
        setError("Something went wrong. Try again.");
      }
    });
  }

  if (!editing) return <div>
    <Button onClick={() => {
      setValue(name);
      setError("");
      setEditing(true);
    }}>Edit name</Button>
  </div>;

  return <form className={css.editName} onSubmit={save} noValidate>
    <Input id="student-name" label="Student's name" value={value} error={error} autoFocus autoComplete="off"
      readOnly={pending} onChange={event => setValue(event.target.value)} />
    <Button type="submit" primary disabled={pending}>Save</Button>
    <Button onClick={() => setEditing(false)} disabled={pending}>Cancel</Button>
  </form>;
}
