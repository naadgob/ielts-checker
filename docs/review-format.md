# Формат результата проверки

Статус: **балл добавлен по решению пользователя 2026-12-26.** Код по нему: [014](tasks/014-review-module.md), [015](tasks/015-result-screen.md).
Тестовый пример: [sample-review.json](../content/task2/sample-review.json).

## Зачем

Одна форма результата для экрана, заглушки (этап 2) и ИИ (этап 5). Подключим ИИ – экран не меняется.

Ученик должен за минуту понять: **какой у него балл**, почему такой и что одно исправить первым.

## Что видит ученик

1. **Балл.** Общий за Task 2 и по каждому критерию.
2. **Главное.** Один самый полезный совет.
3. **Четыре критерия IELTS.** У каждого: балл, что хорошо и что поправить, со ссылкой на место в эссе.
4. **Исправления.** До 10 ошибок прямо в тексте: было, стало, почему.

```
Estimated band
6.5
This is an estimate for Task 2, not an official IELTS score.

Improve this first
Give your opinion in the introduction too.

Task response                                        Band 6
Do you answer the whole question? Is your position clear?
  Good      You discuss both views, and your conclusion gives a clear opinion.
  Improve   Your introduction does not say what you think.  “This essay will discuss…”

… Schools can give young people many informations ⁴ …
  4  many informations → a lot of information
     “Information” has no plural form.
```

## Балл

- По критерию – целое число от 1 до 9: в официальных описаниях уровней баллы целые. 0 не ставим, он для пустых работ.
- Общий – среднее четырёх, критерии равны по весу. Округляем до ближайшей половины, четверть вверх: 6.25 → 6.5, 6.75 → 7. **Считает сервер, а не ИИ**, чтобы общий балл всегда сходился с четырьмя.
- Это балл только за Task 2. Балл за весь Writing считается вместе с Task 1, где Task 2 весит вдвое больше.
- Всегда рядом `Estimated band` и строка, что оценка не официальная. Насколько ИИ совпадает с учителем, узнаем на этапе 5. До этого балл настоящим эссе не ставим.
- Без цвета, кругов и поздравлений: просто число.

## Правила

- Эссе не переписываем: так в промпте учителя. Исправление – короткий кусок до 12 слов, а не новое предложение.
- Не больше 10 исправлений, только настоящие ошибки, а не вкус.
- Объяснения на простом английском.
- Сказать по критерию нечего – `null`. Похвалу и замечания не выдумываем.
- Результат хранит вопрос и текст, который проверяли. Ученик изменил эссе – показываем старый текст и строку `You changed your essay after this check.`
- Пример всегда подписан как пример.

## Критерии

| `CriterionId` | Название | Пояснение для ученика |
|---|---|---|
| `task` | Task response | Do you answer the whole question? Is your position clear? |
| `coherence` | Coherence and cohesion | Is your essay easy to follow, with one main idea in each paragraph? |
| `vocabulary` | Lexical resource | Do you use different words, and use them correctly? |
| `grammar` | Grammatical range and accuracy | Do you use different sentence types with few mistakes? |

Названия официальные, пояснения наши: их покажем учителю.

## Две формы

ИИ плохо считает позиции в тексте, поэтому он отдаёт цитаты, а сервер сам находит их в эссе.

```ts
type LanguageCriterion = Exclude<CriterionId, "task">;

// Ответ ИИ или заглушки. Схема zod, лишние поля запрещены.
interface Quote { paragraph: number; text: string }   // абзац с 1, как в getOutline
interface RawNote { text: string; quote: Quote | null }
interface RawCriterion { band: number; good: RawNote | null; improve: RawNote | null }
interface RawReview {
  next: string;
  criteria: Record<CriterionId, RawCriterion>;
  corrections: { quote: Quote; corrected: string; why: string; criterion: LanguageCriterion }[];
}

// Результат для экрана.
interface ReviewNote { text: string; at: TextRange | null }
interface CriterionReview { band: number; good: ReviewNote | null; improve: ReviewNote | null }
interface Correction extends TextRange { corrected: string; why: string; criterion: LanguageCriterion }
interface Review {
  questionId: string;            // над каким вопросом работает ученик
  question: string;              // вопрос, по которому проверяли
  essay: string;                 // текст, который проверяли
  createdAt: string;             // ISO 8601
  source: "sample" | "ai";
  band: number;                  // считает сервер
  next: string;
  criteria: Record<CriterionId, CriterionReview>;
  corrections: Correction[];     // по порядку в тексте, без пересечений
}
```

Как из первой получается вторая:

1. Цитату ищем символ в символ в её абзаце, целыми словами: `want` не находится внутри `wanted`.
2. У критерия берём первое место. Не нашли – остаётся текст без ссылки, `at: null`.
3. Исправления берём в порядке ответа. Место – первое, которое не пересекается с уже принятыми. Нет такого – выбрасываем.
4. Выбрасываем и те, где `quote.text` или `corrected` длиннее 12 слов, они одинаковы, `corrected` или `why` пустые.
5. Оставляем первые 10 принятых и сортируем по месту в тексте.
6. Исправления были, но ни одна их цитата не нашлась, – `bad-answer`, а не «ошибок нет».

## Ошибки

`ReviewResult = { ok: true; review: Review } | { ok: false; reason: ReviewError }`. Эссе и прошлый результат при ошибке не пропадают.

| `ReviewError` | Когда | Текст |
|---|---|---|
| `too-short` | меньше 20 слов | `Write at least 20 words first.` (учителя) |
| `too-long` | больше 8000 знаков | `Your essay is too long to check. Make it shorter and try again.` |
| `limit` | лимит проверок, с этапа 5 | `You have used all your checks for now. Try again later.` |
| `unavailable` | нет сети, сбой, долго нет ответа | `We could not check your essay. Wait a moment and try again.` |
| `bad-answer` | ответ не прошёл схему | тот же текст, что у `unavailable` |

В прототипе эссе молча обрезалось до 8000 знаков, и конец оставался без проверки. Поэтому теперь `too-long`.

## Этап 2 без ИИ

Заглушка не оценивает эссе ученика: выдуманный балл обманывал бы его. Она возвращает готовый пример, **другое эссе** со своей проверкой, и `source: "sample"`. Экран называется `Example result` и пишет: `This is an example. It is not about your essay.`

Эссе, замечания и баллы примера написал Claude для проверки экрана. Учитель их не оценивал.

Пример проходит тот же поиск цитат, что потом ответ ИИ. Последний результат по вопросу хранится в браузере отдельно от черновика.

## Рассмотрели и не взяли

- **Замечания только внутри критериев.** Ученик ищет ошибку в тексте, а не в списке; номера в эссе уже знакомы по Check.
- **Исправленное эссе целиком.** Учитель запретил переписывать, да и ученик просто скопирует.

## Что спросить у учителя

- В его прототипе балл был запрещён, теперь он есть. Учителю об этом нужно сказать.
- Кто видит результат первым. Если учитель – добавим статус «ждёт учителя» на этапе 3, вместе с базой. Этап 2 не меняется.
