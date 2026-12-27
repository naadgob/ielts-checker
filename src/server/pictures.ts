import "server-only";
import type { Db } from "./db";

export const maxPictureBytes = 2 * 1024 * 1024;
export type PictureType = "image/png" | "image/jpeg" | "image/webp";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const starts = (bytes: Uint8Array, head: string, at = 0) =>
  [...head].every((char, index) => bytes[at + index] === char.charCodeAt(0));

/** By the first bytes: what the browser says about a file proves nothing. */
export function pictureType(bytes: Uint8Array): PictureType | null {
  if (starts(bytes, "\x89PNG\r\n\x1a\n")) return "image/png";
  if (starts(bytes, "\xff\xd8\xff")) return "image/jpeg";
  return starts(bytes, "RIFF") && starts(bytes, "WEBP", 8) ? "image/webp" : null;
}

/** The id of the stored picture, null when these bytes are not one we take. */
export async function addPicture(db: Db, bytes: Uint8Array, now = new Date()): Promise<string | null> {
  const type = pictureType(bytes);
  if (!type || bytes.byteLength > maxPictureBytes) return null;
  // Uploaded and never saved, or replaced long ago. Two days leave time to press Save.
  await db.query(
    `delete from pictures p where p.created_at < $1
     and not exists (select 1 from content_items c where position(p.id::text in c.value::text) > 0)
     and not exists (select 1 from content_history h where position(p.id::text in h.value::text) > 0)`,
    [new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)]);
  const [row] = await db.query<{ id: string }>(
    "insert into pictures (type, bytes, created_at) values ($1, $2, $3) returning id", [type, bytes, now]);
  return row!.id;
}

export async function findPicture(db: Db, id: string): Promise<{ type: PictureType; bytes: Buffer } | null> {
  if (!uuid.test(id)) return null;
  const [row] = await db.query<{ type: PictureType; bytes: Uint8Array }>("select type, bytes from pictures where id = $1", [id]);
  // pg gives a Buffer, PGlite a plain Uint8Array.
  return row ? { type: row.type, bytes: Buffer.from(row.bytes) } : null;
}

/** Those of the ids that no picture has. */
export async function missingPictures(db: Db, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await db.query<{ id: string }>(
    "select id::text as id from pictures where id::text in (select json_array_elements_text($1::json))",
    [JSON.stringify(ids.map(id => id.toLowerCase()))]);
  const found = new Set(rows.map(row => row.id));
  return ids.filter(id => !found.has(id.toLowerCase()));
}
