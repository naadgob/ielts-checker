import { describe, expect, it } from "vitest";
import { getArticles, getTopics } from "./index";

const topics = getTopics();
const articles = getArticles();

describe("контент Task 2", () => {
  it("перенесён из прототипа полностью", () => {
    expect(topics).toHaveLength(21);
    expect(articles).toHaveLength(8);
    expect(topics.flatMap((t) => t.questions)).toHaveLength(58);
    expect(topics.flatMap((t) => t.collocations)).toHaveLength(214);
  });

  it("не содержит повторяющихся id", () => {
    for (const ids of [topics.map((t) => t.id), articles.map((a) => a.id), topics.flatMap((t) => t.questions.map((q) => q.id))])
      expect(new Set(ids).size).toBe(ids.length);
  });

  it("ссылается только на существующие статьи", () => {
    const known = new Set(articles.map((a) => a.id));
    expect(topics.flatMap((t) => t.articleIds).filter((id) => !known.has(id))).toEqual([]);
  });

  it("объясняет каждое выделенное слово в статьях", () => {
    const missing = articles.flatMap((a) => {
      const terms = new Set(a.glossary.map((g) => g.term.toLowerCase()));
      return a.sections.flatMap((s) => [...s.text.matchAll(/\{(.+?)\}/g)].map((m) => m[1]!.toLowerCase()).filter((w) => !terms.has(w)));
    });
    expect(missing).toEqual([]);
  });
});
