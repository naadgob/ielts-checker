import type { TextRange } from "@/types/essay";

const irregular: Record<string, string> = {
  broke: "break", broken: "break", built: "build", laid: "lay", spoilt: "spoil",
  stood: "stand", earned: "earn", earnt: "earn", drew: "draw", drawn: "draw",
  learnt: "learn", kept: "keep", won: "win", understood: "understand",
  thought: "think", lost: "lose", wore: "wear", worn: "wear", bought: "buy",
  got: "get", gotten: "get", met: "meet", rose: "rise", risen: "rise",
  grew: "grow", grown: "grow", goes: "go",
  gave: "give", given: "give", took: "take", taken: "take", made: "make",
  paid: "pay", spent: "spend", went: "go", gone: "go", children: "child",
  had: "have", has: "have", did: "do", done: "do", led: "lead",
  was: "be", were: "be", are: "be", is: "be", been: "be",
};

const gerunds = new Map([
  ["setting","set"], ["making","make"], ["taking","take"], ["breaking","break"],
  ["paying","pay"], ["buying","buy"], ["rising","rise"], ["growing","grow"],
]);

function matches(word: string, base: string) {
  if (word === base) return true;
  // Some collocations are supplied as gerunds, e.g. "making a profit".
  const verb = gerunds.get(base) ?? base;
  if (word === verb || irregular[word] === verb) return true;
  if (base.length < 3 && base !== "my") return false;
  if (/^(my|your|their|our|his|her)$/.test(base)) return /^(my|your|their|our|his|her)$/.test(word);
  if (word === base + "s" || word === base + "ed" || word === base + "ing") return true;
  if (/(s|x|z|ch|sh|o)$/.test(base) && word === base + "es") return true;
  if (/[^aeiou]y$/.test(base) && [base.slice(0,-1)+"ies",base.slice(0,-1)+"ied"].includes(word)) return true;
  if (base.endsWith("e") && [base+"d",base.slice(0,-1)+"ing"].includes(word)) return true;
  return /[aeiou][bdglmnprtz]$/.test(base) &&
    [base + base.at(-1) + "ing", base + base.at(-1) + "ed"].includes(word);
}

function tokens(text: string) {
  return Array.from(text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu), match => ({
    word: match[0].toLowerCase().replaceAll("’", "'"),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

export function findPhrase(text: string, phrase: string): TextRange | null {
  const target = tokens(phrase).map(token => token.word);
  if (target.length > 2 && /^(a|an|the)$/.test(target[0]!)) target.shift();
  if (!target.length) return null;

  for (const chunk of text.matchAll(/[^.!?;:,]+/g)) {
    const parts = chunk[0].split(/(\n\s*\n)/);
    let offset = 0;
    for (let index = 0; index < parts.length; index += 2) {
      const paragraph = parts[index]!;
      const words = tokens(paragraph);
      for (const [start, first] of words.entries()) {
        if (!matches(first.word, target[0]!)) continue;
        let end = start;
        let gap = false;
        for (const base of target.slice(1)) {
          if (matches(words[end + 1]?.word ?? "", base)) {
            end++;
          } else if (!gap && matches(words[end + 2]?.word ?? "", base)) {
            end += 2;
            gap = true;
          } else {
            end = -1;
            break;
          }
        }
        const last = words[end];
        if (last) return { start: chunk.index + offset + first.start, end: chunk.index + offset + last.end };
      }
      offset += paragraph.length + (parts[index + 1]?.length ?? 0);
    }
  }
  return null;
}

export function usesPhrase(text: string, phrase: string): boolean {
  return findPhrase(text, phrase) !== null;
}
