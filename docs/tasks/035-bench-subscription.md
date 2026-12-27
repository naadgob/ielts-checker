# 035. Стенд без API: подписка Claude и пакет для ChatGPT

Исполнитель: Sonnet. Ветка `claude/model-bench`, копия `ielts-bench`. Продолжение 034.

## Зачем

Платных запросов сейчас нет. Модели Claude запускаем через `claude -p` по подписке. Модели GPT запустит ChatGPT сам: ему нужен пакет файлов без оценок людей, а его ответы надо забрать в тот же отчёт.

## 1. `--subscription` у `npm run bench`

`bench/claude.ts`: функция с типом `typeof fetch`, которую `main` ставит в `Transport` вместо сети. Берёт тело запроса шлюза, запускает `claude`, отдаёт `Response` в виде chat completions. Тогда `judge`, повторы и запись остаются прежними.

Проверенный вручную вызов (2.1.329):

```
claude -p --model claude-haiku-5-5 --effort medium --tools "" --safe-mode --strict-mcp-config
  --no-session-persistence --system-prompt-file <файл> --input-format stream-json
  --output-format stream-json --verbose --json-schema <схема>
```

- stdin – одна строка: `{"type":"user","message":{"role":"user","content":[{"type":"image","source":{"type":"base64","media_type":"image/jpeg","data":"…"}},{"type":"text","text":"…"}]}}`.
- Рабочая папка – пустая временная, не репозиторий: модель не должна видеть `graded/`. Без оболочки (`shell: false`), лимит 220 с, процесс по лимиту завершить. Временное удалить.
- Имена: `anthropic/claude-haiku-5.5` → `claude-haiku-5-5` и так далее.
- Ответ – строка `type: "result"`: `structured_output` → `choices[0].message.content` (строкой JSON), `finish_reason: "stop"`. Если его нет – ошибка, а не пустой балл. Модель бери из `modelUsage`; если ответила не запрошенная, это ошибка.
- Токены: `prompt_tokens` = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`, `completion_tokens` = `output_tokens`, размышления = `output_tokens_details.thinking_tokens`.
- `rate_limit_event.rate_limit_info`: при `status` не `allowed*` или `unifiedWindows.five_hour.utilization` ≥ 0.9 или `seven_day.utilization` ≥ 0.9 – после записи текущего ответа остановить прогон с понятным сообщением и временем сброса (`resetsAt`, секунды). Повторный запуск продолжает.
- Модели: `haiku`, `haiku45`, `sonnet`, `sonnet55`, `sonnet5`, `opus` (см. раздел 4). По умолчанию с этим флагом все, кроме `opus`; другая – понятная ошибка. Ключ шлюза не нужен, `--max-usd` не действует, `--yes` нужен.
- Одновременно 5 процессов, `--concurrent N` меняет (1–8, работает и без подписки). Каждые 10 ответов – строка с числом готовых.
- Лимит подписки или вход (`is_error` с таким текстом, `api_error_status` 401/403/429 с лимитом плана) – `StopRun` с понятным текстом: остальное доделает повторный запуск. Не записывать это как отказ модели.

Ответы – в `graded/runs/results.subscription.jsonl`, с платными не смешиваются. `npm run bench:report -- --subscription` строит `graded/runs/report.subscription.html`. В нём сказано: модели запущены по подписке, цена посчитана по прайсу из числа токенов, `claude -p` добавляет свои служебные токены, поэтому это оценка.

## 2. `npm run bench:export`

Пишет `graded/export/` (перед записью заменяет только свои файлы, `answers/` не трогает):

```
prompts/<variant>-task<1|2>[-<criterion>].md   системный промпт
essays/<id>.md                                 то, что идёт в сообщении пользователя
pictures/<id>.<png|jpg|webp>
schemas/<site|review|criterion>.json
requests.csv    request,prompt,essay,picture,schema
```

`request` = `<id>_<variant>[_<criterion>]`, пути относительные. Промпт, текст и схема байт в байт те же, что в `plan()`: бери их из общего кода, не копируй. Оценок людей, `source` и имён исходных файлов в папке нет. Это проверяет тест: собрать пакет из эссе с приметными оценками и убедиться, что их нет ни в одном файле.

## 3. `npm run bench:import -- --models luna,terra [--effort medium]`

Читает `graded/export/answers/<model>/<request>.json` (ровно ответ модели) и, если есть, `<request>.usage.json` (`{"input":n,"output":n,"reasoning":n}`, любое поле необязательно). Проверяет через `judge()`, пишет строки в `results.subscription.jsonl`. Повторный импорт не создаёт дублей; изменённый файл ответа заменяет старый результат. Неизвестные имена файлов и число отсутствующих ответов показать. BOM допустим. Без usage цена и токены в отчёте – «нет данных», а не 0.

## 4. Модели

Добавь `haiku45` (`anthropic/claude-haiku-4.5`, 1/5), `sonnet55` (`anthropic/claude-sonnet-5.5`, 2/10), `sonnet5` (`anthropic/claude-sonnet-5`, 2/10). В список по умолчанию для платного прогона не включай. Haiku 4.5 не понимает `effort`: для неё флаг `--effort` не передавать.

Добавь в `bench/models.ts` `sol` (`openai/gpt-6.2-sol`, 2/10) и `astra` (`openai/gpt-6.3-astra`, 8/40). В список по умолчанию для платного прогона не включай: их просят только явно.

## Готово, когда

- Тесты: адаптер на поддельном процессе (успех, картинка, нет `structured_output`, чужая модель, лимит, тайм-аут), экспорт без оценок, импорт (хороший, плохой, повторный, изменённый ответ, без usage).
- Типы, тесты и сборка проходят. Живой прогон: только одно выдуманное эссе на `haiku`, вариант `strict`, через `--subscription`. Больше живых запросов не делай, лимит подписки нужен для настоящего прогона.
- `README.md` и отчёт `035-bench-subscription.report.md`. Коммит локально, без push.
- Выдуманные файлы из `graded/` сразу, первым делом, перенеси в папку вне репозитория: `graded/` займут настоящие работы, их кладёт Claude, пока ты пишешь код. Чужие файлы в `graded/` не трогай.
