export function countWords(text: string): number {
  return text.split(/[\s—]+/u).filter(part => /[\p{L}\p{N}]/u.test(part)).length;
}
