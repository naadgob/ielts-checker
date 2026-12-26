import { expect, it } from "vitest";
import { activeSlot, getOutline } from "./outline";
import { countWords } from "./words";

it.each([
  ["",0],["  \n ",0],["- —",0],["don't well-being and/or",3],
  ["Prices rose by 3.5 percent.",5],["crime—which",2],
])("counts %s", (text,n) => expect(countWords(text)).toBe(n));

it.each([
  ["¦","intro"],["One.¦","intro"],["One.\n¦","body-1"],["One.\n\n¦","body-1"],
  ["One.\n¦\nTwo.","body-1"],["1\n2\n3\n¦","conclusion"],["1\n2\n3\n¦4\n5","extra"],
  ["One.\n\n¦\n\nTwo.","body-1"],["1\n\n2\n\n3\n\n¦","conclusion"],
  ["1\n\n2\n\n3\n\n4\n\n¦","conclusion"],["1\n\n2\n\n3\n\n¦4\n\n5","extra"],
])("locates %s", (marked,slot) => expect(activeSlot(marked.replace("¦",""),marked.indexOf("¦"),2)).toBe(slot));

it.each(["1\n2\n\n3","1\r\n2\r\n3"])("splits %j into three paragraphs", essay =>
  expect(getOutline(essay,2).map(p => essay.slice(p.start,p.end))).toEqual(["1","2","3"]));

it.each([1,2,3,4,5,6])("maps %i paragraphs", n => {
  const essay = "\n" + Array(n).fill("One two").join("\r\n   \r\n") + "\n\n";
  const result = getOutline(essay,2);
  expect(result.map(p => p.slot)).toEqual(["intro","body-1","body-2",
    ...Array(Math.max(0,n-4)).fill("extra"),"conclusion"].slice(0,n));
  result.forEach((p,i) => {
    expect(essay.slice(p.start,p.end)).toBe("One two");
    expect(p.words).toBe(2);
    expect(p.number).toBe(i+1);
  });
});
