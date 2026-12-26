# 025. Task 1, половина 2: Write, Check, результат, учитель, ИИ

Исполнитель: Sonnet. Проверяет: Claude. Ветка `claude/task1`, после [024](024-task1-start.md).

## Write

- Цель `/ 150`, время 20 минут, подписи абзацев Introduction, Overview, Details 1, Details 2. Подсказка после длинного первого абзаца: `Press Enter to start the overview.`
- Рисунок рядом с текстом: на компьютере – над панелью подсказок или вместо вопроса, виден при письме; на телефоне – третья кнопка внизу, `Chart` (`Table`, `Maps`, `Diagram` по виду), в той же выезжающей панели, что Plan и Phrases. Поле и каретка ведут себя как сейчас.
- `Put my plan in the essay` ставит абзацы в порядке Task 1.

## Check

- Те же анализ и список ошибок, цель 150.
- Три проверки Task 1 без ИИ (`src/lib/essay/task1.ts`, `yes / no` и диапазон, если нашлось):
  - `Overview`: есть абзац не первый, который начинается или содержит `overall`, `in general`, `it is clear`, `the most noticeable`. Нет: `Add an overview after the introduction. Start with: Overall, …`
  - `Numbers`: есть числа (для карты и процесса не показывать). Нет: `Use exact numbers from the chart in your details.`
  - `No opinion`: нет `I think`, `in my opinion`, `I believe`, `in my view`, `people should`. Есть: показать место и `Describe only what you see. Do not give your opinion or reasons.`
  - Это подсказки, а не оценка. Не говорить, что текст правильный.
- Отчёт для копирования: `Task 1`, подписи полей Task 1.

## Результат

- Пример для Task 1 – `content/task1/sample-review.json`, подписан как пример. `sampleSource` выбирает по заданию.
- Критерий `task` называется `Task achievement`, пояснение: `Do you describe the main features and use correct numbers?` Строка об оценке говорит `Task 1`.
- Рисунок доступен и здесь (складной).

## ИИ (включён так же, как в 023)

`src/server/prompts/review-task1.ts` уже написан Claude, текст не менять. `src/server/review/visual-text.ts`: рисунок обычным текстом (таблица через `|`, шаги по номерам, карта списком `label: position`, где position – `north-west` и т. п. по центру предмета), чтобы ИИ сверил числа. `aiSource` берёт промпт по заданию. Лимит общий.

## Учитель

- В работах ученика Task 1 видны: имя задания с пометкой `Task 1`, рисунок, подписи полей Task 1, порядок абзацев Task 1.
- `Topics` не меняется: редактора Task 1 пока нет. На странице одна строка `Task 1 charts cannot be edited here yet.`
- Копия и восстановление работают без изменений – проверить с работой Task 1.

## Проверка

- Тесты на всё новое, в том числе слова проверок в начале и середине предложения, `overall` в первом абзаце не считается, `visual-text` для каждого вида.
- Типы, тесты, сборка; промпта нет в `.next/static`.
- Браузер: весь путь Task 1 на 390 от вкладки до результата, затем учитель видит работу; клавиатура на телефоне не закрывает строку при открытом рисунке; Task 2 от Read до результата без изменений; 320–1280, обе темы.
- Снимки `docs/design/screens/025/`, отчёт `025-task1-write.report.md`. Не коммитить.

## Осталось от 024

- Write: до загрузки работы часы Task 1 показывают 40:00, должно быть 20:00.
- `getOutline`, `activeSlot`, `planText`, `planProgress` уже принимают задание, по умолчанию Task 2. Найди все вызовы: для Task 1 нигде не должен сработать вариант по умолчанию. Если проще, сделай аргумент обязательным.
- Учитель видит работу Task 1 как `This question was removed.`
- Ссылки `Plan` (32px) и `Write` (41px) в шапке на 1280 уже 44px: дай им минимальную ширину, ряд не должен ломаться.
