import { findPhrase } from "@/lib/essay/phrases";
import type { Article, Collocation, Topic } from "@/types/content";

export type Reading =
  | { kind: "article"; id: string; title: string; article: Article }
  | { kind: "topic"; id: "text"; title: string };

export type Entry = { phrase: string; meaning: string; partOfSpeech?: string; example?: string };
export type TextPiece = { text: string; entry?: Entry };

export function getReadings(topic: Topic, articles: readonly Article[]): Reading[] {
  const byId = new Map(articles.map(article => [article.id, article]));
  const readings: Reading[] = topic.articleIds.flatMap(id => {
    const article = byId.get(id);
    return article ? [{ kind: "article", id, title: article.title, article }] : [];
  });
  return [...readings, { kind: "topic", id: "text", title: topic.title }];
}

export function glossaryEntries(article: Article): Entry[] {
  return article.glossary.map(({ term, ...entry }) => ({ phrase: term, ...entry }));
}

export function phraseKey(phrase: string) {
  return phrase.toLowerCase();
}

export function readingHref(topicId: string, readingId?: string) {
  return `/topics/${topicId}/read${readingId ? `/${readingId}` : ""}`;
}

export function splitText(text: string, entries: readonly Entry[], marked = false): TextPiece[] {
  const pieces: TextPiece[] = [];
  let offset = 0;
  if (marked) {
    const byPhrase = new Map(entries.map(entry => [phraseKey(entry.phrase), entry]));
    for (const match of text.matchAll(/\{([^{}]+)\}/g)) {
      if (match.index > offset) pieces.push({ text: text.slice(offset, match.index) });
      const phrase = match[1]!;
      pieces.push({ text: phrase, entry: byPhrase.get(phraseKey(phrase)) });
      offset = match.index + match[0].length;
    }
  } else {
    const matches = entries.flatMap(entry => {
      const range = findPhrase(text, entry.phrase);
      return range ? [{ ...range, entry }] : [];
    }).sort((a, b) => a.start - b.start);

    for (const { start, end, entry } of matches) {
      if (start < offset) continue;
      if (start > offset) pieces.push({ text: text.slice(offset, start) });
      pieces.push({ text: text.slice(start, end), entry });
      offset = end;
    }
  }
  if (offset < text.length) pieces.push({ text: text.slice(offset) });
  return pieces;
}

export function getPhraseBook(topic: Topic, articles: readonly Article[]) {
  const related = getReadings(topic, articles).flatMap(reading => reading.kind === "article" ? [reading.article] : []);
  const book = new Map<string, string>();
  function add({ phrase, meaning }: Collocation) {
    const key = phraseKey(phrase);
    if (!book.has(key)) book.set(key, meaning);
  }
  topic.collocations.forEach(add);
  related.flatMap(glossaryEntries).forEach(add);
  for (const group of [...topic.phraseGroups, ...related.flatMap(article => article.phraseGroups)]) {
    for (const { phrase } of group.phrases) add({ phrase, meaning: group.meaning });
  }
  return book;
}
