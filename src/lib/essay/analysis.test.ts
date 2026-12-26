import { expect, it } from "vitest";
import { getArticles, getTopics } from "@/lib/content";
import { analyzeEssay, usesPhrase } from "./index";

const analyze = (essay: string) => analyzeEssay({essay,question:"Crime",phrases:["deter crime"]});

it.each([
  "Does it have an effect on people?", "I think that that is wrong.",
  "The U.S. government pays for it.", "Many workers, e.g. teachers, need support.",
  "Prices rose by 3.5 percent.", "The team is united.", "He is interested in art.",
  "If he were here, I would listen.", "The number of crimes is falling.", "The will to live is strong.",
])("avoids false positives in %s", text => {
  const result = analyze(text);
  expect(result.issues).toEqual([]);
  expect(result.structures.passive).toEqual([]);
  if (!text.includes("that")) expect(result.structures.simple.length + result.structures.complex.length).toBe(1);
});

it.each([
  ["She go to school.", "She go"],["He have a car.","He have"],
  ["They dont like it.","dont"],["Governments should to help.","should to help"],
  ["The crimes is increasing.","crimes is"],["He gave me many informations.","informations"],
  ["Although it is cheap, but it is harmful.","but"],["It’s fine.\r\n\r\nShe\ngo now.","She\ngo"],
])("preserves the original offsets for %s", (essay,wrong) => {
  const {issues} = analyze(essay);
  expect(issues.map(({start,end})=>essay.slice(start,end))).toEqual([wrong]);
});

it.each([
  ["deterring violent crime","deter crime",true],["longer prison sentences","a prison sentence",true],
  ["start","art",false],["deter very serious crime","deter crime",false],
  ["deter. Crime","deter crime",false],["They made progress.","make progress",true],
  ["","",false],
])("matches %s against %s", (essay,phrase,expected) => {
  expect(usesPhrase(essay,phrase)).toBe(expected);
});

it("finds original sentences by structure", () => {
  const examples = {
    passive:"Fewer crimes were committed by young offenders.",
    relative:"Students who read often learn quickly.",
    complex:"Although it costs money, it works.",
    compound:"We read, and they write.",
    inversion:"Never have I seen this.",
  } as const;
  const essay = Object.values(examples).join("\r\n");
  for (const [kind,text] of Object.entries(examples)) {
    const result = analyze(essay).structures[kind as keyof typeof examples];
    expect(result.map(({start,end})=>essay.slice(start,end))).toEqual([text]);
  }
});

it("handles empty and 400-word essays", () => {
  expect(analyze("")).toMatchObject({wordCount:0,paragraphCount:0,issues:[],usedPhrases:[],repeatedWords:[]});
  expect(analyze("They deter violent crime. ".repeat(100))).toMatchObject({
    wordCount:400,paragraphCount:1,issues:[],usedPhrases:["deter crime"],
    repeatedWords:expect.arrayContaining([{word:"crime",count:100,fromQuestion:true}]),
  });
});

it("checks every topic and article idea", () => {
  const texts = [...getTopics().map(t=>t.text),...getArticles().flatMap(a=>a.ideas.map(i=>i.inEssay))];
  expect(texts.flatMap(text => analyze(text).issues.map(i=>text.slice(i.start,i.end)))).toEqual([]);
});
