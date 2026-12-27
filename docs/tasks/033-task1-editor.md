# 033. Учитель сам ведёт задания Task 1

Исполнитель: Sonnet. Проверяет: Claude. Ветка `claude/task1-editor`, worktree `ielts-task1-editor`.

## Цель

Учитель добавляет задание Task 1: загружает картинку (график, схему, карту), пишет текст задания, сохраняет. Ученик сразу проходит с ним все шесть шагов. Готовые 10 заданий можно править, скрывать и возвращать.

## Решения

- Картинка, а не конструктор графиков: у учителя уже есть картинки и скриншоты. Рисовать график по числам на сайте пока нельзя.
- Картинки лежат в той же базе Neon, в своей таблице. Новый сервис не нужен, и они попадают в копию базы. Браузер перед отправкой уменьшает картинку, поэтому 1 ГБ хватает на тысячи.
- Фразы, вопросы шага Details и подсказки сайт выбирает сам по типу задания (`kind`), как сейчас.
- Числа с картинки учитель вписывает по желанию. Ученик открывает их под картинкой, как `Show the numbers` у готовых заданий. ИИ, когда его включат, получает и саму картинку, и эти числа.
- Правки кладём поверх файлов, как у тем ([022](022-topic-editor.md)): `content_items` с `kind = 'task'`.

## Типы (`src/types/content.ts`)

- `visualSchema`: новый вариант
  `{ type: "picture", title: string (trim, может быть пустым), picture: uuid, width: int 1..4000, height: int 1..4000, numbers?: text }`.
- `task1Schema.example` – необязательный. Экран Question без него не показывает `Show example`, как в Task 2.
- `Task1.id` остаётся `^task1(-[a-z0-9]+)+$`, не длиннее 80.

## Сервер

- Миграция 7 (старые не менять): `pictures (id uuid primary key default gen_random_uuid(), type text not null, bytes bytea not null, created_at timestamptz not null)`.
- `src/server/pictures.ts`: `addPicture(db, bytes, now?)`, `findPicture(db, id)`, `missingPictures(db, ids)`.
  - Тип определяем по первым байтам: PNG, JPEG, WebP. Другое (SVG, HTML, GIF) – отказ. Присланному `Content-Type` не верим.
  - Предел 2 МБ.
  - При добавлении удаляем картинки старше 2 дней, на которые не ссылается ни `content_items`, ни `content_history`.
- `POST /teacher/pictures` (route handler): `isTeacher()` → 401, `isSameOrigin()` → 403, оба до чтения тела; размер считаем при чтении, как в `/api/sync` → 413; не картинка → 415; ответ `{ id }`.
- `GET /pictures/<id>`: ученик или учитель, иначе 401; не uuid или нет такой – 404. Заголовки: свой `Content-Type`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, `Cache-Control: private, max-age=31536000, immutable`, `X-Robots-Tag: noindex`.
- `src/server/content.ts`: `Kind` дополняется `"task"`; `getContent()` отдаёт и `tasks`; `loadTask(id, withHidden = false)`; `saveTask()` по образцу `saveTopic()`. Новый `id`: `task1-` + slug названия + 4 знака, весь не длиннее 80. Если картинки из формы нет в базе – ошибка у поля картинки, не сохраняем.
- Все места, где задания Task 1 берутся через `getTask()/getTasks()`, переходят на базу: `page.tsx`, `essays`, шесть шагов, `/api/review`, `submissions.ts`, `student-profile.ts`, обе страницы работ ученика. Ученику скрытые задания не отдаём, учителю в работах – отдаём. `getTask()/getTasks()` остаются для файлов, тестов и образца результата (`sampleChart`).
- `/teacher/backup` и `scripts/restore.mjs`: `pictures: [{ id, type, createdAt, data }]`, `data` – base64. Старая копия без `pictures` восстанавливается. Каждая картинка в потоке копии – отдельный кусок.
- ИИ: `ReviewSource.run` получает `pictures?: { type, data }[]`; `ai.ts` кладёт их блоками `image` (base64) перед текстом. Без картинок запрос не меняется ни на байт. `visualText()` для `picture`: заголовок, тип и числа; без чисел – `The numbers were not typed in. Read them from the attached picture.` Промпт (`src/server/prompts`) правит Claude, не Sonnet.

## Форма (`src/lib/content/form.ts`)

`TaskForm`: `name`, `kind`, `prompt`, `pictures: { picture, width, height, title, numbers }[]` (width и height – числа), `example: { subject, keyIssue, position }`.

- `taskToForm`, `cleanTask`, `checkTask`, `blankTask` – как у темы.
- Если у исходного задания рисунки сайта, а картинок учитель не загрузил, `visuals` остаются прежними. Загрузил – картинки их заменяют. Убрал все картинки у задания из файла – возвращаются рисунки файла.
- Новому заданию нужны: название, тип, текст, хотя бы одна картинка. Не больше 3 картинок.
- Текст задания без стандартной концовки: сайт сам добавляет `Summarise the information … at least 150 words.` Если учитель вставил задание целиком, эту концовку (и `You should spend about 20 minutes on this task.` в начале) убираем в `cleanTask`, без разницы в пробелах, регистре и `summarise/summarize`, чтобы она не повторялась дважды.

## Что видит учитель

**`/teacher/topics`**: под шапкой вкладки `Task 2` и `Task 1` (готовый компонент `Tabs`). `?task=1` открывает вторую. Строку `Task 1 charts cannot be edited here yet.` убрать.

- `Task 2` – всё как сейчас.
- `Task 1` – чёрная кнопка `Add task`, список: название и тип (`kindNames`), ниже `Hidden` со своими скрытыми.

**`/teacher/tasks/new`** и **`/teacher/tasks/<id>`** – общий `Editor`, `kind = "task"`, ссылка назад `All tasks` ведёт на `/teacher/topics?task=1`. Разделы, первые два открыты:

1. `Task`: `Name for the list`; `Type` с подсказкой `Phrases and hints for students depend on the type.`; `Task text` с подсказкой `Only the first part, such as: The chart shows … The site adds “Summarise the information…” itself.`
2. `Picture`: кнопка `Choose a picture`, рядом `Or copy a picture and paste it here.` Вставка из буфера работает, когда фокус в этом разделе. После загрузки картинка видна сразу; `Change picture`, `Remove`. Под ней `Title above the picture (not needed)` и `Numbers in the picture (not needed)` с подсказкой `Students can open them under the picture. The AI check will use them too.` Кнопка `Add another picture`, пока их меньше 3. У готового задания без своих картинок: рисунок сайта и строка `This drawing was made for the site. Your picture will take its place.`
3. `Example of analysis`: три поля с названиями из `questionText`. Необязательно, все три или ни одного.

- Загрузка: `Uploading…`, ошибка у поля простыми словами (`This file is not a picture we can use. Choose a PNG, JPG or WebP file.`, `The picture could not be uploaded. Try again.`). Пока идёт загрузка, `Save` ждёт или понятно говорит об этом.
- Перед отправкой браузер рисует картинку на белом фоне, длинная сторона до 1600 px, WebP 0.9, а где его нет – JPEG 0.9. Маленькие не увеличиваем. Так же уходят данные о месте съёмки.
- Если по заданию есть работы (`questionUse`): `2 students have work on this task. Fix small mistakes only. For a different picture, add a new task.`
- Тексты кнопок и вопросов `Hide task`, `Restore task`, `Undo all my changes`, конфликт двух вкладок, конец входа – те же, что у темы.

## Что видит ученик

Картинка на месте рисунка во всех шагах, в панели Write и у учителя в работе. Белый фон и в тёмной теме. Ширина до 40rem, не шире своей настоящей. Нажатие открывает её целиком в новой вкладке, чтобы увеличить на телефоне (`Open the picture`, подпись видна). `alt` – заголовок, иначе тип и название задания. Пометку `Practice data. The numbers are made up.` у картинок учителя не показывать: это неправда про её материал.

## Правила

- Вид – `docs/design/design-code.md` и готовые компоненты. Новых пакетов нет. `src/lib/sync`, `src/types/sync.ts`, `content/` не менять.
- Каждое действие и путь сами проверяют вход и данные.
- Параллельно идёт работа над личным кабинетом ученика: в `src/app/essays`, `MyEssays`, `student-profile.ts`, `TopicList` меняй только строки, без которых нельзя.

## Проверка

- Тесты: загрузка (права, чужой origin, размер, SVG, подменённый тип), чтение картинки гостем, уборка лишних, `saveTask` (новое, правка, конфликт, нет картинки), скрытие, форма всех 10 файлов туда и обратно без потерь, срез концовки, копия и восстановление с картинкой байт в байт, запрос ИИ с картинкой и без неё.
- Типы, тесты, сборка проходят.
- Отчёт `033-task1-editor.report.md`: что сделано, отступления, что не проверено. Коммитить не нужно.
