# 009. Экран Ideas

Исполнитель: Astra. Ветка: `astra/ideas` от свежего `main`, PR в `main`. Нужно до 010.

## Цель

Ученик отвечает на короткие вопросы учителя и отправляет лучшие ответы в Body 1 или Body 2. Отправленная заметка окрашивается и видна на линии эссе.

Внешний вид: [дизайн-код](../design/design-code.md). Расходится с задачей – верна задача.

## Адрес

`/practice/[questionId]/ideas`, неизвестный – `notFound()`. В `stepHref` и `practiceHref` добавить `ideas`. `Next: Ideas` в Question становится ссылкой, `Ideas is not ready yet.` и `Go to Write` оттуда удалить.

## Файлы

| Файл | Что |
|---|---|
| `content/task2/idea-prompts.json` | Готов: вопросы и примеры учителя дословно. Не менять |
| `src/types/content.ts` | Добавить `ideaPromptGroupSchema` и `IdeaPromptGroup` (разрешаю) |
| `src/lib/content/index.ts` | `getIdeaPrompts(): IdeaPromptGroup[]` |
| `src/lib/plan/ideas.ts` | Чистая логика заметок, без React |
| `src/lib/storage/resume.ts` | Куда ведёт `Continue` |
| `src/components/IdeasScreen/` | Экран |
| `src/components/TextField/` | Растущее поле из Question: общее для Question, Ideas и Plan |
| `src/components/EssayLine/`, `WriteScreen/`, `QuestionScreen/`, `HelpPanel/` | Правки |

```ts
IdeaPromptGroup = { id: "personal" | "perspectives"; title; intro; prompts: { id; label; example }[] }
```

`id` вопросов постоянные и не повторяются между группами: это ключи `draft.ideaNotes`. Проверить тестом. `src/types/draft.ts` не менять.

## Логика заметок

В черновике нет поля «куда отправлена». Это видно по плану: заметка отправлена в Body 1, если в `plan.body[0].ideas` есть строка с её текстом.

```ts
type BodyIndex = 0 | 1;
ideaLines(text: string): string[];                             // непустые строки, без пробелов по краям
noteTarget(draft, noteId): BodyIndex | null;
setNote(draft, noteId, value): Draft;
sendNote(draft, noteId, target: BodyIndex | null): Draft;      // null – убрать из плана
```

- Перед сравнением и отправкой пробелы и переносы внутри заметки сжимаются в один пробел: одна заметка – одна строка. Сам `ideaNotes` хранит текст как набран.
- `sendNote` добавляет строку в конец. Заметка бывает только в одном абзаце: отправил в другой – из прежнего убрать.
- `setNote` у отправленной заметки меняет и её строку в плане, на том же месте. Заметка стала пустой – строка удаляется.
- Остальные строки плана не трогать: ученик мог написать их сам в Plan.
- Пустая заметка никуда не отправляется. Ничего не изменилось – вернуть тот же объект `draft`, иначе автосохранение запишет пустой черновик.

| Было | Действие | Стало |
|---|---|---|
| заметка `Cheap`, Body 1 пуст | `sendNote(…, 0)` | Body 1: `Cheap` |
| Body 1: `Cheap`, `Fair` | `setNote(…, "Cheaper")` | Body 1: `Cheaper`, `Fair` |
| Body 1: `Cheap`, Body 2: `Safe` | `sendNote(…, 1)` | Body 1 пуст, Body 2: `Safe`, `Cheap` |
| Body 1: `Cheap` | `sendNote(…, null)` | Body 1 пуст, заметка на месте |
| заметка `It is\ncheap` | `sendNote(…, 0)` | Body 1: `It is cheap` |
| в Plan строку исправили на `Very cheap` | – | заметка снова считается не отправленной |

## Экран

Одна колонка до 64 знаков, панели справа нет. Часы – как в Question: только если таймер идёт.

1. `h1` – полный вопрос.
2. `h2` `Generate ideas` и текст учителя: `No ideas yet? Do not wait for a perfect one. Answer these small questions in short notes, then send your best ideas to a paragraph.`
3. Поле `What is the idea in this question?`, `placeholder` `For example: free education`. Черновик: `ideaNotes.idea`. Кнопок отправки у него нет: к этой идее относится слово `it` в вопросах ниже.
4. Две группы, каждая – `<details>`: в `summary` название (`h3`), внутри `intro`, пример и поля.
5. `SaveStatus` (`item="ideas"`, копируются все заметки с вопросами) и чёрная `Next: Plan`. Пока экрана нет – `Plan is not ready yet.` и ссылка `Go to Write`.

**Какая группа открыта.** Обычно `Start with yourself`. У вопросов типа `problem-solution` – `Look from five perspectives`: `Why would I want this?` не подходит к росту преступности. Группа с заметками открыта всегда. Порядок групп не меняется. Считать один раз после чтения черновика, дальше решает ученик.

**Пример.** В каждой группе один `<details>` `See an example: free education`, закрыт. Внутри вопросы группы с ответами учителя на `--panel`.

**Поле.** `label` – вопрос, `textarea` от двух строк, шрифт эссе. Под ним две кнопки `Body 1` и `Body 2`:

- `aria-pressed`, полное имя для диктора: `Send to Body 1: How does it benefit me?`
- Не нажата – рамка `--edge`. Нажата – фон `--body1` / `--body2` и текст `In Body 1`. Повторное нажатие убирает из плана.
- Отправленная заметка: фон поля того же цвета маркера, текст `--ink`. Проводится слева направо 180 мс, при `prefers-reduced-motion` сразу.
- Заметка пустая: фокус в поле, под кнопками `Write an idea first.` (`role="status"`). Пропадает, когда ученик начал писать.
- Кнопки не прыгают при смене текста: ширина одна и та же. Высота от 44 px.

## Линия эссе

`EssayLine` сейчас знает только про Write. Сделать общей для всех шагов:

```ts
type LinePart = {
  slot: ParagraphSlot; label: string;
  size: number;        // доля ширины
  fill: number;        // 0…1
  detail: string;      // для диктора: "184 words", "2 ideas"
  badge?: string;      // видно рядом с подписью: "2"
};
type Props = { parts: LinePart[]; total: string; current?: number; jump?: (index: number) => void };
```

- В Write ничего не меняется ни внешне, ни в поведении.
- В Ideas: ширины по умолчанию (40/85/85/40), `fill` 0, `badge` у Body 1 и Body 2 – число строк в `plan.body[n].ideas`, включая 0. Справа `3 ideas`, `1 idea`.
- На телефоне в Ideas над полосой: слева `Body 1: 2` и `Body 2: 1` на своих маркерах, справа всего. Текущего абзаца нет.
- Нет `jump` – отрезки не кнопки, а текст. Нажимать на них станет можно в 010.

## Продолжить

`getResume` возвращает ещё `step`: есть слова в эссе – `write`; нет, но есть непустая заметка – `ideas`; иначе `question`. `getResumeHref` строит адрес из `step`.

## Не делать

Plan, Check, перетаскивание, свои вопросы, подсказки по теме (`topic.ideas` уже есть в Read), оценку идей.

## Готово, когда

- [ ] Тесты Vitest: все строки таблицы выше; `getIdeaPrompts` (2 группы, 7 и 5 вопросов, `id` не повторяются); `getResume` для трёх шагов; `stepHref`.
- [ ] `npm run check` проходит.
- [ ] Путь: Question → Ideas → заполнил три заметки → две отправил в Body 1, одну в Body 2 → перезагрузил: цвета, числа на линии и текст на месте.
- [ ] Исправил отправленную заметку: цвет и число остались. Перенёс в Body 2: число в Body 1 уменьшилось.
- [ ] `crime-2` открывается с пятью сторонами, `crime-1` – с личными вопросами.
- [ ] После замены `EssayLine` и общего поля перепроверены Write и Question: 390 и 1440, обе темы.
- [ ] Весь экран с клавиатуры. 320, 390, 768, 1100, 1440 px, обе темы, 200%, горизонтальной прокрутки нет.
- [ ] Снимки в `docs/design/screens/009/`: 390 и 1440 в обеих темах с отправленными заметками, пустая заметка с `Write an idea first.` на 390.
- [ ] PR и отчёт `009-ideas.report.md`.
