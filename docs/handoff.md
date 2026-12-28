# Передача работы

Что сделано и что дальше – в [plan.md](plan.md). Ночь 2026-12-27 по шагам – в [night-log.md](night-log.md).

## Важно знать

- [Сайт](https://ielts-checker-tawny.vercel.app) публикуется сам из `main`. Нужный проект Vercel – `ielts-checker` в команде `bogsav999-7228s-projects`; коннектор Vercel видит другой, `ielts-checker_vercel`.
- База Neon подключена только к Production. Выпущенные шаги миграций не меняются, только добавляются.
- Проверка ИИ включается только тремя переменными: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` и `AI_REVIEW=on`. Сначала сравнение с учителем, см. README.

- `TEACHER_PASSWORD` короче 12 знаков закрывает вход: `Teacher sign-in is closed`. После смены нужен Redeploy. Пароль вводит пользователь, не Claude.
- Проба на компьютере: `npm run dev` в основной папке, <http://localhost:3000/teacher>, пароль в `.env.local`, ученик `Test` уже есть.
- Код Sonnet пишет в копии `../ielts-accounts`: новая ветка от `origin/main`.

## Не проверено

Казахстан без VPN, настоящие телефоны, Safari, Firefox, диктор, масштаб 200%, настоящий API, восстановление копии в настоящую базу, вход по ссылке из мессенджера.
