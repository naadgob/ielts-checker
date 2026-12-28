"use client";

import { useState } from "react";
import type { Analysis } from "@/types/review";
import { Fold } from "../Fold/Fold";
import { ImproveLink, QuoteLink, type Places } from "./parts";
import css from "./ResultScreen.module.css";

export function PracticeTab({ analysis, places, write }: { analysis: Analysis; places: Places; write: string }) {
  const { practice, patterns, words } = analysis;
  const [exercise, setExercise] = useState<number | null>(0);
  const [pattern, setPattern] = useState<number | null>(null);
  const [word, setWord] = useState<number | null>(null);

  return <div className={css.columns}>
    <div>
      <section>
        <h2>Practice</h2>
        {practice.map((item, index) => <Fold key={index} id={"exercise-" + index} title={item.goal}
          open={exercise === index} onToggle={() => setExercise(exercise === index ? null : index)}>
          <div className={css.more}>
            <p>{item.task}</p>
            <ImproveLink href={write} />
          </div>
        </Fold>)}
        {practice.length === 0 && <ImproveLink href={write} />}
      </section>
      {patterns.length > 0 && <section>
        <h2>Repeated mistakes</h2>
        {patterns.map((item, index) => <Fold key={index} id={"pattern-" + index} title={item.name}
          open={pattern === index} onToggle={() => setPattern(pattern === index ? null : index)}>
          <div className={css.more}>
            <p>{item.rule}</p>
            <ul className={css.places}>{item.places.map((at, place) => <li key={place}><QuoteLink at={at} places={places} /></li>)}</ul>
            <p>{item.check}</p>
          </div>
        </Fold>)}
      </section>}
    </div>
    {words.length > 0 && <div>
      <section>
        <h2>Word choice</h2>
        {words.map((item, index) => <Fold key={index} id={"word-" + index} title={places.text(item.at)}
          open={word === index} onToggle={() => setWord(word === index ? null : index)}>
          <div className={css.more}>
            <QuoteLink at={item.at} places={places} />
            {item.better.length > 0 && <h4>{item.better.join(" / ")}</h4>}
            <p>{item.why}</p>
          </div>
        </Fold>)}
      </section>
    </div>}
  </div>;
}
