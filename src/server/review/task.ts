import type { Task1 } from "@/types/content";
import type { Db } from "../db";
import { findPicture, type PictureType } from "../pictures";

/** The teacher's pictures of a task, or null when one of them is gone: a check without it would judge numbers it cannot see. */
export async function taskPictures(db: Db, task: Task1 | undefined) {
  const pictures: { type: PictureType; data: string }[] = [];
  for (const visual of task?.visuals ?? []) {
    if (visual.type !== "picture") continue;
    const found = await findPicture(db, visual.picture);
    if (!found) return null;
    pictures.push({ type: found.type, data: found.bytes.toString("base64") });
  }
  return pictures;
}
