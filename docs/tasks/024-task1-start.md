# 024. Task 1, половина 1: материалы, графики и шаги до плана

Исполнитель: Sonnet. Проверяет: Claude. Ветка `claude/task1`, worktree `ielts-accounts`. Вторая половина: [025](025-task1-write.md). До неё ветка не сливается.

## Цель

Task 1 (Academic) проходит тот же путь из шести шагов. Ученик видит график, находит главное, выбирает цифры и планирует ответ. Вид тот же: [дизайн-код](../design/design-code.md).

## Решение: данные работы не меняются

`Draft` остаётся прежним, поэтому базу, синхронизацию, копию и `src/types/draft.ts` не трогаем. Task 1 узнаём по id: все начинаются с `task1-`. Одна функция `taskOf(questionId): 1 | 2` в `src/lib/tasks.ts` или рядом; других проверок на приставку в коде нет. Новые id тем и вопросов учителя (`src/server/content.ts`) не могут начинаться с `task1-`.

| Поле `Draft` | В Task 1 |
|---|---|
| `analysis.subject` / `keyIssue` / `position` | What it shows / Units and time / Main features |
| `ideaNotes` | ответы на вопросы Details, id `t1-…` |
| `plan.introduction.paraphrase` | Introduction (`position` не используется) |
| `plan.conclusion.summary`, `answer` | Overview: первая и вторая главная черта |
| `plan.body[0]`, `[1]` | Details 1 и Details 2: `about`, `ideas` (цифры), `topicSentence`, `explanation`, `example`; `role` всегда `null`, `link` не используется |
| `timer` | новая работа начинается с 20 минут |

**Порядок абзацев другой:** Introduction, Overview, Details 1, Details 2. Слоты и их цвета те же: overview – это слот `conclusion`. Порядок и подписи слотов, поля плана и их число должны жить в одном месте для каждого задания (`src/lib/plan/…`, `getOutline`), а не условиями по экранам. Вызовы для Task 2 дают ровно то же, что сейчас: старые тесты не менять, кроме новых обязательных аргументов.

## Материалы

Готовы, Claude уже положил: `content/task1/` (`tasks/*.json`, `order.json`, `language.json`, `detail-prompts.json`, `sample-review.json` для 025). Тексты и числа не менять, ошибки – в отчёт. Типы и схемы (strict) в `src/types/content.ts`, чтение и проверка рядом с `getTopics()`:

- `kind`: line, bar, pie, table, mixed, process, map; `visuals` – union по `type`: line, bar, pies, table, process, maps.
- Проверки в тесте: 10 заданий, id уникальны и с приставкой, длины рядов совпадают, доли в круге дают 100, предметы карты в границах, цитаты примера находятся в эссе.
- Полный текст задания = `prompt` + `Summarise the information by selecting and reporting the main features, and make comparisons where relevant.` + `Write at least 150 words.` Одна функция.

## Рисунок: `src/components/Visual/`

Перед началом загрузи скилл `dataviz` (правила графиков), но цвета – наши. Без библиотек: SVG и HTML из данных.

- **Чёрно-белый**, как на экзамене: цвет в дизайн-коде занят маркерами. Ряды различаются без цвета: у линий – разный штрих и форма точек, у столбцов – чёрный, белый с рамкой. Линии подписаны прямо у конца, а не легендой в стороне; подписи не налезают друг на друга.
- `line`, `bar`: ось с нуля, круглые деления, тонкие линии сетки, название оси сверху слева. Чисел на точках и столбцах нет: читать по оси – часть задания.
- `pies`: у каждого куска подпись и процент, круги рядом, на телефоне друг под другом.
- `table`: обычная таблица, числа вправо. На телефоне не режется и не прокручивает страницу вбок.
- `process`: нумерованные шаги со стрелками; у цикла видно возвращение к началу. На телефоне – столбик.
- `maps`: два плана рядом, на телефоне друг под другом. Здания, дорога, вода, деревья, поле различаются узором и подписью, подпись всегда читается (12px и больше на экране 320). Сверху севера стрелка `N`.
- Под рисунком: `Practice data. The numbers are made up.` (карта и процесс: `Practice material, not a real place.` / `Practice material.`).
- Под графиками и кругами складная таблица `Show the numbers`. Для читалки рисунок – `img` с понятным именем, данные – в таблице; у карт и процесса – список.
- Светлая и тёмная тема, 320–1280, печатный вид не нужен.

## Экраны

**Начало.** Вкладки `Task 2` и `Task 1` (готовые `Tabs`) над списком. Открыта вкладка последней работы, иначе Task 2. Task 1 – один список из 10 строк: название, справа вид (`Line graph`, `Bar chart`, `Pie charts`, `Table`, `Two charts`, `Process`, `Maps`) или прогресс, как у тем. Обложка: `IELTS Writing, one step at a time`; шесть шагов на ней – от открытой вкладки. `Continue your essay` работает для обоих: `Task 1: Library visits`.

**Шаги Task 1:** Phrases, Question, Details, Plan, Write, Check. Адреса те же, `read` – `/practice/<id>/read`. Названия шагов в одном месте.

**Phrases** (`read`). Рисунок и группы фраз из `language.json` для этого вида; фразы сохраняются тем же способом, что в Read (`useSavedPhrases`, ключ – id задания), и потом видны в Write. Вид – как `Useful phrases by meaning` в Read, компонент общий.

**Question.** Задание, рисунок, три поля:
1. `What does it show?` – `Say it in your own words. This helps with the introduction.`
2. `Units and time` – `What do the numbers mean? Which years? Choose the tense.` (процесс и карта: `Is there a date? Choose the tense.`)
3. `Main features` – `What do you see first, without exact numbers? This is your overview.`

Примеры под кнопкой, как сейчас. `Choose another` нет.

**Details.** Один список вопросов для этого вида из `detail-prompts.json`, без вкладок. Заметку можно отправить в `Details 1` или `Details 2`, как сейчас в `Body 1/2`. Рисунок сверху, на телефоне складной.

**Plan.** Четыре блока по порядку выше:
- Introduction: `Say the task in your own words`, пример начала `The line graph gives information about …` (слово по виду).
- Overview: `First main feature` (`Overall, …`), `Second main feature` (`It is also clear that …`), подсказка `No exact numbers here.` Если пусто, а `Main features` заполнено – `From Question: …` и `Use it`, как у позиции.
- Details: `What do you group here?`, `Numbers for this paragraph` (сюда приходят заметки), `Main point`, `Exact numbers`, `Comparison`.

Во всех шагах рисунок доступен без перехода: на компьютере от 1100 – рядом, на телефоне – складной блок под шапкой.

**Дополнительно:** Write и Check в этой половине открываются без ошибок в нынешнем виде.

## Проверка

- Тесты: `taskOf`, таймер 20 минут, порядок абзацев, текст плана, прогресс, `getResume` с двумя заданиями, материалы. Все старые проходят.
- Типы, тесты, сборка.
- Браузер на собранном сайте: путь ученика на 390 от вкладки Task 1 до Plan; заметка пришла в Details 2; `Use it`; перезагрузка; второй браузер того же ученика видит работу; Task 2 не изменился. Каждый из 10 рисунков на 320, 390, 1280 в обеих темах: нет прокрутки вбок, подписи не пересекаются (проверить скриптом по `getBoundingClientRect` текстов).
- Снимки в `docs/design/screens/024/`, все десять рисунков посмотреть глазами. Отчёт `024-task1-start.report.md`. Не коммитить.
