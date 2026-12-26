import type { AnalyzeEssayInput, EssayAnalysis, SentenceStructure, TextIssue } from "@/types/essay";
import { countWords } from "./words";
import { getParagraphs } from "./outline";
import { usesPhrase } from "./phrases";

export { countWords, usesPhrase };

const rules: [string, RegExp, string][] = [
  ["apostrophe", /\b(?:dont|doesnt|didnt|isnt|arent|wasnt|werent|couldnt|wouldnt|shouldnt|havent|hasnt)\b/gi,
    "Add an apostrophe to the short form, or use the full form."],
  ["modal", /\b(?:should|can|could|must|might|would)\s+to\s+[a-z]+\b/gi,
    "Use the base form of the verb after a modal. Leave out “to”."],
  ["subject-verb", /\b(?:he|she|it)\s+(?:go|have|don['’]t|do|want|need(?!\s+not\b)|work|live|like|think|believe|know|say|make|take|are)\b/gi,
    "Check the verb after he, she or it. For example, use “she goes” or “he has”."],
  ["subject-verb", /\b(?:they|we|you|people|children|workers|students|governments|crimes|prisons|schools|parents|teachers|offenders)\s+(?:is|was|has|does)\b/gi,
    "Check that the verb agrees with the subject. For example, use “they are”."],
  ["uncountable", /\b(?:informations|advices|furnitures|equipments|homeworks)\b/gi,
    "This noun is usually uncountable. Leave off the final “s” and check the word before it."],
  ["although-but", /^although\b[^,.!?;\n]{1,180},\s*(but)\b/gi,
    "You already used “although”. Leave out “but”."],
];

function issuesIn(text: string, offset: number): TextIssue[] {
  const issues: TextIssue[] = [];
  for (const [rule, re, message] of rules) {
    for (const match of text.matchAll(re)) {
      // "do what they can to help" has a purpose clause, not a modal complement.
      if (rule === "modal" && /^c(?:an|ould)\b/i.test(match[0]) &&
          !/^(?:(?:the|many|some|most|these|those|our|young)\s+)*[a-z]+\s+$/i.test(text.slice(0, match.index))) continue;
      // Inside questions, comparisons and subordinate clauses agreement can be ambiguous.
      if (rule === "subject-verb") {
        const before = text.slice(0, match.index);
        if (!/^(?:(?:the|many|some|most|these|those|our|young|and|but)\s+)*$/i.test(before)) continue;

      }
      const end = offset + match.index + match[0].length;
      issues.push({rule, message, start: end - (match[1] ?? match[0]).length, end});
    }
  }
  return issues.sort((a,b) => a.start - b.start);
}

const structures: Partial<Record<SentenceStructure,RegExp>> = {
  passive: /\b(?:am|is|are|was|were|been|being)\s+(?:(?:not|often|also|usually|sometimes)\s+)*(?:committed|punished|arrested|sentenced|built|written|given|taken|made|paid|taught|sent|sold|bought|provided|introduced|reduced|increased|used|required|allowed|banned|created|caused|supported|encouraged|protected|chosen|shown|held|offered|educated)\b/i,
  compound: /(?:,\s*(?:and|but|or|so|yet)\s+(?:we|they|he|she|it|i|the|this|these|many|some|people)\b|;\s+\w)/i,
  complex: /\b(?:although|because(?!\s+of)|even though|whereas|unless|while|if|when|until)\b/i,
  relative: /\w,?\s+(?:who|which|whose|whom)\b/i,
  inversion: /^(?:never|rarely|seldom|not only|under no circumstances|hardly)\s+(?:do|does|did|can|will|has|have|had|is|are|was|were)\b/i,
};

const stop = new Set("about above after again also although because been before being between both cannot could does doing down during each even ever every example from further have having here however into itself just like made make many more most much must need often only other others over people rather same should since some such than that their them then there therefore these they this those through towards under until very what when where which while whose will with within without would your overall conclusion".split(" "));

function repeats(essay: string, question: string) {
  const words = (s: string) => s.toLowerCase().match(/\p{L}{4,}/gu) ?? [];
  const key = (word: string) => word.replace(/(?<![siu])s$/, "");
  const keywords = new Set(words(question).map(key));
  const counts = new Map<string, EssayAnalysis["repeatedWords"][number]>();
  for (const word of words(essay)) {
    if (stop.has(word)) continue;
    const stem = key(word);
    const item = counts.get(stem) ?? {word, count: 0, fromQuestion: keywords.has(stem)};
    item.count++;
    counts.set(stem,item);
  }
  return [...counts.values()].filter(item => item.count >= 3).sort((a,b) => b.count - a.count).slice(0,14);
}

export function firstMissingStructure(ids: SentenceStructure[], found: EssayAnalysis["structures"]): SentenceStructure | null {
  return ids.find(id => !found[id].length) ?? null;
}

export function analyzeEssay({essay,question,phrases}: AnalyzeEssayInput): EssayAnalysis {
  const paragraphs = getParagraphs(essay);
  const found: EssayAnalysis["structures"] = {simple:[], compound:[], complex:[], relative:[], passive:[], inversion:[]};
  const issues: TextIssue[] = [];
  for (const {start,end} of paragraphs) {
    const paragraph = essay.slice(start,end);
    // Mask dots without changing UTF-16 offsets in the original text.
    const masked = paragraph.replace(/\b(?:[A-Za-z]\.){2,}|\b(?:Mr|Mrs|Ms|Dr|Prof)\.|\d\.(?=\d)/g,
      token => token.replaceAll(".", "_"));
    for (const sentence of masked.matchAll(/[^.!?]+[.!?]*/g)) {
      const raw = sentence[0];
      const left = start + sentence.index + raw.length - raw.trimStart().length;
      const right = start + sentence.index + raw.trimEnd().length;
      const text = essay.slice(left,right);
      if (!countWords(text)) continue;
      issues.push(...issuesIn(text,left));
      let simple = true;
      for (const kind of Object.keys(structures) as SentenceStructure[]) {
        if (!structures[kind]?.test(text)) continue;
        if (kind !== "passive") simple = false;
        found[kind].push({start:left,end:right});
      }
      if (simple && !/\bthat\b/i.test(text)) found.simple.push({start:left,end:right});
    }
  }
  return {
    wordCount: countWords(essay), paragraphCount: paragraphs.length, structures: found,
    issues, usedPhrases: [...new Set(phrases)].filter(phrase => usesPhrase(essay,phrase)),
    repeatedWords: repeats(essay,question),
  };
}
