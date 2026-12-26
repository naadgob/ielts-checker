# 018. База, вход по ссылке, список учеников

Исполнитель: Sonnet. Проверяет Claude. Ветка: `claude/accounts`, папка `../ielts-accounts`.

## Цель

Учитель входит по паролю, добавляет ученика и копирует его личную ссылку. Ученик открывает ссылку, нажимает `Start` и попадает к темам. Без входа материалы и проверка закрыты.

Черновики пока остаются в браузере как есть. Их перенос в базу – задача 019, здесь её не начинать.

## Пакеты (разрешены только эти)

- `pg`, `@vercel/functions`; для разработки `@types/pg`, `@electric-sql/pglite` (Postgres внутри Node, чтобы работать и проверять без аккаунтов).

ORM, библиотек входа и других пакетов не добавлять.

## Настройки

`.env.example` (без настоящих значений):

| Переменная | Значение |
|---|---|
| `DATABASE_URL` | `postgres://…` – Neon через `pg`; `pglite:.data/db` – локальная база в папке; `pglite:memory` – для тестов |
| `TEACHER_PASSWORD` | от 12 знаков |

Нет переменной или пароль короче – понятная ошибка в журнале сервера, вход учителя закрыт. Значения в журнал не писать. `.data/` – в `.gitignore`. PGlite подгружать динамически, только при адресе `pglite:`.

## Файлы

| Файл | Что |
|---|---|
| `src/server/db/index.ts` | `getDb()`, одно подключение на процесс (`globalThis`, иначе dev откроет PGlite дважды). Для `pg` – `Pool` и `attachDatabasePool` из `@vercel/functions` |
| `src/server/db/migrations.ts` | Список SQL-шагов по номерам. Применяются сами при первом обращении: одна транзакция, `pg_advisory_xact_lock`, таблица `schema_version`. Готовый шаг больше не меняем, только добавляем новый |
| `src/server/auth/*` | коды, сессии, пароль, ограничение попыток |
| `src/server/students.ts` | работа со списком учеников |
| `src/app/join/[code]/page.tsx`, `src/app/api/join/route.ts` | вход ученика |
| `src/app/teacher/page.tsx`, `src/app/teacher/sign-in/page.tsx` и действия рядом | учитель |
| `src/components/...` | экраны, по папке на экран |

В начале каждого файла `src/server/db`, `src/server/auth`, `src/server/students.ts` защита от попадания в браузер: `import "server-only"`, если Next даёт её без нового пакета и тесты Vitest проходят; иначе напиши в отчёте, чем заменил.

```ts
interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(run: (db: Db) => Promise<T>): Promise<T>;
}
interface Student { id: string; name: string; code: string; createdAt: string; removedAt: string | null }

listStudents(db): Promise<Student[]>            // по имени
addStudent(db, name): Promise<Student>
renewCode(db, id): Promise<Student | null>
setRemoved(db, id, removed: boolean): Promise<Student | null>

requireStudent(): Promise<Student>              // нет входа → redirect("/")
getStudent(): Promise<Student | null>
requireTeacher(): Promise<void>                 // нет входа → redirect("/teacher/sign-in")
```

Функции с `db` принимают базу первым аргументом, чтобы тесты шли на `pglite:memory`. SQL только с параметрами `$1`, склеивать строки нельзя.

## Таблицы

- `students`: `id uuid`, `name text`, `code text unique`, `created_at`, `removed_at null`.
- `sessions`: `token_hash text` ключ, `student_id uuid null` (пусто – учитель), `created_at`, `expires_at`. Удаляются вместе с учеником.
- `login_failures`: `ip_hash text`, `at`.

## Правила входа

**Код ученика.** 12 знаков из `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, `crypto.randomInt`, показываем как `K7M4-PX29-TR6W`. При вводе регистр и дефисы не важны. Хранится открыто: учитель должен мочь скопировать ссылку ещё раз, а доступ к базе и так открывает сами эссе.

**`/join/<код>`** только показывает `Hi, Anna` и кнопку `Start`. Открытие страницы ничего не меняет: мессенджеры сами открывают ссылки ради превью. Имя видно тому, у кого есть ссылка, это принято. Кнопка – обычная форма `POST /api/join`, ответ 303 на `/`, чтобы страница загрузилась целиком. Уже вошёл другой ученик – `You are signed in as Boris on this device.` и кнопка `Continue as Anna`. Код не подошёл или ученик убран – `This link does not work. Ask your teacher for a new one.`, без различия причин.

`/api/join` и другие изменяющие адреса сверяют `Origin` с хостом запроса, чужой – 403. Серверные действия Next проверяют это сами.

**Сессии.** Случайные 32 байта в cookie, в базе только SHA-256. Две разные cookie: `student` на 365 дней и `teacher` на 30 дней, чтобы учитель мог открыть сайт и как ученик. `httpOnly`, `sameSite=lax`, `path=/`, `secure` при `https` (по `x-forwarded-proto`): на телефоне в домашней сети сайт открывают по `http`. Срок проверяет запрос к базе, а не только браузер. При каждом входе удалять просроченные сессии.

- `New link` и `Remove` удаляют все сессии ученика: старые устройства тоже выходят.
- В хеш сессии учителя подмешан `TEACHER_PASSWORD`: сменили пароль – все входы учителя закрылись.

**Пароль учителя.** Сравнивать `timingSafeEqual` по SHA-256 обоих. 10 неудач с одного адреса за 15 минут – `Too many tries. Wait 15 minutes.`, пароль при этом не проверять. Адрес брать из `x-real-ip`, хранить только хеш, записи старше суток удалять. Код ученика ограничивать не нужно: 12 знаков перебором не найти.

**Что закрыто.** Проверка в каждой странице и адресе рядом с данными, не только в `proxy` или `layout`:

| Адрес | Без входа |
|---|---|
| `/` | вошёл только учитель → `/teacher`; никто → экран входа |
| `/practice/...`, `/topics/...` | на `/` |
| `POST /api/review` | 401. Проверять до чтения тела: на этапе 5 это платный запрос |
| `/teacher` и каждое его действие | на `/teacher/sign-in` |

`join` и `teacher`: `robots: noindex`, `referrer: no-referrer`. Коды, имена и эссе в журнал не писать.

## Экраны

По [дизайн-коду](../design/design-code.md), прочитай целиком. Готовые `Button`, `Fold`, `TextField`, `Plaque`, `CopyText` – использовать, новых цветов и размеров не заводить. Ширины как в 016.

**`/` без входа.** Жёлтая обложка с `Idea to essay`, под ней:
> **Open your personal link**
> Your teacher sent you a link. Open it on this device to see your essays.

Внизу второстепенной ссылкой `I am a teacher`.

**`/join/<код>`.** Та же обложка, `Hi, Anna`, одна главная кнопка. Под ней: `Keep this link. You can open it on any phone or computer.`

**`/teacher/sign-in`.** Поле `Password` (`autocomplete="current-password"`), кнопка `Sign in`, ошибка `Wrong password. Try again.` у поля.

**`/teacher`.** Заголовок `Students`, рядом `Sign out`.
- Добавить: поле `Student's name` и кнопка `Add student`. Имя без крайних пробелов, 1–60 знаков. Одинаковые имена можно. Новый ученик появляется в списке, его `Copy link` – главная кнопка.
- Строка: имя, `Copy link`, а `New link` и `Remove` – второстепенные. `Copy link` копирует полный адрес с хостом и пишет `Copied`. Буфер недоступен (так бывает по `http`) – показать ссылку текстом, чтобы выделить.
- `New link` и `Remove` спрашивают на месте, без окна браузера: `Anna's old link will stop working.` / `Anna will not be able to sign in. The work stays.`
- Убранные – в свёрнутом `Fold` `Former students` с кнопкой `Restore`. Восстановленный получает новую ссылку.
- Пусто: `No students yet. Add the first one, then send them their link.`

Всё работает с клавиатуры, результат действия объявляется диктору (`aria-live`), после удаления строки фокус не теряется.

## Не делать

Черновики в базе, имя ученика и выход на его экранах, просмотр работ, редактор тем, почту, Google, настройку Vercel и Neon.

## Готово, когда

- [ ] Тесты Vitest на `pglite:memory` (одну базу на файл, чтобы тесты шли быстро):
  - миграции с нуля и повторно; два одновременных первых обращения;
  - код: алфавит, длина, ввод `k7m4px29tr6w` и `K7M4-PX29-TR6W` – один ученик;
  - вход, просроченная сессия, подделанная cookie, выход; в базе нет самой cookie;
  - `New link`: старый код и старая сессия не работают, у других учеников работают. `Remove` и `Restore` – так же;
  - сессия ученика не открывает учителя и наоборот; сменили пароль – сессия учителя не работает;
  - 10 неудач, 11-я с верным паролем отклонена, через 15 минут принята; другой адрес не задет;
  - `POST /api/review` без входа – 401, со входом работает как раньше; `/api/join` с чужим `Origin` – 403;
  - имя: пробелы, 0, 60 и 61 знак, `Robert'); DROP TABLE students;--` сохраняется как текст.
- [ ] `npm run check` проходит без `DATABASE_URL`: сборка к базе не обращается.
- [ ] В собранном для браузера коде (`.next/static`) нет `TEACHER_PASSWORD`, `DATABASE_URL`, `pglite`.
- [ ] Путь в браузере на `npm run build && npm start` с `pglite:.data/db`, 390 и 1280: учитель входит, добавляет Анну и Бориса, Анна в отдельном профиле открывает ссылку, проходит от темы до результата; `New link` – Анну выбросило; перезапуск сервера – ученики на месте.
- [ ] 320, 390, 768, 1280, обе темы: нет прокрутки вбок, нажатие от 44 px. Снимки новых экранов на 390 и 1280 в `docs/design/screens/018/`, имена вымышленные.
- [ ] README: как запустить с локальной базой.
- [ ] Отчёт `018-accounts.report.md`: сделано, решения там, где задача молчит, проверено, не проверено.
