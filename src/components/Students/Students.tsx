"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { addStudentAction, renewCodeAction, setRemovedAction, signOutAction, type ActionResult } from "@/app/teacher/actions";
import { Band } from "../Band/Band";
import { Button } from "../Button/Button";
import { Question } from "../ContentEditor/Fields";
import { CopyText } from "../CopyText/CopyText";
import { Fold } from "../Fold/Fold";
import { Input } from "../Input/Input";
import { When } from "../When/When";
import type { QueueItem } from "@/server/submissions";
import { ReviewQueue } from "./ReviewQueue";
import css from "./Students.module.css";

type Former = { id: string; name: string; days: number | null; work: { essays: number; last: string | null } };
type Active = Former & { code: string };
type RowQuestion = { id: string; kind: "renew" | "remove" };

function Student({ id, student }: { id: string; student: Former }) {
  const { essays, last } = student.work;
  return <div className={css.name}>
    <Link id={id} href={"/teacher/students/" + student.id} prefetch={false}>{student.name}</Link>
    <p>{last ? <>{essays} {essays === 1 ? "essay" : "essays"} · {student.days !== null && student.days >= 7 ? student.days + " days without work" : <>last work <When iso={last} day /></>}</> : "No work yet"}</p>
  </div>;
}

const subscribe = () => () => {};
const getOrigin = () => window.location.origin;
const nameKey = (name: string) => name.trim().toLowerCase();

export function Students({ students, former, queue }: { students: Active[]; former: Former[]; queue: QueueItem[] }) {
  const origin = useSyncExternalStore(subscribe, getOrigin, () => "");
  const [name, setName] = useState("");
  const [duplicate, setDuplicate] = useState<string>();
  const [search, setSearch] = useState("");
  const [formerOverride, setFormerOverride] = useState<boolean>();
  const [nameError, setNameError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // The student whose link the teacher should send now.
  const [fresh, setFresh] = useState<string | null>(null);
  const [question, setQuestion] = useState<RowQuestion | null>(null);
  const [showFormer, setShowFormer] = useState(false);
  // A selector: the element may appear only with the new list.
  const [focus, setFocus] = useState<string | null>(null);
  const busy = useRef(false);
  const query = nameKey(search);
  const matching = (student: Former) => nameKey(student.name).includes(query);
  const visibleStudents = students.filter(matching);
  const visibleFormer = former.filter(matching);
  const formerOpen = query ? formerOverride ?? (visibleFormer.length > 0) : showFormer;

  useEffect(() => {
    if (!focus) return;
    const target = document.querySelector<HTMLElement>(focus);
    if (!target) return;
    target.focus();
    setFocus(null);
  }, [focus, students, former, question]);

  const linkButton = (id: string) => `[data-student="${id}"] button`;

  function run(action: () => Promise<ActionResult>, then: (student: { id: string; name: string }) => void, refuse = setError) {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setNotice("");
    startTransition(async () => {
      try {
        const result = await action();
        startTransition(() => result.ok ? then(result) : refuse(result.error));
      } catch (failure) {
        // A sign-in that ended is a redirect, not a fault.
        unstable_rethrow(failure);
        setError("Something went wrong. Try again.");
      } finally {
        busy.current = false;
      }
    });
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (busy.current || duplicate) return;
    setNameError("");
    const key = nameKey(name);
    const activeMatch = students.find(student => nameKey(student.name) === key);
    const formerMatch = former.find(student => nameKey(student.name) === key);
    if (activeMatch) {
      setDuplicate(`${activeMatch.name} is already on the list. Add another ${activeMatch.name}?`);
    } else if (formerMatch) {
      setDuplicate(`${formerMatch.name} is in Former students. Restore ${formerMatch.name} there, or add a new one?`);
    } else {
      addNow();
    }
  }

  function addNow() {
    setDuplicate(undefined);
    run(() => addStudentAction(name), student => {
      setName("");
      setSearch("");
      setFormerOverride(undefined);
      setFresh(student.id);
      setNotice(`${student.name} is on the list. Copy the link and send it.`);
    }, setNameError);
  }

  function renew(id: string) {
    run(() => renewCodeAction(id), student => {
      setQuestion(null);
      setFresh(student.id);
      setNotice(`${student.name} has a new link.`);
      setFocus(linkButton(id));
    });
  }

  function remove(id: string) {
    const index = visibleStudents.findIndex(student => student.id === id);
    const next = visibleStudents[index + 1] ?? visibleStudents[index - 1];
    run(() => setRemovedAction(id, true), student => {
      setQuestion(null);
      setNotice(`${student.name} is now in Former students.`);
      setFocus(next ? linkButton(next.id) : "#name");
    });
  }

  function restore(id: string) {
    run(() => setRemovedAction(id, false), student => {
      setFresh(student.id);
      setNotice(`${student.name} is back with a new link.`);
      setFocus(linkButton(id));
    });
  }

  function cancel({ id, kind }: RowQuestion) {
    setQuestion(null);
    setFocus(`[data-student="${id}"] [data-ask="${kind}"]`);
  }

  function ask(next: RowQuestion) {
    setQuestion(next);
    setFocus("[data-cancel]");
  }

  return <>
    <Band title="Students" current="students">
      <form action={signOutAction}><button type="submit" className={css.quiet}>Sign out</button></form>
    </Band>
    <main className={css.page}>
      <div className={css.column}>
        <ReviewQueue queue={queue} />
        <form className={css.add} onSubmit={add} noValidate>
          <Input id="name" label="Student's name" value={name} autoComplete="off" error={nameError}
            onChange={event => {
              setName(event.target.value);
              setDuplicate(undefined);
              setNameError("");
            }} />
          {duplicate ? <div className={css.duplicate}>
            <Question text={duplicate} action="Add anyway" confirm={addNow} cancel={() => {
              setDuplicate(undefined);
              setFocus("#name");
            }} />
          </div> : <Button type="submit" primary={!students.some(student => student.id === fresh)}>Add student</Button>}
        </form>
        <p role="status" className={css.notice}>{notice}</p>
        {error && <p role="alert" className={css.error}>{error}</p>}

        {!students.length && !former.length && <p>No students yet. Add the first one, then send them their link.</p>}
        {students.length + former.length >= 8 && <div className={css.search}>
          <Input id="find-student" type="search" label="Find a student" value={search} autoComplete="off"
            onChange={event => {
              setSearch(event.target.value);
              setFormerOverride(undefined);
              setQuestion(null);
            }} />
        </div>}
        {query && visibleStudents.length + visibleFormer.length === 0 && <p role="status">No student with this name.</p>}
        {visibleStudents.length > 0 && <ul className={css.list}>
          {visibleStudents.map(student => <li key={student.id} data-student={student.id}>
            <div className={css.row} role="group" aria-labelledby={"student-" + student.id}>
              <Student id={"student-" + student.id} student={student} />
              {question?.id === student.id ? <div className={css.question} onKeyDown={event => {
                if (event.key === "Escape") cancel(question);
              }}>
                <p id={"question-" + student.id}>{question.kind === "renew"
                  ? `${student.name}'s old link will stop working.`
                  : `${student.name} will not be able to sign in. The work stays.`}</p>
                <Button onClick={() => question.kind === "renew" ? renew(student.id) : remove(student.id)}
                  aria-describedby={"question-" + student.id}>{question.kind === "renew" ? "New link" : "Remove"}</Button>
                <button type="button" className={css.quiet} data-cancel aria-describedby={"question-" + student.id}
                  onClick={() => cancel(question)}>Cancel</button>
              </div> : <>
                <CopyText key={student.code} label="Copy link" fieldLabel={`Link for ${student.name}`}
                  text={`${origin}/join/${student.code}`} primary={student.id === fresh} />
                <button type="button" className={css.quiet} data-ask="renew"
                  onClick={() => ask({ id: student.id, kind: "renew" })}>New link</button>
                <button type="button" className={css.quiet} data-ask="remove"
                  onClick={() => ask({ id: student.id, kind: "remove" })}>Remove</button>
              </>}
            </div>
          </li>)}
        </ul>}

        {visibleFormer.length > 0 && <Fold id="former" title="Former students" note={<span className={css.count}>{visibleFormer.length}</span>}
          open={formerOpen} onToggle={() => query ? setFormerOverride(!formerOpen) : setShowFormer(!formerOpen)}>
          <ul className={css.list + " " + css.former}>
            {visibleFormer.map(student => <li key={student.id}>
              <div className={css.row} role="group" aria-labelledby={"former-" + student.id}>
                <Student id={"former-" + student.id} student={student} />
                <Button onClick={() => restore(student.id)}>Restore</Button>
              </div>
            </li>)}
          </ul>
        </Fold>}

        <div className={css.backup}>
          <a href="/teacher/backup">Download a copy of all work</a>
          <p>Save it once a week. The file has students&apos; names and essays, keep it private.</p>
        </div>
      </div>
    </main>
  </>;
}
