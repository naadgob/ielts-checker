# 030. Правки по обзору UX

Исполнитель: Astra (GPT). Проверяет Claude. Ветка `astra/review-fixes`, отдельная копия от свежего `main`.
**Начинать, когда 029 принята и слита в `main`:** список и профиль ученика общие. Просил пользователь 2026-12-27.

## Зачем

Обзор нашёл места, где интерфейс говорит неправду или даёт потерять текст. Пример: учитель нажал `Remove`, и заполненная часть статьи пропала из формы.

Базу, `src/types` и пакеты не меняем. Новых экранов нет.

## Редактор учителя

**1. Правка вопроса, по которому есть работы.** `TopicEditor.tsx`
- Под полем `Question` подсказка (`hint`), если `use[question.id]` больше нуля: `3 students have work on this question. Fix typos only. For a different question, press Add question.` Для одного: `1 student has work …`.
- Сохранение не запрещаем. Копия вопроса вместе с работой появится в [031](031-submit-work.md).

**2. Удаление заполненной строки.** `Rows` в `Fields.tsx`
- В строке есть текст – сначала вопрос на месте, готовый `Question`: `This part and its text will go away.` Слово берётся из `name`: part, word, idea, group, phrase, question.
- «Есть текст» – хотя бы одна непустая после `trim` строка на любой глубине. `id` и `type` не считаются. Проверка – отдельная чистая функция в `src/lib/content/form.ts`.
- Пустая строка удаляется сразу. Если у вопроса есть работы учеников, остаётся нынешний текст из `ask`.

**3. Последняя строка.** `Rows`, `TopicEditor.tsx`, `ArticleEditor.tsx`
- Сейчас без вопросов ошибка указывает на поле `questions.0.prompt`, которого нет. То же со статьёй: `sections.0.heading`.
- В `Questions` и `Text` после удаления последней строки остаётся одна пустая. В остальных списках можно удалить всё, как сейчас.

**4. `Undo all my changes`.** `Editor.tsx`, `src/server/content.ts`
- У своей темы или статьи учителя кнопки нет никогда: `undoChanges` работает только для встроенных.
- `editorEntry` отдаёт `fromFile`, он входит в `Entry` (его собирают страницы темы и статьи). После сохранения `changed` включается только при `fromFile`.

## Экраны ученика

**5. Состояние сохранения.** `useDraft.ts`, `SaveStatus.tsx`
- Пока правка не записана в браузер, видно `Saving…`, потом `Saved`. Сейчас `useDraft` отбрасывает статус `saving`.
- Место под строку занято всегда: при наборе ничего не прыгает. Экранному диктору эти смены не объявлять. Тексты `Saved on this device…` и ошибка прежние.
- Слова `Synced` не вводим: ученику хватает `Saved` и предупреждения, когда нет сети.

**6. Таймер после нуля.** `StepHeader.tsx`, `src/lib/storage/timer.ts`
- На нуле кнопка активна: `00:00 Restart`, подпись для диктора `Restart timer`. Нажал – полное время задания, отсчёт пошёл.
- `Time is up. You can keep writing.` исчезает. Эссе не меняется. До нуля всё как сейчас.

**7. Кнопка балла.** `CheckScreen.tsx`
- ИИ выключен (`ai === false`): `See an example result`. Включён: `Get my band score`.

**8. Блок про учителя.** `CheckScreen.tsx`
- Заголовок: `Your teacher can see your work`.
- Текст: `Your work is sent when you are online. You can also copy it and paste it into a message.` Кнопка копирования прежняя.

**9. Повторы.** `CheckScreen.tsx`
- Ничего не найдено: `No repeated words found. Common words, such as “people”, are not counted.`
- `src/lib/essay/index.ts` не менять: на нём стоит профиль 029.

**10. Overview в Task 1.** `src/lib/essay/task1.ts`, только текст `hint`
- `We did not find an overview. If you have one, start it with: Overall, …`

## Список учеников

**11. Поиск.** `Students.tsx`
- Поле `Find a student` над списком, когда учеников вместе с `Former students` 8 и больше. Фильтр сразу при наборе, по части имени, без учёта регистра и крайних пробелов.
- Ищет в обоих списках. Совпадение в `Former students` раскрывает этот блок. Нет совпадений: `No student with this name.`
- После добавления ученика поиск очищается, чтобы новый был виден. Порядок из 029 не меняется.

**12. Одинаковые имена.** `Students.tsx`
- Имя уже есть, включая `Former students` (без регистра и крайних пробелов): вопрос на месте `Anna is already on the list. Add another Anna?`, кнопки `Add anyway` и `Cancel`. Имя в поле остаётся.
- Для бывшего ученика: `Anna is in Former students. Restore Anna there, or add a new one?`, кнопки те же.
- Добавить можно: тёзки бывают. На сервере запрета нет.

**13. Изменить имя.** `src/server/students.ts`, `src/app/teacher/actions.ts`, профиль из 029
- В профиле ученика действие `Edit name`: поле на месте, `Save` и `Cancel`. В строку списка не добавлять, там уже три кнопки.
- `renameStudent(db, id, name): Promise<Student | null>` и `renameStudentAction(id, name): Promise<ActionResult>`. Проверка имени – `parseName`, доступ – `requireTeacher()`. Ссылка и сеансы ученика не меняются.
- После сохранения новое имя видно в профиле и в списке без ручной перезагрузки.

## Не делаем

- Карточку `Continue your essay` по вкладкам: она ведёт к последней работе, это задумано.
- `Preview` темы и новые правила грамматики.
- Историю версий для ученика: отложена в [ideas.md](../ideas.md).
- Сдачу работ и попытки: это 031.

## Готово, когда

- [ ] Тесты: заполненная строка (вложенный текст, пробелы, только `type`); `fromFile` у встроенной и своей темы; перезапуск таймера для Task 1 и Task 2; `renameStudent` (пробелы, пустое, 61 символ, чужой id), имя меняется, а код и сеанс нет; гость и ученик не могут переименовать.
- [ ] `npm run typecheck`, `npm test`, `npm run build` проходят, по очереди: памяти мало.
- [ ] Браузер на своей временной базе, 390 и 1280, обе темы: каждый из 13 пунктов. Отдельно: набор в Write без прыжков, удаление последнего вопроса и `Save`, 25 учеников с поиском. На 320 нет прокрутки вбок.
- [ ] Живая база и настоящий API не тронуты.
- [ ] Отчёт `030-review-fixes.report.md`: по каждому пункту что сделано и как проверено. PR в `main`, сливает Claude.

Дальше: проверить 030 – Claude, затем 031 – Astra.
