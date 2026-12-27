# IELTS Checker

Практика IELTS Writing: от идеи к эссе. Сейчас Task 2, проверка с помощью ИИ подключается последней и пока выключена.

```
npm install
npm run dev      # http://localhost:3000
npm run check    # типы, тесты, сборка (база и настройки не нужны)
```

## Графики Task 1

Рисует `scripts/charts/draw.py` (нужны Python 3 и matplotlib) из `content/task1/tasks/*.json` в `public/task1/`.
Поменяли задание: `python scripts/charts/draw.py` и закоммитьте SVG вместе с `content/task1/drawings.json`, иначе тесты не пройдут.

## Локальная база и вход

Аккаунты не нужны: база Postgres работает внутри Node (PGlite) и лежит в папке `.data/`.

1. Скопируйте `.env.example` в `.env.local`.
2. Впишите `TEACHER_PASSWORD`, от 12 знаков. `DATABASE_URL=pglite:.data/db` уже стоит.
3. `npm run dev`, затем откройте <http://localhost:3000/teacher>, войдите, добавьте ученика и откройте его ссылку в другом браузере или в приватном окне.

- Таблицы создаются сами при первом обращении. Первое обращение к новой базе занимает 5–30 секунд, зависит от диска.
- Одна папка базы – один запущенный сервер: не запускайте вместе `dev` и `start`.
- Начать с пустой базы: остановите сервер и удалите `.data/`.
- На сервере `DATABASE_URL` – строка подключения Neon (`postgres://…`).

## Копия работ и восстановление

1. Учитель скачивает копию на `/teacher`: `Download a copy of all work`.
2. Создайте пустую базу Postgres и один раз откройте с ней `/teacher`: таблицы появятся сами.
3. Git Bash: `DATABASE_URL='postgres://…' node scripts/restore.mjs ielts-works-2026-12-27.json`
4. Если в базе уже есть ученики, скрипт откажется и ничего не изменит.
5. Коды входа новые: разошлите ученикам новые ссылки. Темы и статьи учителя в копии есть; прежние версии работ и правок – нет.
6. Браузеры учеников сами заметят другую базу и пришлют свои тексты заново. Если базу откатили назад средствами Neon, а не этим скриптом, выполните в ней `update database_id set id = gen_random_uuid()`, иначе они этого не заметят.

## Проверка эссе ИИ

Пока не заданы **обе** переменные, ученики видят подписанный пример.

| Переменная | Что это |
|---|---|
| `ANTHROPIC_API_KEY` | ключ API. Только в `.env.local` и в настройках Vercel (Environment Variables), не в коде и не в git |
| `AI_REVIEW=on` | показывать ученикам проверку ИИ. Любое другое значение – пример |

Выключатель отдельный, потому что балл настоящим эссе не ставим, пока не сравнили ИИ с учителем ([формат результата](docs/review-format.md)). Порядок такой:

1. Положите ключ в `.env.local`, `AI_REVIEW` не ставьте.
2. Сложите эссе с баллами учителя в папку `graded/` (в git не попадает), по файлу `*.json` на эссе:
   `{ "question": "…", "essay": "…", "criteria": { "task": 6, "coherence": 6, "vocabulary": 7, "grammar": 6 } }`
3. `node --env-file=.env.local scripts/compare-reviews.mjs graded` покажет число эссе. С `--yes` отправит их: **это платно**.
4. Если учитель согласен с результатом, поставьте `AI_REVIEW=on` и разверните сайт заново.

Лимит: 5 проверок на ученика и 60 на весь сайт за 24 часа, числа в `src/server/review/limit.ts`. Расход токенов – в таблице `review_checks`. В копию работ она не входит.

## Сравнение моделей

Стенд в `bench/` отправляет одни и те же эссе разным моделям и показывает, кто ближе к оценкам людей и сколько это стоит ([задача](docs/tasks/034-model-bench.md)). Сайт он не меняет.

1. Эссе: `graded/<id>.json`, примеры для `--anchors`: `graded/anchors/<id>.json`.
   `{ "task": 2, "question": "…", "essay": "…", "band": 6.5 }`; у Task 1 ещё `picture` (файл рядом) или `data`.
2. `npm run bench` покажет число запросов и примерную цену, ничего не отправляя.
3. `AI_GATEWAY_API_KEY` в `.env.local`, затем `npm run bench -- --yes`: **это платно**, предел `--max-usd 5`.
4. `npm run bench:report` пишет `graded/runs/report.html`.

Без ключа и сети: `npm run bench -- --fake --yes`, затем `npm run bench:report -- --fake`.

**По подписке Claude** ([задача](docs/tasks/035-bench-subscription.md)): `npm run bench -- --subscription` (проверка), с `--yes` – прогон через `claude -p`, отчёт `npm run bench:report -- --subscription`. Модели: `haiku,haiku45,sonnet,sonnet55,sonnet5` (`opus` – по имени). У лимита подписки прогон встаёт сам, тот же запуск продолжает. Другой путь к claude: `CLAUDE_BIN`.

**Модели GPT:** `npm run bench:export` пишет пакет без оценок людей в `graded/export/`; ответы кладут в `graded/export/answers/<модель>/<request>.json` (рядом по желанию `<request>.usage.json`: `{"input":0,"output":0,"reasoning":0}`), затем `npm run bench:import -- --models luna,terra` и тот же отчёт.

Правила для агентов: [AGENTS.md](AGENTS.md). Общий план: [docs/plan.md](docs/plan.md).
