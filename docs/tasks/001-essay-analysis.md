# 001. Анализ эссе без ИИ

Исполнитель: Astra. Ветка: `astra/essay-analysis`. Папка: только `src/lib/essay/`.

## Зачем

Мгновенная подсказка ученику на шагах Write и Check. ИИ позже найдёт сложные ошибки, поэтому здесь важнее **точность, чем полнота**: ложное замечание учит неправильному. Сомневаешься – не показывай.

## Сделать

`src/lib/essay/index.ts` экспортирует чистые функции (типы в `src/types/essay.ts`, не менять):

- `analyzeEssay(input: AnalyzeEssayInput): EssayAnalysis`
- `countWords(text: string): number`: уже есть в `words.ts` после 004, только переэкспортировать. `paragraphCount` считать через `getOutline` из `outline.ts`
- `usesPhrase(text: string, phrase: string): boolean`: учитывает формы слов и одно слово внутри фразы

Отправная точка: функции `rx`, `nw`, `sents`, `kinds`, `check` и таблицы `RE`, `SL`, `STOP` в `docs/reference/idea-to-essay.html`. Идеи брать можно, ошибки – нет.

## Обязательные случаи

Замечания быть **не должно**:
- `Does it have an effect on people?`
- `I think that that is wrong.`
- `The U.S. government pays for it.`
- `Many workers, e.g. teachers, need support.`
- `Prices rose by 3.5 percent.` (одно предложение)

Не пассив: `The team is united.`, `He is interested in art.`
Пассив: `Fewer crimes were committed by young offenders.`

Замечание **должно** быть:
- `She go to school.`, `He have a car.`
- `They dont like it.`
- `Governments should to help.`
- `The crimes is increasing.`
- `He gave me many informations.`
- `Although it is cheap, but it is harmful.`

Фразы: `deter crime` находится в `deterring violent crime`; `a prison sentence` – в `longer prison sentences`; `art` не находится в `start`.

Каждое замечание указывает точное место: `text.slice(start, end)` – это ошибочный фрагмент исходного текста (с учётом `’` и переносов строк).

## Готово, когда

- Тесты Vitest рядом с кодом покрывают случаи выше, пустой текст и текст на 400 слов.
- Ни одного замечания на текстах учителя: поля `text` из `content/task2/topics/*.json` и `inEssay` из `content/task2/articles/*.json`. Если замечание верное, опиши его в отчёте, контент не меняй.
- `npm run typecheck` и `npm test` проходят. Новых зависимостей нет.
- Отчёт: `docs/tasks/001-essay-analysis.report.md` (что сделано, как проверено, что не ловится, вопросы, идеи по правилам `docs/ideas.md`).
