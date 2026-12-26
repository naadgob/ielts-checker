# 008. Экран Question

Исполнитель: Astra, после 007. Ветка: `astra/question` от ветки 007, PR в неё же.

## Цель

Ученик выбирает вопрос и разбирает его: о чём он, что именно спрашивают, какой ответ даст он сам. Ошибка здесь – эссе не по теме, поэтому вопрос главный на экране.

Внешний вид: [дизайн-код](../design/design-code.md). Расходится с задачей – верна задача.

## Адрес

`/practice/[questionId]/question`, неизвестный – `notFound()`. В `stepHref` добавить `question`. `Next: Question` в Read становится ссылкой сюда, текст `Question is not ready yet.` удалить.

## Экран

Одна колонка до 64 знаков, панели справа нет. Шапка: `StepHeader`, `current="question"`, без линии. Часы показывать, только если таймер этого вопроса идёт.

1. `h1` – полный вопрос, Literata 600.
2. `<details>` `Choose another question (2 more)`: остальные вопросы темы полным текстом, ссылками. Открыт, если для этого вопроса ещё нет черновика, иначе закрыт. Вопрос в теме один – блока нет.
3. `h2` `Analyse the question` и текст учителя: `Before you write, be sure what the question is really asking. Most off-topic essays go wrong here.`
4. Три поля.
5. `SaveStatus` и чёрная `Next: Ideas`. Пока экрана нет – `Ideas is not ready yet.` Рядом обычная ссылка `Go to Write`, чтобы путь не обрывался; уберём вместе с этой надписью.

| Поле | `label` | Подсказка | `placeholder` | Черновик | Пример |
|---|---|---|---|---|---|
| 1 | `General topic` | `What is the question about, in two or three words?` | `For example: clothing` | `analysis.subject` | `example.subject` |
| 2 | `Key issue` | `What exactly about this topic? What is it not asking?` | `The question is about …, not about …` | `analysis.keyIssue` | `example.keyIssue` |
| 3 | `Your position` | `Your clear answer to the question, in one sentence` | `I believe that …` | `analysis.position` | `example.position` |

- Поля – `textarea`, растут с текстом: первое от одной строки, остальные от двух. Шрифт эссе. Подсказка связана через `aria-describedby`.
- `Show example` / `Hide example` у каждого поля отдельно (`aria-expanded`). Пример под полем на фоне `--panel`, у третьего подпись `One possible position`, у остальных `Example`. Сам не открывается, даже если поле пустое. После перезагрузки закрыт.
- Пустые поля переход не блокируют и ошибкой не считаются.
- Сохранение через `useDraft` из 006. В `SaveStatus` здесь копируется не эссе, а ответы: `Not saved. Copy your answers before you close this page.`, кнопка `Copy answers`. Текст сделать параметром.
- Переход к другому вопросу сначала сохраняет текущий. У каждого вопроса свои ответы.

## Write и обложка

- Write, вкладка `Plan`, Intro, `Your position`: из `draft.analysis.position`. Пусто – `Not planned yet`, пример учителя туда больше не подставлять.
- `Continue` на обложке: есть слова в эссе – ведёт в Write, нет – в Question.

## Не делать

Ideas, Plan, Check, проверку ответов ученика, показ типа вопроса, баллы.

## Готово, когда

- [ ] Тесты Vitest: `stepHref`, куда ведёт `Continue`.
- [ ] `npm run check` проходит.
- [ ] Путь: обложка → Crime → Read → Question → заполнил → Write: позиция в панели, перезагрузка ничего не теряет.
- [ ] Заполнил `crime-1`, сразу перешёл на `crime-2` и обратно: ответы не перепутаны и не пропали.
- [ ] Весь экран с клавиатуры. 320, 390, 768, 1100, 1440 px, обе темы, 200%. На 390×844 первое поле видно без прокрутки, когда выбор вопроса закрыт; не помещается – измерь на самом длинном вопросе и напиши в отчёт.
- [ ] Снимки в `docs/design/screens/008/`: 390 и 1440 в обеих темах, открытый пример 390, выбор вопроса 390.
- [ ] PR и отчёт `008-question.report.md`.
