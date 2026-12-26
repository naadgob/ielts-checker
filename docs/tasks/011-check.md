# 011. Экран Check

Исполнитель: Astra, после 010. Ветка: `astra/check` от ветки 010, PR в неё же.

## Цель

Ученик перечитывает своё эссе, видит частые ошибки прямо в тексте, исправляет их в Write и копирует работу учителю. ИИ и балла здесь нет.

Внешний вид: [дизайн-код](../design/design-code.md). Расходится с задачей – верна задача.

## Адрес

`/practice/[questionId]/check`, неизвестный – `notFound()`. Теперь адрес есть у всех шагов: `stepHref` возвращает `string`, `null`, серые шаги и `… is not ready yet.` удалить. `Next: Check` в Write – ссылка с `flush`.

## Файлы

| Файл | Что |
|---|---|
| `content/task2/structures.json` | Готов: шесть конструкций и примеры учителя дословно. Не менять |
| `src/types/content.ts` | `structureSchema`, `StructureInfo` (разрешаю). `id` – из `SentenceStructure` |
| `src/lib/content/index.ts` | `getStructures(): StructureInfo[]` |
| `src/lib/essay/pieces.ts` | `splitEssay` |
| `src/lib/plan/report.ts` | `buildReport` |
| `src/components/CopyText/` | Копирование из `SaveStatus`, общее для двух мест |
| `src/components/CheckScreen/`, `src/app/practice/[questionId]/check/page.tsx` | Экран |
| `src/components/EssayLine/`, `WriteScreen/`, `StepHeader/`, `src/lib/steps.ts` | Правки |

Правила анализа в `src/lib/essay/index.ts` не менять.

## Данные

`analyzeEssay({ essay, question, phrases })`, где `phrases` – сохранённые фразы темы и все `collocations` без повторов. Считать в браузере, один раз на текст.

`splitEssay(essay, issues, phraseRanges)` → абзацы (`slot`, `label`) с кусками `{ start, end, issue: number | null, phrase: boolean }`:

- Куски идут подряд. Склеенный текст абзаца равен исходному символ в символ.
- Замечание и фраза могут пересекаться: тогда кусок и подчёркнут, и на маркере.
- Два замечания пересеклись – остаётся то, что раньше. Номер – по порядку в тексте, с 1.
- `phraseRanges` – `findPhrase` для **сохранённых** фраз, первое место каждой.

## Экран

Часы как в Question. От 1100 px справа панель 320 px, как в Read.

### Сверху

1. `h1` – полный вопрос.
2. `h2` `Check your grammar and vocabulary`. Текст учителя: `Try to use each structure at least once. This check looks for patterns, so it can miss some sentences: read your work again yourself.`
3. Меньше 250 слов: `You have 184 words. Aim for at least 250.` Обычным цветом, без красного. Нигде больше об этом не предупреждаем.

Эссе пустое – вместо всего ниже `Write your essay first, then come back here.` и чёрная ссылка `Go to Write`.

### Эссе

- Текст целиком, абзацами, шрифт эссе. Над каждым подпись: `Intro`, `Body 1`…, Body 1 и Body 2 на своих маркерах.
- Сохранённая фраза на жёлтом маркере. Замечание: фон `--fix`, подчёркивание 2 px `--fix-line` и номер после него. Фраза с замечанием: жёлтый фон и оранжевое подчёркивание.
- Замечание нажимается: `span role="button"`, Enter и пробел, как слово в Read. Имя для диктора: `Issue 2: <текст>`.
- Над текстом строка: `3 things to look at. Press a number in the text.` и, ниже 1100 px, кнопка `Show the first`. Одно – `1 thing to look at.`
- Замечаний нет: `No common mistakes found. The check covers only frequent ones, so read your essay once more.`

### Замечание

`2 of 3`, сам фрагмент, `message`, ссылка `Fix it in Write`, кнопки `Previous`, `Next`, `Close`.

| Ширина | Где |
|---|---|
| от 1100 | Панель справа. Сразу открыто первое, фокус не переносится. Замечаний нет – панели нет, текст остаётся на своём месте |
| ниже 1100 | Полоса снизу, как значение слова в Read. Сначала закрыта. Текст не сдвигается, фрагмент виден над полосой |

- `Previous` и `Next` прокручивают к фрагменту. На первом и последнем кнопка выключена.
- Фокус, `Close` и `Escape` – как в Read. Поведение вынести из `ReadingScreen` в общий код, а не копировать.
- `Fix it in Write` → `/practice/[questionId]/write?at=<start>`. Write ставит курсор туда, прокручивает к нему и убирает `at` из адреса, чтобы перезагрузка не прыгала. Число неверное или больше длины текста – как без `at`. Клавиатура на телефоне сама не открывается.
- Вернулся в Check – анализ по новому тексту.

### Под эссе

Разделы `h2`, без карточек.

1. **`Sentence structures`.** Шесть строк из `getStructures()`: название, `2 found` или `Not yet`, описание, пример. Найденные предложения цитатой: два сразу, остальные в `<details>` `3 more`. `Not yet` не красный: проверка могла не заметить.
2. **`Topic vocabulary`.** `You used`: сохранённые на жёлтом маркере, остальные фразы темы обычным текстом. Ничего нет – `None of the topic phrases yet. Try to add two or three.` Ниже, если есть, `Saved, but not used yet` – список. Раздел не советует вставить всё.
3. **`Words you repeat`.** `Repeating keywords from the question is fine. Look for other words you could change.` Строки: `crime, 5 times (keyword, fine)`, `important, 4 times`. Пусто – `No word appears three times or more.`
4. **`Send it to your teacher`.** `Your work is saved only in this browser. Copy it and paste it into a message.` Чёрная кнопка `Copy my plan and essay`. Получилось – `Copied. Paste it into a message.` Буфера нет – поле с выделенным текстом и `Press Copy on your keyboard or phone.`

### Текст для учителя

`buildReport({ topicName, question, draft, promptGroups })`:

```
Crime
Question: <вопрос>

MY ANALYSIS
General topic: …
Key issue: …
Position: …

MY IDEAS
How does it benefit society? …

MY PLAN
Body 1: <focusSentence>
Body 2: <focusSentence>

<planText>

MY ESSAY (184 words)
…
```

Пустое значение – `-`. У абзаца без роли и `about` тоже `-`. Пустые заметки в `MY IDEAS` пропускать. `ideaNotes.idea` – первой строкой: `The idea in this question: …`. Эссе без изменений.

## Линия эссе

- Заполнена словами, как в Write. В `LinePart` добавить `ticks?: number[]` (0…1 от ширины отрезка): оранжевые засечки `--fix-line`, 3 px, на всю высоту полосы.
- Место засечки: положение замечания в абзаце × `fill`. Для диктора: `Body 1, 80 words, 2 things to look at`.
- Нажатие прокручивает к абзацу. Текущего нет, на телефоне вместо него слева `3 things to look at`.

## Не делать

Балл, ИИ, отправку на сервер, исправление текста прямо в Check, новые правила анализа, поздравления.

## Готово, когда

- [ ] Тесты Vitest: `splitEssay` (без замечаний, фраза внутри замечания, частичное пересечение, `\r\n`, пять абзацев, склейка равна исходному тексту); `buildReport` (полный и пустой черновик); `getStructures` (шесть, все `id` из `SentenceStructure`); `stepHref` для всех шагов.
- [ ] `npm run check` проходит.
- [ ] Эссе с `She go to school.`, `He gave me many informations.` и `Governments should to help.` в разных абзацах: три номера, три засечки. `Fix it in Write` у второго ставит курсор к `informations`. Исправил, вернулся – замечаний два.
- [ ] Правильное эссе из полей `text` любой темы: замечаний нет, экран не пустой.
- [ ] Полный путь этапа 1 на 390 и 1440: обложка → Read → Question → Ideas → Plan → Write → Check → копирование. После каждого шага перезагрузка, ничего не потеряно.
- [ ] Read перепроверен после выноса общего кода.
- [ ] Весь экран с клавиатуры. 320, 390, 768, 1100, 1440 px, обе темы, 200%, горизонтальной прокрутки нет. 600 слов и 10 замечаний – без задержек.
- [ ] Снимки в `docs/design/screens/011/`: 390 и 1440 в обеих темах, открытое замечание на 390, пустое эссе на 390.
- [ ] PR и отчёт `011-check.report.md`. В отчёте – идеи по итогам этапа 1 по правилам [ideas.md](../ideas.md) или `Идей нет`.
