import { describe, expect, it } from "vitest";
import { getArticles, getSampleEssays, getTopics } from "./index";
import { findPhrase } from "@/lib/essay/phrases";
import { getPhraseBook, getReadings, glossaryEntries, splitText } from "./reading";

it.each([
  ["a longer prison sentence.", "a prison sentence", "prison sentence"],
  ["people who committed a minor offence may", "commit a minor offence", "committed a minor offence"],
  ["No match here.", "community service", null],
  ["🙂 First.\n\nThe court ordered community service.", "community service", "community service"],
  ["Community\n\nservice", "community service", null],
])("finds the first matching range in %s", (text, phrase, expected) => {
  const range = findPhrase(text!, phrase!);
  expect(range ? text!.slice(range.start, range.end) : null).toBe(expected);
});

const topics = getTopics();
const articles = getArticles();

describe("real readings", () => {
  it.each(topics.map(topic => [topic.id, topic] as const))("preserves all text and supplies definitions for %s", (_, topic) => {
    const readings = getReadings(topic, articles);
    expect(readings.map(reading => reading.id)).toEqual([...topic.articleIds, "text"]);
    const book = getPhraseBook(topic, articles);
    for (const reading of readings) {
      if (reading.kind === "article") {
        const entries = glossaryEntries(reading.article);
        for (const { text } of reading.article.sections) {
          const pieces = splitText(text, entries, true);
          expect(pieces.map(piece => piece.text).join("")).toBe(text.replace(/[{}]/g, ""));
          const terms = [...text.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]);
          expect(pieces.filter(piece => piece.entry).map(piece => piece.text)).toEqual(terms);
          expect(pieces.every(piece => !piece.entry || piece.entry.meaning.length > 0)).toBe(true);
        }
      } else {
        const pieces = splitText(topic.text, topic.collocations);
        expect(pieces.map(piece => piece.text).join("")).toBe(topic.text);
      }
    }
    for (const { phrase, meaning } of topic.collocations) {
      expect(book.get(phrase.toLowerCase())).toBe(meaning);
    }
  });
});

describe("sample essays", () => {
  const essays = topics.flatMap(topic => getSampleEssays(topic.id));

  it("stand under known topics", () => {
    expect(Object.fromEntries(topics.map(topic => [topic.id, getSampleEssays(topic.id).map(essay => essay.id)])
      .filter(([, ids]) => ids!.length))).toEqual({
      environment: ["sample-1"], education: ["sample-2", "sample-4", "sample-5"],
      society: ["sample-3", "sample-6"], health: ["sample-7", "sample-8"],
    });
  });

  it("come after the topic's own text, and their words have meanings in Write", () => {
    const topic = topics.find(item => item.id === "health")!;
    const own = getSampleEssays("health");
    expect(getReadings(topic, articles, own).map(reading => reading.id)).toEqual(["text", "sample-7", "sample-8"]);
    expect(getPhraseBook(topic, articles, own).get("a staple diet")).toBe("the food that people eat most often");
  });

  it.each(essays.map(essay => [essay.id, essay] as const))("keep the text and mark every word in %s", (_, essay) => {
    const pieces = splitText(essay.text, essay.collocations);
    expect(pieces.map(piece => piece.text).join("")).toBe(essay.text);
    expect(pieces.filter(piece => piece.entry)).toHaveLength(essay.collocations.length);
    expect(essay.text).not.toMatch(/[{}[\]]/);
  });
});

it("keeps the earlier of overlapping ranges", () => {
  const pieces = splitText("serve a prison sentence", [
    { phrase: "prison sentence", meaning: "second" },
    { phrase: "serve a prison sentence", meaning: "first" },
  ]);
  expect(pieces).toHaveLength(1);
  expect(pieces[0]?.entry?.meaning).toBe("first");
});
