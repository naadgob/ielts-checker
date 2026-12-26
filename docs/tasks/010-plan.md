# 010. Экран Plan и план ученика в Write

Исполнитель: Astra, после 009. Ветка: `astra/plan` от ветки 009, PR в неё же.

## Цель

1. Ученик превращает идеи в план из четырёх абзацев. У каждого абзаца одна задача, и она подходит к типу вопроса.
2. Write показывает план ученика вместо образца и умеет вставить его в эссе.

Внешний вид: [дизайн-код](../design/design-code.md). Расходится с задачей – верна задача.

## Адрес

`/practice/[questionId]/plan`, неизвестный – `notFound()`. В `stepHref` добавить `plan`. `Next: Plan` в Ideas становится ссылкой, `Plan is not ready yet.` и `Go to Write` оттуда удалить.

## Файлы

| Файл | Что |
|---|---|
| `src/lib/plan/roles.ts` | Подписи и подсказки по таблице ниже, `focusSentence` |
| `src/lib/plan/text.ts` | `planProgress`, `planText` |
| `src/components/PlanScreen/`, `src/app/practice/[questionId]/plan/page.tsx` | Экран |
| `src/components/HelpPanel/`, `WriteScreen/`, `src/app/practice/[questionId]/write/page.tsx` | План ученика в Write |
| `src/components/IdeasScreen/`, `src/lib/storage/resume.ts` | Правки |

`src/types`, `content/` не менять. Набор ролей берётся из `paragraphRoles[question.type]`.

## Задача абзаца

Вопрос над кнопками:

| Тип вопроса | Надпись |
|---|---|
| `opinion`, `advantages`, `development` | `Which side is it on?` |
| `discussion` | `Which view is it about?` |
| `problem-solution` | `What is this paragraph about: causes, problems or solutions?` |
| `two-part` | `Which question does it answer?` |

| Роль | Кнопка | В предложении-напоминании | `placeholder` у Topic sentence |
|---|---|---|---|
| `agree` | `Agree` | `reasons to agree` | `One reason why I agree is that …` |
| `disagree` | `Disagree` | `reasons to disagree` | `One reason why I disagree is that …` |
| `view-1` | `First view` | `the first view` | `Some people believe that …` |
| `view-2` | `Second view` | `the second view` | `Others argue that …` |
| `own-view` | `My own view` | `my own view` | `In my opinion, …` |
| `advantages` | `Advantages` | `the advantages` | `One advantage of … is that …` |
| `disadvantages` | `Disadvantages` | `the disadvantages` | `One disadvantage of … is that …` |
| `positive` | `Positive` | `the positive side` | `One positive effect of … is that …` |
| `negative` | `Negative` | `the negative side` | `One negative effect of … is that …` |
| `causes` | `Causes` | `the causes` | `One cause of … is that …` |
| `problems` | `Problems` | `the problems` | `One problem is that …` |
| `solutions` | `Solutions` | `the solutions` | `One way to solve this is to …` |
| `answer-1` | `First question` | `the first question` | `One answer is that …` |
| `answer-2` | `Second question` | `the second question` | `One answer is that …` |
| не выбрана | – | – | `One important point is that …` |

`focusSentence(role, about)`:

| Роль | `about` | Текст |
|---|---|---|
| `positive` | `wearing Western style` | `This paragraph is only about the positive side: wearing Western style.` |
| `causes` | пусто | `This paragraph is only about the causes.` |
| нет | `free time` | `This paragraph is only about free time.` |
| нет | пусто | `Choose what this paragraph is about.` |

Точка, `!` или `?` в конце `about` не удваивается. Одинаковая роль в обоих абзацах разрешена. Замечаний о ней не показываем.

## Экран

Одна колонка до 64 знаков, часы как в Question.

1. `h1` – полный вопрос.
2. `h2` `Plan your essay`. Текст: `Each body paragraph has one job.` Для `opinion`, `advantages` и `development` продолжение: `If it is about the positive side, everything in it stays on the positive side.`
3. Четыре блока в порядке линии. Заголовок `h3`: `Introduction`, `Body 1`, `Body 2`, `Conclusion`. Body 1 и Body 2 на своих маркерах, остальные на `--panel`.
4. Перед Body 1 `<details>` `See a model body paragraph`: `topic.modelParagraph` четырьмя подписанными частями. Закрыт.
5. `SaveStatus` (`item="plan"`) и чёрная ссылка `Next: Write`.

| Блок | Поле | Подсказка | `placeholder` | Черновик |
|---|---|---|---|---|
| Introduction | `Say the question in your own words` | – | `These days, …` | `introduction.paraphrase` |
| | `Give your position` | – | `In my view, …` | `introduction.position` |
| Body | `What is this paragraph about?` | – | `For example: wearing Western style` | `about` |
| | надпись из таблицы, радиокнопки | – | – | `role` |
| | `Ideas for this paragraph` | `Choose one or two. Delete any idea that belongs to the other paragraph.` | `Your notes from the Ideas step appear here` | `ideas` |
| | предложение-напоминание | | | |
| | `Topic sentence` | – | по роли | `topicSentence` |
| | `Explain` | – | `This is because …` | `explanation` |
| | `Example` | – | `For example, …` | `example` |
| | `Link back` | – | `Therefore, …` | `link` |
| Conclusion | `Your main ideas` | `Repeat them briefly in different words. Add nothing new.` | `In conclusion, …` | `summary` |
| | `Your answer to the question` | `It must match your position in the introduction.` | `Overall, …` | `answer` |

- Радиокнопки – `fieldset` и настоящие `input type="radio"`, на вид кнопки с рамкой от 44 px. Выбранная чёрная: `--ink` с текстом `--page`. Снять выбор можно кнопкой `Clear`, она видна, когда выбрано.
- `position` во вступлении пустая, а в Question позиция есть: под полем `From Question: <позиция>` и кнопка `Use it`. Нажал – текст в поле, строка пропала. Сама не подставляется.
- `ideas` пустые: под полем ссылка `Get ideas` в Ideas.
- Чужая роль в черновике (учитель сменил тип вопроса): ни одна кнопка не выбрана, данные не стирать.

### Телефон, до 699 px

- Открыт один блок. Заголовок – кнопка с `aria-expanded`, открыл один – остальные закрылись. После открытия заголовок виден под шапкой.
- Под закрытым заголовком одна строка: `topicSentence`, иначе `about`; для вступления `paraphrase`, для заключения `summary`. Пусто – `Not planned yet`. Длинное обрезать многоточием.
- Сначала открыт первый блок, где заполнено не всё. От 700 px все блоки открыты всегда.

## Линия эссе

- `planProgress(plan)` – доля заполненных полей по абзацам: вступление и заключение из 2, Body из 4 (`topicSentence`, `explanation`, `example`, `link`). `about`, `role` и `ideas` не считаются. Пробелы – пусто.
- `fill` = доля. Справа `2 of 4 planned`: абзацы, заполненные целиком. Для диктора `Body 1, 3 of 4 parts`.
- Текущий – блок с фокусом. Нажатие ведёт к блоку: открыть, прокрутить под шапку, фокус на заголовок.
- В Ideas отрезки становятся ссылками на `/plan#intro`, `#body-1`, `#body-2`, `#conclusion`. Plan с таким адресом открывает нужный блок.

## Write

### Панель

- `Sample plan` → `Your plan`. Образец (`sample.ideas`, `sample.model`) из Write убрать совсем: чужой план рядом с эссе путает.
- Intro: `Paraphrase`, `Your position` (из плана, пусто – из Question). Body: предложение-напоминание, `Your ideas` списком, `Topic sentence`, `Explain`, `Example`, `Link back`. Conclusion: `Summary`, `Your answer`.
- Поле пустое – `Not planned yet`. Пуст весь план и нет позиции – одна строка `No plan yet. Make one in Plan.`, `Plan` – ссылка с `flush`.

### Put my plan in the essay

Кнопка с рамкой в панели `Plan`, под планом. Видна, если `planText` не пустой.

`planText(plan)` → `{ text: string; missing: ("body-1" | "body-2" | "intro" | "conclusion")[] }`

- Поля одного абзаца соединяются пробелом, абзацы – одним `\n`. Переносы внутри поля превращаются в пробел: иначе Body 1 распадётся на два абзаца.
- Абзац без текста пропускается и попадает в `missing`.

По нажатию:

- Эссе пустое – текст вставляется. Не пустое – добавляется в конец с новой строки, написанное не трогаем.
- План уже целиком есть в эссе – ничего не вставлять, `Your plan is already in the essay.`
- На телефоне панель закрывается. Клавиатура сама не открывается.
- Сообщение на месте подсказки под линией: `Your plan is in the essay. Now improve and connect the sentences.` и кнопка `Undo`. Есть пропуски – перед `Now`: `Not planned yet: Body 1.`
- `Undo` возвращает прежний текст. Сообщение и `Undo` исчезают после первой правки эссе.
- Важность на этом месте: ошибка сохранения, затем это сообщение, затем подсказка про Enter.

## Продолжить

В `getResume` добавить `plan` между `write` и `ideas`: заполнено хотя бы одно поле плана, кроме `body[n].ideas`.

## Не делать

Check, третий Body, проверку плана, балл, автоматическое заполнение полей.

## Готово, когда

- [ ] Тесты Vitest: `focusSentence` (таблица, знак в конце); для каждой роли из `paragraphRoles` есть подписи; `planProgress` (пусто, часть, пробелы, всё); `planText` (всё, без Body 1, перенос внутри поля, пусто) и `getOutline(planText(…).text)` даёт 4 абзаца на полном плане; `getResume` с планом.
- [ ] `npm run check` проходит.
- [ ] Путь: Ideas → отправил две идеи → Plan: идеи на месте → заполнил → Write: в панели свой план у каждого абзаца → вставил → `Undo` → вставил снова → перезагрузил, текст на месте.
- [ ] План виден на вопросах всех шести типов: `crime-1`, `crime-2`, `education-1`, `education-2`, `fashion-1`, `celebrities-1`.
- [ ] Удалил идею в Plan, вернулся в Ideas: заметка не окрашена, текст цел.
- [ ] Эссе из двух абзацев и вставка плана: прежние абзацы не изменились.
- [ ] Write работает как раньше: абзацы, прокрутка к курсору, панель ([005](005-write-fixes.md)).
- [ ] Весь экран с клавиатуры. 320, 390, 768, 1100, 1440 px, обе темы, 200%, горизонтальной прокрутки нет.
- [ ] Снимки в `docs/design/screens/010/`: Plan 390 и 1440 в обеих темах, `crime-2` с выбранной ролью, панель Write на 390 и 1440, сообщение после вставки на 390.
- [ ] PR и отчёт `010-plan.report.md`.
