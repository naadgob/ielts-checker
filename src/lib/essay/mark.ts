/** A piece of an example, marked where it repeats the phrase. */
export type Piece = { text: string; hit: boolean };

const letter = /\p{L}|\p{N}/u;

/** The place of `part` at or after `from`, not inside a longer word. */
function find(text: string, part: string, from: number) {
  for (let at = text.indexOf(part, from); at >= 0; at = text.indexOf(part, at + 1)) {
    const end = at + part.length;
    const cutStart = letter.test(part[0]!) && letter.test(text[at - 1] ?? "");
    const cutEnd = letter.test(part.at(-1)!) && letter.test(text[end] ?? "");
    if (!cutStart && !cutEnd) return at;
  }
  return -1;
}

/** "rose from … to …" marks each part, in order. If one is missing, nothing is marked. */
export function markPhrase(example: string, phrase: string): Piece[] {
  const plain = [{ text: example, hit: false }];
  const lower = example.toLowerCase();
  // A longer lower case form would shift the places.
  if (lower.length !== example.length) return plain;
  const pieces: Piece[] = [];
  let done = 0;
  for (const part of phrase.toLowerCase().split(/…|\.\.\./).map(part => part.trim()).filter(Boolean)) {
    const at = find(lower, part, done);
    if (at < 0) return plain;
    if (at > done) pieces.push({ text: example.slice(done, at), hit: false });
    done = at + part.length;
    pieces.push({ text: example.slice(at, done), hit: true });
  }
  if (!pieces.length) return plain;
  if (done < example.length) pieces.push({ text: example.slice(done), hit: false });
  return pieces;
}
