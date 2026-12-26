import "server-only";
import { randomInt } from "node:crypto";

export const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const length = 12;
const pattern = new RegExp(`^[${codeAlphabet}]{${length}}$`);

export function createCode() {
  return Array.from({ length }, () => codeAlphabet[randomInt(codeAlphabet.length)]).join("");
}

/** The stored form of what was typed, or null when it cannot be a code. */
export function normalizeCode(input: string) {
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  return pattern.test(code) ? code : null;
}

export function formatCode(code: string) {
  return code.match(/.{1,4}/g)!.join("-");
}
