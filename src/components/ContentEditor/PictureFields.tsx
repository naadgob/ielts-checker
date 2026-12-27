"use client";

import { useContext, useRef, useState, type ClipboardEvent } from "react";
import { hasRowText, maxPictures, type PictureForm } from "@/lib/content/form";
import { NotAPicture, preparePicture } from "@/lib/picture";
import type { Task1 } from "@/types/content";
import { Button } from "../Button/Button";
import { Visual } from "../Visual/Visual";
import { Area, Errors, Line, Question } from "./Fields";
import css from "./ContentEditor.module.css";

const wrongFile = "This file is not a picture we can use. Choose a PNG, JPG or WebP file.";
const failed = "The picture could not be uploaded. Try again.";
const messages: Record<number, string> = {
  401: "Your sign-in has ended. Sign in again in a new tab, then choose the picture again.",
  413: "This picture is too large. Choose a smaller one.",
  415: wrongFile,
};

export function PictureFields({ pictures, change, uploading, setUploading, drawing }: {
  pictures: PictureForm[];
  /** Takes a function: an upload ends after the list may have changed. */
  change: (next: (pictures: PictureForm[]) => PictureForm[]) => void;
  uploading: boolean; setUploading: (value: boolean) => void;
  /** The site's drawing, shown while there is no picture. */
  drawing?: Task1;
}) {
  const errors = useContext(Errors);
  const [problem, setProblem] = useState<{ at: number; text: string }>();
  const [removing, setRemoving] = useState<number>();
  const input = useRef<HTMLInputElement>(null);
  const target = useRef(0);
  const busy = useRef(false);

  /** "at" is the picture to replace; the length of the list adds one. */
  async function upload(file: Blob, at: number) {
    if (busy.current) return;
    busy.current = true;
    setUploading(true);
    setProblem(undefined);
    setRemoving(undefined);
    try {
      const { blob, width, height } = await preparePicture(file);
      const response = await fetch("/teacher/pictures", { method: "POST", body: blob });
      if (!response.ok) return setProblem({ at, text: messages[response.status] ?? failed });
      const { id } = await response.json() as { id: string };
      change(list => {
        const next = { title: "", numbers: "", ...list[at], picture: id, width, height };
        return at < list.length ? list.map((item, index) => index === at ? next : item) : [...list, next];
      });
    } catch (error) {
      setProblem({ at, text: error instanceof NotAPicture ? wrongFile : failed });
    } finally {
      busy.current = false;
      setUploading(false);
    }
  }

  function choose(at: number) {
    if (busy.current) return;
    target.current = at;
    input.current!.click();
  }

  function paste(event: ClipboardEvent) {
    const file = [...event.clipboardData.files].find(item => item.type.startsWith("image/"));
    // Text copied from a sheet comes with a picture of itself: in a field the text is meant.
    const typing = (event.target as Element).matches("input, textarea") && event.clipboardData.getData("text/plain");
    if (!file || typing) return;
    event.preventDefault();
    if (pictures.length >= maxPictures) return setProblem({ at: pictures.length, text: `Use ${maxPictures} pictures or fewer.` });
    void upload(file, pictures.length);
  }

  /** The error of one place in the list: of the upload, else of the last save. */
  const message = (at: number, field: string) => problem?.at === at ? problem.text : errors[field];
  const error = (id: string, text?: string) => text && <p id={id + "-error"} className={css.error} role="alert">{text}</p>;

  const chooser = (label: string) => {
    const at = pictures.length;
    // "Add a picture" from the last save is answered once there is one.
    const text = at ? problem?.at === at ? problem.text : undefined : message(at, "pictures");
    return <div className={css.chooser}>
      <Button id="pictures" aria-disabled={uploading} aria-describedby={text ? "pictures-error" : undefined}
        onClick={() => choose(at)}>{label}</Button>
      <span className={css.note}>Or copy a picture and paste it here.</span>
      {error("pictures", text)}
    </div>;
  };

  // Focus must be inside for a paste to arrive, also after a press on an empty place.
  return <div className={css.fields} onPaste={paste} tabIndex={-1}>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => {
      const file = event.target.files?.[0];
      // The same file can be chosen again.
      event.target.value = "";
      if (file) void upload(file, target.current);
    }} />
    {!pictures.length && drawing && <>
      <Visual task={drawing} />
      <p className={css.note}>This drawing was made for the site. Your picture will take its place.</p>
    </>}
    {pictures.length > 0 && <ol className={css.rows}>
      {pictures.map((picture, index) => {
        const path = `pictures.${index}`;
        const id = path + ".picture";
        const text = message(index, id);
        const set = (patch: Partial<PictureForm>) =>
          change(list => list.map((item, other) => other === index ? { ...item, ...patch } : item));
        const remove = () => {
          setRemoving(undefined);
          setProblem(undefined);
          change(list => list.filter((_, other) => other !== index));
        };
        return <li key={index} aria-label={"Picture " + (index + 1)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={css.preview} src={"/pictures/" + picture.picture} width={picture.width} height={picture.height}
            alt={picture.title || "Picture " + (index + 1)} />
          {removing === index ? <Question text="This picture and its text will go away." action="Remove picture"
            confirm={remove} cancel={() => setRemoving(undefined)} />
            : <div className={css.chooser}>
              <Button id={id} aria-disabled={uploading} aria-describedby={text ? id + "-error" : undefined}
                onClick={() => choose(index)}>Change picture</Button>
              <button type="button" className={css.quiet} aria-label={"Remove picture " + (index + 1)} aria-disabled={uploading}
                onClick={() => {
                  if (busy.current) return;
                  if (hasRowText([picture.title, picture.numbers])) setRemoving(index);
                  else remove();
                }}>Remove</button>
              {error(id, text)}
            </div>}
          <Line id={path + ".title"} label="Title above the picture (not needed)" value={picture.title}
            change={title => set({ title })} />
          <Area id={path + ".numbers"} label="Numbers in the picture (not needed)" rows={2} value={picture.numbers}
            hint="Students can open them under the picture. The AI check will use them too."
            change={numbers => set({ numbers })} />
        </li>;
      })}
    </ol>}
    <p role="status" className={css.note}>{uploading ? "Uploading…" : ""}</p>
    {!pictures.length ? chooser("Choose a picture") : pictures.length < maxPictures ? chooser("Add another picture")
      : error("pictures", message(pictures.length, "pictures"))}
  </div>;
}
