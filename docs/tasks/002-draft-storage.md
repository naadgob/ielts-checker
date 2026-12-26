# 002. Черновики и таймер

Исполнитель: Astra, после 001. Ветка: `astra/draft-storage`. Папка: только `src/lib/storage/`.

## Зачем

Ученик не должен терять работу: ни при перезагрузке, ни при правке вопроса учителем. На этапе 3 хранилище заменим базой, поэтому интерфейс не должен знать про `localStorage`.

## Сделать

`src/lib/storage/index.ts` (типы в `src/types/draft.ts`, не менять):

- `interface DraftStore { get(questionId): Draft | null; save(draft): SaveResult; list(): Draft[]; remove(questionId): void }`
- `type SaveResult = { ok: true } | { ok: false; reason: "quota" | "unavailable" }`
- `createLocalDraftStore(storage: Storage): DraftStore`: ключ с версией формата; повреждённая запись не ломает остальные и не удаляется молча
- `emptyDraft(questionId, now: Date): Draft`: таймер 40 минут, на паузе
- Сохранённые фразы по темам: `getSavedPhrases(topicId)`, `toggleSavedPhrase(topicId, phrase)`
- Таймер: `startTimer`, `pauseTimer`, `remainingMs` уже есть в `timer.ts` после 004. Добавить `resetTimer`. После перезагрузки запущенный таймер продолжает считать; ниже нуля не уходит.

## Готово, когда

- Тесты: сохранение и чтение, повреждённый JSON, переполнение, недоступное хранилище, таймер через перезагрузку и ноль.
- `npm run typecheck` и `npm test` проходят. Новых зависимостей нет.
- Отчёт: `docs/tasks/002-draft-storage.report.md`.
