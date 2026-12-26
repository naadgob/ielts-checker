# 015. Отправка и экран результата

Исполнитель: Astra, после 014. Ветка: `astra/result` от ветки 014, PR в неё же.

## Цель

Ученик нажимает кнопку в Check, видит балл, понимает, почему он такой, и знает, что исправить первым. Пока это пример, и это видно сразу.

Формат и тексты ошибок: [review-format.md](../review-format.md). Вид: [дизайн-код](../design/design-code.md), «Устройство шага» и «Уровни текста». Расходится с задачей – верна задача.

## Файлы

| Файл | Что |
|---|---|
| `src/app/practice/[questionId]/result/page.tsx` | Страница, неизвестный вопрос – `notFound()` |
| `src/components/ResultScreen/` | Экран |
| `src/components/EssayIssues/` | Эссе с номерами, вынести из `CheckScreen` |
| `src/components/CheckScreen/` | Кнопка отправки |
| `src/lib/review/criteria.ts` | Названия и пояснения критериев из формата |

Седьмого шага нет: в шапке открыт `Check`. `src/lib/steps.ts` не менять, адрес результата собрать рядом с экраном.

## Check: отправка

Раздел `Get your band score` ставим сразу после эссе, перед `Sentence structures`.

- Текст: `See an estimated band and what to improve first.` Ниже: `Real checks are not ready yet. You will see an example.`
- Чёрная кнопка `Get my band score`. Кнопка `Copy my plan and essay` становится обычной, с рамкой: чёрная на экране одна.
- Нажал: черновик сохранён (`flush`), кнопка выключена, рядом `Reading your essay…` с `role="status"`. Второе нажатие второго запроса не шлёт.
- Получилось: `saveReview`, переход на `/practice/[questionId]/result`.
- Не получилось: текст ошибки из формата с `role="alert"`, кнопка снова работает.
- Не сохранилось в браузере: `Your browser could not save the result. Free some space and try again.` Перехода нет.
- Ушёл со страницы – запрос отменён, перехода потом нет.
- Есть прошлый результат: под кнопкой ссылка `See my last result`.

## Экран результата

Сверху вниз, одной колонкой до 64 знаков. От 1100 px справа панель 320 px, как в Check. Линии эссе в шапке нет.

1. **`StepIntro`**, `h1` `Your result`. Для примера текст `This is an example. It is not about your essay.` Для `source: "ai"` текста нет.
2. **Балл.** Подпись `Estimated band`, под ней число: 48/54 на компьютере, 36/42 на телефоне, 700, всегда с одним знаком после точки: `6.0`, `6.5`. Ниже подпись `This is an estimate for Task 2, not an official IELTS score.` Чёрным, без цвета, круга и шкалы. Для диктора: `Estimated band 6.5`.
3. **`Improve this first`**, `h2`, и `next`.
4. **`QuestionPanel`** с `review.question`, свёрнут.
5. **`Your four criteria`**, `h2`. Четыре блока через линию, все открыты:
   - `h3` с названием, справа `Band 6` (целое, без точки). Под ним пояснение.
   - `Good` и `Improve`, 16/600, под каждым текст. `null` – строки нет.
   - Есть `at` – под текстом кнопка-ссылка с цитатой: `“This essay will discuss both views.”`. Длиннее 60 знаков – обрезать по слову и поставить `…`. Нажал – страница прокручена к месту, оно подчёркнуто чёрной линией 2 px, фокус на абзаце. Подчёркнуто одно место за раз.
6. **`Your essay`**, `h2`, для примера `Example essay`. Абзацы с подписями и номерами исправлений, как в Check. Над текстом `5 corrections. Press a number in the text.` и `Show the first`. Одно – `1 correction.` Нет – `No mistakes to correct.`
7. Внизу чёрная ссылка `Improve my essay` → Write и обычная `Back to Check`.

Эссе ученика изменилось после проверки (`source: "ai"` и `draft.essay !== review.essay`) – под баллом строка `You changed your essay after this check.`

Результата нет: `You have no result yet. Go to Check to get your band score.` и чёрная ссылка `Go to Check`. Пока читаем браузер, эту строку не показывать.

### Исправление

Панель, прокрутка, фокус, `Previous`, `Next`, `Close`, `Escape` – как замечание в Check.

`2 of 5` · название критерия · было: `many informations` · стало: `a lot of information` · `why`.

«Было» и «стало» подписать словами `You wrote` и `Better`, не только цветом. Ссылка `Fix it in Write` (`?at=…&to=…`) есть только у `source: "ai"`, пока эссе не изменилось: у примера исправлять нечего.

### Общий код

`EssayIssues` рисует абзацы, номера и нажатие и для Check, и для результата. `splitEssay` принимает `TextIssue[]`: исправление → `{ start, end, rule: criterion, message: why }`. Правила анализа не менять. Check должен остаться таким же до пикселя, кроме нового раздела.

## Не делать

ИИ, лимиты, историю результатов, графики, сравнение с прошлым разом, цвет балла, поздравления, балл в тексте для учителя.

## Готово, когда

- [ ] `npm run check` проходит. Тесты: обрезка цитаты, формат балла (`6` → `6.0`), все критерии с названием и пояснением.
- [ ] Путь в браузере: эссе на 25 слов → Check → `Get my band score` → результат 6.5 и строка про пример → перезагрузка, результат на месте → `Improve my essay`, эссе ученика не изменилось.
- [ ] Эссе на 10 слов – `Write at least 20 words first.` Сеть выключена – текст ошибки, кнопка снова работает. Двойное нажатие – один запрос.
- [ ] Результат с `source: "ai"`, вставленный вручную в `localStorage`: нет строки про пример, `Fix it in Write` выделяет слова, после правки появляется `You changed your essay after this check.` и ссылка пропадает.
- [ ] Все цитаты критериев ведут к своему месту.
- [ ] Check перепроверен после выноса кода: номера, панель, `Fix it in Write`, копирование.
- [ ] Весь экран с клавиатуры. 320, 390, 768, 1100, 1440 px, обе темы, 200%, горизонтальной прокрутки нет.
- [ ] Снимки в `docs/design/screens/015/`: результат на 390 и 1440 в обеих темах, открытое исправление на 390, раздел в Check на 390.
- [ ] PR и отчёт `015-result-screen.report.md` с идеями по итогам этапа 2 по правилам [ideas.md](../ideas.md) или `Идей нет`.
