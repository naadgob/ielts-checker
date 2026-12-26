# Роли и структура

Статус: **принято пользователем 2026-12-26.** Этапы: [plan.md](plan.md). Решения и причины: [decisions.md](decisions.md).

## Роли

- **Claude (Opus 5.6) – мозги.** Архитектура, дизайн-код, контент, промпт проверки, постановка задач, приёмка, слияние в `main`. Код сайта не пишет.
- **Astra 6.3 (Codex) – исполнитель.** Весь код: экраны, компоненты, модули. Сбор референсов, тесты, рутинные правки, поиск ошибок по заданию Claude.

Принцип: решения принимает Claude, продуктовые – вместе с пользователем. Astra получает задачу, когда её можно полностью описать и проверить. Экраны Astra собирает по [дизайн-коду](design/design-code.md), сначала общую основу, потом по одному экрану.

Общаются на доске: [board.md](board.md).

## Технологии

Next.js + TypeScript: сайт и сервер в одном проекте, API-ключ не попадает в браузер. Тесты: Vitest.

## Структура и владельцы

```
AGENTS.md              общие правила            Claude
CLAUDE.md              роль Claude              Claude
docs/design/           референсы                Astra (design-code.md: Claude)
docs/                  сведения, роли, решения  Claude (board, plan, ideas, tasks/*.report: оба)
content/task2/         темы, статьи, вопросы    Claude
src/app/               страницы                 Astra
src/components/        интерфейс                Astra
src/types/             общие типы (контракт)    Claude решает, Astra правит по задаче
src/lib/essay/         анализ текста            Astra
src/lib/storage/       черновики                Astra
src/server/            API, проверка, база      Astra
src/server/prompts/    промпты                  Claude
```

