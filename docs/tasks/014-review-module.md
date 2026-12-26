# 014. Модуль проверки с заглушкой

Исполнитель: Astra. Ветка: `astra/review-module` от свежего `main`.

## Цель

Сервер принимает эссе и возвращает результат с баллом в готовом формате. ИИ нет: вместо него пример из файла. На этапе 5 заменим только источник ответа.

Формат, правила и тексты ошибок: [review-format.md](../review-format.md). Прочитай целиком, здесь он не повторяется.

## Файлы

| Файл | Что |
|---|---|
| `content/task2/sample-review.json` | Готов. Не менять |
| `src/types/review.ts` | Схемы zod и типы из раздела «Две формы», `ReviewError`, `ReviewResult` (разрешаю) |
| `src/server/review/build.ts` | `buildReview`, `overallBand` |
| `src/server/review/sample.ts` | Источник-пример |
| `src/server/review/index.ts` | `reviewEssay` |
| `src/app/api/review/route.ts` | `POST` |
| `src/lib/review/client.ts` | `requestReview` для браузера |
| `src/lib/storage/index.ts` | `getReview`, `saveReview` |

Экраны не менять, пакетов не добавлять.

## Типы

В `src/types/review.ts` – схемы `rawReviewSchema`, `reviewSchema`, `reviewResultSchema`, типы из них, `criterionIds`. Всё `strictObject`.

- `band` критерия – целое 1–9. Общий `band` – от 1 до 9 с шагом 0.5.
- `reviewSchema` проверяет и позиции: `0 ≤ start < end ≤ essay.length` у исправлений и у каждого `at`.

## Логика

```ts
// build.ts
overallBand(criteria: Record<CriterionId, { band: number }>): number
buildReview(input: {
  questionId: string; question: string; essay: string;
  source: "sample" | "ai"; createdAt: string; answer: unknown;
}): ReviewResult

// index.ts
interface ReviewSource {
  id: "sample" | "ai";
  run(input: { question: string; essay: string }): Promise<{ question: string; essay: string; answer: unknown }>;
}
reviewEssay(input: { questionId: string; question: string; essay: string }, source: ReviewSource, now: Date): Promise<ReviewResult>
```

- `overallBand`: `Math.round(среднее * 2) / 2`.
- `buildReview` проверяет `answer` схемой и собирает результат по шести правилам формата. Не прошёл схему – `bad-answer`. Абзацы – `getOutline`, слова – `countWords`.
- «Целыми словами»: если крайний знак цитаты – буква или цифра, соседний знак в тексте не буква и не цифра (`\p{L}`, `\p{N}`).
- `reviewEssay` сначала проверяет эссе **ученика**: меньше 20 слов – `too-short`, больше 8000 знаков – `too-long`. Источник при этом не вызывается. Источник бросил ошибку – `unavailable`.
- `question` и `essay` результата берутся из ответа источника: у примера они свои. `questionId` – всегда вопрос ученика.
- `sample.ts` отдаёт вопрос, эссе и `answer` из `sample-review.json`. Вопрос найти по `questionId` файла через `getTopics()`.

## Адрес

`POST /api/review`, тело `{ questionId, essay }`, лишние поля запрещены.

| Случай | Ответ |
|---|---|
| тело не JSON или не та форма | 400 |
| вопроса нет | 404 |
| остальное, включая `ok: false` | 200 и `ReviewResult` |

Эссе в журнал сервера не писать: это личный текст ученика.

`requestReview({ questionId, essay }, signal?)` → `Promise<ReviewResult>`, никогда не бросает. Нет сети, ответ не 200, ответ не прошёл `reviewResultSchema`, прошло 60 секунд – `unavailable`.

## Хранение

- `getReview(questionId): Review | null`, `saveReview(review: Review): SaveResult`. Ключ `ielts:v1:review:<questionId>`, хранится только последний.
- Испорченная запись – `null`, копия и ошибки места как у черновика. Черновик не затрагивается, `list()` проверки не показывает.

## Не делать

Экран, ИИ, лимиты, вход, балл для эссе ученика, случайные или вычисленные баллы.

## Готово, когда

- [ ] Тесты Vitest:
  - `overallBand`: 6 6 7 6 → 6.5; 6 7 7 7 → 7; 6 6 6 6 → 6; 6 6 7 7 → 6.5; 9 9 9 9 → 9.
  - Пример: `ok`, балл 6.5, пять исправлений по порядку: `nobody want`, `In the other hand`, `learn a job`, `many informations`, `should to spend`. Для каждого `essay.slice(start, end)` равен цитате.
  - `improve` у `task` указывает на `This essay will discuss both views.`, `good` у `coherence` – `at: null`.
  - Цитата `want` в абзаце `He wanted what they want.` находит последнее слово, не часть `wanted`.
  - Две одинаковые цитаты в абзаце с двумя местами – оба места; с одним – второе исправление выброшено.
  - Цитаты нет, абзаца 9 нет, 13 слов, `corrected` равен цитате – выброшено, остальное на месте.
  - Ни одна цитата исправлений не нашлась – `bad-answer`. Исправлений нет совсем – `ok` и пустой список.
  - 12 годных исправлений – остаются первые 10 по порядку ответа, отсортированы по тексту.
  - Балл 6.5 или 10 у критерия, лишнее поле, нет критерия – `bad-answer`.
  - 19 и 20 слов, 8000 и 8001 знак; источник не вызван при отказе. Источник бросил – `unavailable`.
  - `POST`: 400, 404, 200. `requestReview`: сбой сети, 500, чужой JSON, таймаут.
  - Хранение: записали и прочитали, испорченная запись, нет места, черновик не изменился.
- [ ] `npm run check` проходит.
- [ ] На `npm run build && npm start` запрос `POST /api/review` с эссе на 25 слов вернул пример.
- [ ] PR и отчёт `014-review-module.report.md`.
