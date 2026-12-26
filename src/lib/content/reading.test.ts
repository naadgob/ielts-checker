import { describe, expect, it } from "vitest";
import { getArticles, getTopics } from "./index";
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

it("keeps the earlier of overlapping ranges", () => {
  const pieces = splitText("serve a prison sentence", [
    { phrase: "prison sentence", meaning: "second" },
    { phrase: "serve a prison sentence", meaning: "first" },
  ]);
  expect(pieces).toHaveLength(1);
  expect(pieces[0]?.entry?.meaning).toBe("first");
});
