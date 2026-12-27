"use client";

import { useActionState } from "react";
import { signInAction } from "@/app/teacher/sign-in/actions";
import { Band } from "../Band/Band";
import { Button } from "../Button/Button";
import { Input } from "../Input/Input";
import css from "./SignIn.module.css";

export function SignIn() {
  const [state, action, pending] = useActionState(signInAction, { error: "", attempt: 0 });

  return <>
    <Band title="Teacher sign-in" />
    <main className={css.page}>
      <form className={css.form} action={action}>
        <Input id="password" name="password" type="password" label="Password" autoComplete="current-password" required
          error={state.error} errorKey={state.attempt} />
        <Button type="submit" primary aria-disabled={pending}
          onClick={event => { if (pending) event.preventDefault(); }}>{pending ? "Signing in…" : "Sign in"}</Button>
      </form>
    </main>
  </>;
}
