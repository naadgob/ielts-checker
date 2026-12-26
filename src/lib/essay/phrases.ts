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

const tokens = (s: string) => s.toLowerCase().replaceAll("’","'").match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu) ?? [];

export function usesPhrase(text: string, phrase: string): boolean {
  const target = tokens(phrase);
  if (target.length > 2 && /^(a|an|the)$/.test(target[0]!)) target.shift();
  if (!target.length) return false;
  return text.split(/[.!?;:,]|\n\s*\n/).some(chunk => {
    const words = tokens(chunk);
    return words.some((word, start) => {
      if (!matches(word,target[0]!)) return false;
      let gap = 0;
      for (let i = 1; i < target.length; i++) {
        if (matches(words[start+i+gap] ?? "", target[i]!)) continue;
        if (gap || !matches(words[start+i+1] ?? "", target[i]!)) return false;
        gap = 1;
      }
      return true;
    });
  });
}
