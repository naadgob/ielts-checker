import { expect, it } from "vitest";
import { getArticles, getTopics } from "@/lib/content";
import { analyzeEssay, firstMissingStructure, usesPhrase } from "./index";

it.each([
  "Governments should do everything they can to reduce crime.",
  "People do what they can to help.",
  "Although prison is expensive, it keeps people safe, but it does not solve the problem.",
  "It need not be expensive.", "He need not go to prison.",
])("accepts %s without a warning", text => {
  expect(analyze(text).issues).toEqual([]);
});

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
  ["He don't work.","He don't"],["He don’t work.","He don’t"],
  ["They can to help.","can to help"],
  ["She go to school.", "She go"],["He have a car.","He have"],
  ["They dont like it.","dont"],["Governments should to help.","should to help"],
  ["The crimes is increasing.","crimes is"],["He gave me many informations.","informations"],
  ["Although it is cheap, but it is harmful.","but"],["It’s fine.\r\n\r\nShe  go now.","She  go"],
])("preserves the original offsets for %s", (essay,wrong) => {
  const {issues} = analyze(essay);
  expect(issues.map(({start,end})=>essay.slice(start,end))).toEqual([wrong]);
});

it.each([
  ["broke the law","break the law",true],["broken the law","break the law",true],
  ["made a profit","making a profit",true],["took regular breaks","taking regular breaks",true],
  ["set a good example","setting a good example",true],["met the growing demand","meet the growing demand",true],
  ["drew attention to important issues","draw attention to important issues",true],
  ["laid the foundation for","lay the foundation for",true],["kept fit","keep fit",true],
  ["wore Western clothes","wear Western clothes",true],["got into debt","get into debt",true],
  ["built a strong argument","build a strong argument",true],["won at all costs","win at all costs",true],
  ["lost their income","lose their income",true],["stood on their own two feet","stand on their own two feet",true],
  ["bought on impulse","buy on impulse",true],["thought critically","think critically",true],
  ["understood the present","understand the present",true],["learnt from past mistakes","learn from past mistakes",true],
  ["spoilt their children","spoil their children",true],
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

it("opens the first structure that is not in the essay yet", () => {
  const found = analyze("Crime falls because people work.").structures;
  expect(firstMissingStructure(["complex", "passive", "inversion"], found)).toBe("passive");
  expect(firstMissingStructure(["complex"], found)).toBeNull();
});
