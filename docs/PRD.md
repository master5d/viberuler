# viberuler — PRD (продуктовая спецификация)

**Статус:** ЧЕРНОВИК, ждёт утверждения владельцем (правило «Product spec (PRD) and backlog», корневой AGENTS.md лаборатории).
· **Автор:** агент (Claude Code) по README, METHODOLOGY, PRIVACY, спекам и коду.

**Как читать пометки.** Каждое утверждение помечено:

- **[код]** — есть в коде, рядом путь;
- **[спек]** — записано в спеке или плане `docs/superpowers/` (согласованный дизайн), рядом путь;
- **[док]** — записано в документе репо (`README.md`, `METHODOLOGY.md`, `PRIVACY.md`, `CONTRIBUTING.md`, `LAUNCH.md`,
  `AGENTS.md`, `docs/launch/`);
- **[агент]** — предложение или вывод агента, ждёт решения владельца.

Все пути — от корня репо. Спеки и планы в `docs/superpowers/` закоммичены и видны на GitHub. Опорный продуктовый
спек — `docs/superpowers/specs/2026-07-07-viberuler-design.md` (далее «design»); этот PRD его не заменяет, а сводит
с более поздними срезами.

## 0. Две роли продукта [owner 2026-12-31]

1. **CLI и лидерборд** — бенчмарк, описан в §§ 1–7 без изменений: payload, формула VIBE, профили.
2. **Витрина viberuler.dev** — главная страница показывает все open source проекты лаборатории
   («новый концепт витрина для всех open source project в лабе»). viberuler на ней — первый инструмент из списка.

## 1. Проблема и зачем

- AI-кодинг расходует токены, но разработчик не видит, сколько и насколько эффективно: токены «как фишки казино»,
  номинированы так, чтобы трата не ощущалась тратой денег; viberuler — «окошко кассира», переводит фишки обратно в
  доллары API-эквивалента. [док: `README.md` «What it does»]
- Конкуренты меряют объём или деньги: tokscale ранжирует по объёму токенов, viberank — по потраченным долларам,
  WakaTime обслуживает команды; эффективность и отгруженный результат не меряет никто. Позиционирование: «they rank
  whales, we rank sharpshooters». [спек: `docs/superpowers/specs/2026-07-08-viberuler-v0.3-epic.md` Thesis]
- Инструменты «сократи токены Claude Code до 90%» не публикуют методику своих процентов; viberuler занимает позицию
  арбитра: «those tools *treat*, viberuler *measures*». [спек: `docs/superpowers/specs/2026-07-27-waste-oracle-design.md`]
- Формулировка продукта: «The benchmark for vibe coders» — локальный скан машины, VIBE SCORE, заголовочная метрика
  **tokens per dollar**. [док: `README.md`; спек: design, One-liner]
- Тон: мем-фасад (ранги, ачивки, «Bureau of Vibe Measurement») поверх строгой, проверяемой методики. [спек: design
  «Decisions»; `docs/superpowers/specs/2026-07-09-viberuler-bureau-revamp-design.md` Goal]

## 2. Пользователи и их задачи

| Кто | Основание | Задачи |
|---|---|---|
| Разработчик, который пишет код с AI-агентами (Claude Code, Codex, Cursor, Gemini CLI, Cline-семейство) | [док: `README.md`; код: `packages/cli/src/collectors/`] | узнать свой расход и tok/$; получить карточку для скриншота; месячный Wrapped; встроить счёт в statusline |
| Тот же разработчик как владелец «рига» (настроек агента) | [док: `README.md` «Rig audit»] | `audit`: кэш, усиление контекста, холодный контекст, мёртвые MCP-серверы, классы потерь контекста, сравнение окон до/после |
| Участник публичного лидерборда | [док: `README.md` «The leaderboard»; код: `packages/worker/src/routes/`] | «да» после скана или `--submit`, GitHub device flow → профиль `/u/<login>`, ранг, перцентиль, шаринг (X, LinkedIn, Facebook, Bluesky, Stories) |
| Зритель чужой карточки | [спек: design «Virality loop»] | увидеть карточку, скопировать `npx viberuler`, запустить — замыкание вирусной петли |
| Посетитель витрины | [owner 2026-12-31; спек: `2026-12-31-oss-showcase-design.md`] | понять, что лаборатория выпустила; скопировать команду установки; открыть исходники или живое демо |
| Контрибьютор (внешний) | [док: `CONTRIBUTING.md`] | добавить коллектор нового агента (~70 строк и тест) |
| Пользователь с несколькими агентами и подписками | [док: `README.md` «Multi-agent rigs»] | `--agent-home`, `CODEX_HOME`, `CLAUDE_CONFIG_DIR`; цена по каждой платформе отдельно |

Явно **не пользователь**: работодатель или менеджер, оценивающий сотрудника. «It's a mirror, not a performance
review» — счёт в перф-ревью перестаёт что-либо измерять. [док: `README.md`]

Пробелы (см. § 8): размер и состав реальной аудитории не зафиксированы; командный режим («Team leaderboards») в
roadmap открыт и противоречит позиции «mirror, not a performance review» без отдельного решения.

## 3. Цели, не-цели, анти-цели

### Цели

1. Попасть в GitHub trending («project of the day») гик-максималистским релизом. [спек: design Goals 1]
2. Самоподдерживающаяся вирусная петля: запуск → карточка → шаринг → зритель запускает. [спек: design Goals 2]
3. Честная, прозрачная методика: мем-фасад, проверяемая математика. [спек: design Goals 3; док: `METHODOLOGY.md`]
4. Мерить эффективность и отгруженный результат, а не объём: tok/$, токены на строку, ship outcomes.
   [спек: v0.3-epic Thesis; док: `METHODOLOGY.md` «Shipped efficiency»]
5. Самый доверенный лидерборд категории: GitHub OAuth, строгая схема payload, серверная проверка правдоподобия.
   [спек: v0.3-epic; док: `METHODOLOGY.md` §6]
6. Сократить разрыв воронки «запустил CLI → оказался на борде»: шаринг без OAuth, часы на карточке, понятный
   submit. [спек: `docs/superpowers/specs/2026-07-27-pre-hn-design.md` §0]

7. Показать все open source проекты лаборатории на одной странице, каждый со ссылкой, лицензией и датой.
   [owner 2026-12-31]

### Не-цели (сознательно вне объёма)

- Платные тарифы, аккаунты кроме GitHub OAuth; веб-генерация счёта (вход только CLI). [спек: design «Non-goals (v1)»]
- Витрина не показывает версии, звёзды и загрузки: такие цифры молча устаревают. [спек: oss-showcase, Rulings]
- Модерационный дашборд — хватает ручных запросов к D1. [спек: design «Non-goals (v1)»; док: `LAUNCH.md` §10]
- Гонка по числу коллекторов с tokscale; спонсорство и монетизация — «post-v0.3». [спек: v0.3-epic Out of scope]
- Часы в submit-payload, изменения борда и перцентиля в pre-HN срезе. [спек: pre-hn §5]
- Локальный рендер PNG (satori + resvg в CLI) — отклонён ради одной runtime-зависимости. [спек: pre-hn §1]
- Строка лимитов Claude Code — потребовала бы сетевой вызов. [док: `METHODOLOGY.md` §7]

### Анти-цели (viberuler никогда не делает)

- Выгрузка сырых данных: «No raw-data upload, ever.» [спек: design «Non-goals (v1)»]
- Сетевой вызов до согласия: запуск по умолчанию спрашивает о публикации, до «да» запросов нет, молча не публикует.
  [owner 2026-12-31 «go на вариант 1»; до этого — «The default run makes zero network calls.»; док: `PRIVACY.md`]
- Телеметрия: «No telemetry, no analytics, no "anonymous usage statistics", no phone-home version check.»
  [док: `PRIVACY.md`]
- Расширение submit-payload: «Never widen the submit payload.» [док: `CONTRIBUTING.md`]
- Обещание экономии: «No "you would save N%"», нет суммы пересекающихся классов, дельта окон — «observation, not
  causation». [док: `README.md` «Context waste»; спек: waste-oracle]
- Слежка за экраном и окнами: время — только из меток в транскриптах. [док: `README.md` «Your own hours»]
- «Spyware» ради античита. [док: `METHODOLOGY.md` §6]
- Ранг на несверенной карточке: `--share` помечена «SELF-REPORTED · UNVERIFIED», без ранга. [спек: pre-hn §1]

## 4. Функциональные требования

| # | Требование | Статус |
|---|---|---|
| F1 | `npx viberuler` — скан домашнего каталога (или `--scan-dir`, повторяемый), карточка в терминале; скан локальный, затем вопрос F29 | [код: `packages/cli/src/cli.ts`, `render.ts`] |
| F2 | Коллекторы: Claude Code (дедуп `message.id + requestId`), Codex, Cursor (оценка снизу), Gemini CLI, Antigravity CLI (`gen_metadata`), Cline / Roo Code / KiloCode, git, GitHub (опц.), LiteLLM-гейтвей (опц.) | [код: `packages/cli/src/collectors/`; док: `CONTRIBUTING.md`] |
| F3 | Реестр агентов «в конюшне» по маркерным каталогам | [код: `packages/cli/src/collectors/agents.ts`] |
| F4 | Модель цены: снимок прайс-таблицы на релиз, тарифы записи кэша, цена по модели для Codex; cached ⊂ input у Codex | [код: `packages/cli/src/pricing.ts`; док: `METHODOLOGY.md` §2; спек: v0.3-epic S1] |
| F5 | LoC = добавленные строки в своих коммитах без сгенерированного; «machine noise» показывается отдельно, не в счёте | [док: `METHODOLOGY.md` §3; код: `packages/cli/src/collectors/git.ts`] |
| F6 | Ship outcomes: `feat:`-коммиты и смёрженные PR; стрик и каденс | [док: `PRIVACY.md`, `METHODOLOGY.md`; код: `packages/cli/src/streak.ts`] |
| F7 | Формула VIBE (логарифмы), 7 рангов + `NPC`, 10 ачивок | [код: `packages/cli/src/score.ts`, `achievements.ts`; док: `METHODOLOGY.md` §3–5] |
| F8 | `audit`: экономика кэша, усиление контекста (только main thread), сжатие сабагентами, холодный контекст, ghost tokens, топ инструментов, мёртвые MCP/плагины | [код: `packages/cli/src/audit.ts`, `render-audit.ts`] |
| F9 | `audit`: классы потерь контекста (размер + рычаг), без процента экономии и без суммы; `--compare A..B` | [спек: waste-oracle; код: `packages/cli/src/audit.ts`] |
| F10 | `audit --why`: атрибуция потерь по мотивам с фиксом на мотив (атрибуция, не причинность) | [спек: `docs/superpowers/specs/2026-07-17-viberuler-root-cause-attribution-design.md`; код: `packages/cli/src/root-cause.ts`] |
| F11 | `audit --market`: пересчёт своего микса по ставкам каталога (один анонимный GET, кэш на сутки, офлайн-снимок), `$/pt` по индексу; `VIBERULER_LOCAL_RATE` для своих моделей | [код: `packages/cli/src/market.ts`; док: `README.md`] |
| F12 | Время: wall-clock и attention time из меток транскриптов, `--idle-gap` | [спек: `docs/superpowers/specs/2026-07-26-time-metrics-design.md`; код: `packages/cli/src/time.ts`, `time-collect.ts`] |
| F13 | Запас лимитов Codex (5h / неделя) из записей `rate_limits`; нет записи — нет строки, не «0%» | [док: `README.md`, `METHODOLOGY.md` §7] |
| F14 | `wrapped --month YYYY-MM` — месячный отчёт, локально | [код: `packages/cli/src/wrapped.ts`; спек: план `docs/superpowers/plans/2026-07-08-viberuler-s7-vibe-wrapped.md`] |
| F15 | `payload` — показать ровно то, что отправит `--submit`; `--json` | [код: `packages/cli/src/payload.ts`; док: `PRIVACY.md`] |
| F16 | `--submit`: печать JSON, подтверждение Y/n или `--yes`, GitHub device flow, 14 агрегатных полей | [код: `packages/cli/src/submit.ts`, `payload.ts`] |
| F17 | `--share`: URL карточки `/card?d=…` из данных в ссылке, ничего не пишется в D1 | [спек: pre-hn F1; код: `packages/cli/src/share-card.ts`, `packages/worker/src/routes/card.ts`] |
| F18 | `--github <handle>` — звёзды (до 500 репо) | [код: `packages/cli/src/collectors/github.ts`; док: `METHODOLOGY.md` §7] |
| F19 | Worker: `/`, `/leaderboard`, `/api/leaderboard`, `/api/percentile`, `/api/stats-badge`, `/api/submit`, `/api/contact`, `/u/<login>`, `/card`, `/og/`, `/story/`, `/api/health` | [код: `packages/worker/src/index.ts`, `routes/`] |
| F20 | Строгая валидация payload (лишний ключ → отказ), sanity caps и проверки правдоподобия → `sus` (скрыт с борда), 5 submit/час | [код: `packages/worker/src/validation.ts`; док: `METHODOLOGY.md` §6] |
| F21 | Профиль `/u/<login>` на линейке: score, его слагаемые, ранг, достижения; OG-картинка, вертикальная story-карточка 9:16 и Share to Stories | [спек: `2026-12-31-profile-ruler-design.md`; код: `packages/worker/src/routes/share.ts`, `og.ts`, `story.ts`, `scale.ts`] |
| F22 | Сниппеты statusline: Claude Code, Starship, oh-my-posh, tmux, shell; один кэш-файл | [код: `integrations/statusline/`] |
| F23 | Коллекторы Windsurf и Aider | [док: `README.md` roadmap, issues #3/#4] — не построено |
| F24 | Командные лидерборды | [док: `README.md` roadmap] — не построено; см. § 8 |
| F25 | Самостоятельное удаление `DELETE /api/me` | [док: `PRIVACY.md` «Data deletion»] — не построено, сейчас удаление по issue |
| F26 | Витрина `/`: линейка года, 13 проектов из одного списка, раздел лабы (летопись переехала с mamaev.coach, слово владельца 2026-12-31), лидерборд, форма связи, ссылка на автора | [код: `packages/worker/src/data/projects.ts`, `data/lab.ts`, `ruler.ts`, `routes/home.ts`] |
| F27 | Скрытый отчёт года `/2026` за красным упором линейки; в меню и sitemap его нет | [код: `packages/worker/src/routes/year.ts`] |
| F28 | `--author-email` (повторяемый) — коммиты под старыми адресами; адреса не покидают машину | [код: `packages/cli/src/collectors/git.ts`] |
| F29 | После обычного скана в терминале — вопрос «Publish this on the public board?», Enter = да; `--no-submit`, `--json`, `--share`, `--since`, CI, нет терминала или данных → без вопроса и без отправки | [owner 2026-12-31; код: `packages/cli/src/ask.ts`, `cli.ts`] |
| F30 | `audit`: расход по проектам (репозиторий папки сессии) и по видам работы (тип следующего коммита); суммы равны общему расходу, без ясного признака — «unattributed» с причиной; локально, без модели и сети | [owner 2026-12-31; спек: `docs/superpowers/specs/2026-12-31-audit-spend-design.md`; код: `packages/cli/src/spend.ts`, `commit-type.ts`, `project.ts`] |

## 5. Нефункциональные требования

### Приватность

- Никогда не покидают машину: пути, имена каталогов и репо, промпты, код, commit-сообщения, email, языковой микс,
  статистика по репо. [док: `PRIVACY.md`]
- `audit` читает транскрипты Claude Code и MCP-конфиг, работает целиком локально, пути `--submit` не имеет.
  [док: `PRIVACY.md`]
- `--agent-home` расширяет то, что **читается**, никогда — то, что **отправляется**. [док: `PRIVACY.md`]
- Сетевые пути CLI — только «да» на вопрос о публикации, `--github`, `--submit`, `audit --market`, `LITELLM_BASE_URL`. [док: `PRIVACY.md`, `README.md`]
- Проверяемость вместо доверия: `payload`, баннер «This is EVERYTHING that leaves your machine», открытый бэкенд.
  [док: `PRIVACY.md`]
- Идентичность: GitHub login, числовой id, аватар, дата создания аккаунта — то, что уже публично. [док: `PRIVACY.md`]

### Данные

- D1 хранит агрегаты submit и пользователей; схема — миграции `0001`–`0004` (init, tok/LoC и причина sus,
  стрик и агенты, ship outcomes). [код: `packages/worker/migrations/`]
- Старые клиенты не шлют новые поля — сервер пишет null. [док: `PRIVACY.md`]
- Сгенерированное CI-гвардом `worker-configuration.d.ts` обязано совпадать с закоммиченным. [код:
  `packages/worker/worker-configuration.d.ts`; `.github/`]

### Платформа

- CLI: TypeScript, Node ≥ 18.17, один бандл tsup, **одна runtime-зависимость** (`picocolors`), старт < 2 с.
  [код: `packages/cli/package.json`; спек: design §2; док: `CONTRIBUTING.md`]
- Бэкенд: Cloudflare Worker + D1, OG-картинки satori внутри воркера, шрифт JetBrains Mono (OFL), лицензия MIT.
  [док: `README.md` «Stack»; код: `LICENSE`]
- npm-workspaces `packages/cli` (`viberuler`) и `packages/worker` (`viberuler-api`); CI на ubuntu / macos / windows.
  [док: `AGENTS.md`]
- Интерфейс CLI — терминал; цвет только в статусах. Веб — витрина и профили на жёлтой линейке. [док: `DESIGN.md`]
- Витрина не загружает ничего с чужих хостов; это держит CSP. Lighthouse accessibility = 100. [код: `packages/worker/src/ruler.ts`]

### Честность цифр (инварианты продукта)

- «A wrong number is worse than a missing one»: всякая новая статистика объяснена в `METHODOLOGY.md`.
  [док: `CONTRIBUTING.md`]
- Неизвестное — не ноль: модели без индекса идут в конец списка; окно без сессий — «not enough data».
  [док: `README.md`]
- Если цифра автора уменьшилась после исправления — публикуется меньшая (LoC −17%; Codex cached ⊂ input:
  $19.5K → $14.6K). [док: `README.md`, `docs/launch/show-hn.md`]

## 6. Метрики успеха

Продуктовых метрик с целевыми значениями (установки, сабмиты, удержание) в источниках **нет** — вынесено в § 8.
Что есть:

- Цель «project of the day» в GitHub trending — качественная, без порога. [спек: design Goals 1]
- Наблюдаемые сигналы из runbook: счётчик токенов на shields-бейдже, `COUNT(*)` из `scores`, очередь `sus`,
  скорость звёзд в первые 24 ч. [док: `LAUNCH.md` §10]
- Диагноз воронки на 2026-07-27: ~1019 загрузок npm, в D1 7 строк / 1 пользователь / 0 sus — разрыв между «запустил»
  и «на борде». [спек: pre-hn, вступление]
- Приёмка срезов — по разделам «Acceptance» в спеках и планах. [спек: v0.3-epic, планы `docs/superpowers/plans/`]
- Инварианты честности закреплены тестами (`packages/cli/test/`, `packages/worker/test/`). [код]

## 7. Ограничения

- Самоотчётный бенчмарк: продуманную ложь из согласованных агрегатов поймать нельзя. [док: `METHODOLOGY.md` §6]
- Прайс-таблица — снимок; смена цен провайдеров приходит со следующим релизом. Модели вне таблицы Codex идут по
  `codex-default` с предупреждением. [док: `METHODOLOGY.md` §7]
- Cursor — оценка снизу (только входные токены). Офлайн-перцентиль — аппроксимация кривой. [док: `METHODOLOGY.md` §7]
- Лимиты Codex — последняя записанная запись, не текущий остаток. [док: `METHODOLOGY.md` §7]
- LoC считает churn, не «выжившие строки»; удаление кода не видно (для этого ship outcomes). [док: `METHODOLOGY.md` §3]
- Две учётки одной платформы сливаются в одну строку. [док: `README.md` «Multi-agent rigs»]
- Публикация в npm с passkey-2FA требует настоящего TTY; запись demo-gif — не под root, в WSL/Linux.
  [док: `LAUNCH.md`]
- Dev-only уязвимости ×4 через пин `@cloudflare/vitest-pool-workers` → `wrangler`; в пакет CLI и Worker не попадают.
  [док: `LAUNCH.md` «Долги»]
- Бамп инструментальной зависимости, меняющий сгенерированный артефакт, ломает CI незаметно для тестов и tsc —
  регенерировать и коммитить. [док: `LAUNCH.md` field notes; агент — сводка истории CI]

## Петли проекта

Обязательный раздел шаблона PRD лаборатории (слово владельца 2026-12-17). Ворота — тест, замер или слово владельца.

| Петля | Вход (сигнал) | Ритм | Кто исполняет | Ворота «оставить / откатить» | Стоп-критерий | Журнал |
|---|---|---|---|---|---|---|
| Интейк | ссылки владельца, внешние инструменты-конкуренты (tokscale, viberank, «сократи токены») | по сигналу | агент лаборатории по протоколу intake | вердикт intake и строка в `BACKLOG.md` в том же коммите [агент] | — (постоянная) | реестр intake лаборатории; `BACKLOG.md` [агент] |
| Беклог | открытые пункты `BACKLOG.md`, roadmap `README.md` | по сессиям | агент, внешний контрибьютор (коллекторы) | `npm test`, `npm run typecheck`, CI зелёный на ubuntu / macos / windows; пункт закрыт заметкой [код: `.github/workflows/ci.yml`] | пункт без движения 60 дней — пересмотр с владельцем [агент] | `BACKLOG.md`, git-история |
| Качество | красный CI, issue с багом, расхождение цифр с `METHODOLOGY.md` | каждый push и PR | агент, контрибьютор | тест воспроизводит сбой до правки и зелёный после; CI-гвард `worker-configuration.d.ts` и smoke-прогон CLI [код: `.github/workflows/ci.yml`; док: `CONTRIBUTING.md`] | — | CI на GitHub, `packages/*/test/` |
| Метрики | сигналы § 6: загрузки npm, `COUNT(*)` из `scores`, очередь `sus`, звёзды | снимок по TTL оболочки дашборда [код: `dashboard/ship_snapshot.py`]; запросы к D1 вручную [док: `LAUNCH.md` §10] | агент | замер против порога — **порогов нет**, см. § 8 вопрос 2 [агент] | метрика не двигает решения 2 цикла — заменить [агент] | `dashboard/snapshot.json` (не в git) [агент] |
| Гигиена | `npm audit`, дрейф доков (§ 7), аудит гигиены лаборатории | по сигналу; Dependabot не настроен [агент] | агент | CI зелёный; код и док в одном коммите; `npm audit --omit=dev` = 0 [док: `LAUNCH.md` «Долги»] | — | `LAUNCH.md` «Долги», `BACKLOG.md` |
| Голос пользователя | GitHub issues, форма `/api/contact`, ответы на Show HN | по сигналу; на запуске — «reply to every issue fast» [док: `LAUNCH.md` §10] | агент готовит, владелец решает | правка PRD или `BACKLOG.md` словом владельца | — | GitHub issues, `BACKLOG.md` |
| Улучшение скиллов и агентов | — | — | — | — | не нужна, потому что в репо нет агентов, скиллов и промптов; продукт не вызывает LLM [код: `packages/`] | — |

**Пробелы петель:**
- Метрики без порогов и без журнала в git: снимок дашборда не хранит историю замеров. [агент]
- Dependabot не настроен: гигиена зависимостей держится на ручном `npm audit`. [агент]
- Голос пользователя без шаблона issue и без ритма разбора после запуска. [агент]

## 8. Открытые вопросы

1. **Целевая аудитория и её размер:** кого считать основным пользователем — индивидуальный разработчик, OSS-
   контрибьютор, «геймер» лидерборда? В источниках нет. [агент]
2. **Метрики успеха с порогами:** что считать успехом после запуска — число сабмитов, пользователей на борде,
   загрузок, звёзд? Телеметрии нет по анти-цели — метрики только из D1, npm и GitHub. [агент]
3. **Show HN:** закрыт — пост вышел 2026-10-08, разбор в `docs/launch/show-hn.md`. [док]
4. **Командные лидерборды (roadmap):** противоречат позиции «mirror, not a performance review» — оставить в
   roadmap, убрать или переопределить (например, только opt-in группы друзей)? [агент]
5. **Монетизация:** «post-v0.3» и «no paid tiers» — это окончательная анти-цель или отложенный вопрос?
   [спек: design, v0.3-epic]
6. **`DELETE /api/me`:** строить самостоятельное удаление или оставить удаление через issue? [док: `PRIVACY.md`]
7. **Адрес получателя `/api/contact`:** в публичном коде воркера зашит личный адрес по умолчанию — вынести в
   переменную окружения? [агент; код: `packages/worker/src/routes/contact.ts`]
8. **Расхождения в документах:** исправлены 2026-12-31. [агент]
9. **Статус проекта:** в лабораторном метафайле — `active`, 0.8.0; планируется ли следующий срез или режим
   поддержки (коллекторы от контрибьюторов, обновление прайсов)? [агент]

## 9. Ссылки

**Спеки** (`docs/superpowers/specs/`):

| Срез | Спек | План |
|---|---|---|
| Ядро: CLI, worker, релиз | `2026-07-07-viberuler-design.md` | `plans/2026-07-07-viberuler-cli.md`, `-worker.md`, `-release.md` |
| v0.3 «Sharpshooter» (S1–S7) | `2026-07-08-viberuler-v0.3-epic.md` | `plans/2026-07-08-viberuler-s1…s7-*.md` |
| Bureau of Vibe Measurement | `2026-07-09-viberuler-bureau-revamp-design.md` | `plans/2026-07-09-viberuler-bureau-revamp.md` |
| Root-cause attribution | `2026-07-17-viberuler-root-cause-attribution-design.md` | `plans/2026-07-17-viberuler-root-cause-attribution.md` |
| Time metrics (#21) | `2026-07-26-time-metrics-design.md` | — |
| Pre-HN: `--share`, часы, submit | `2026-07-27-pre-hn-design.md` | — |
| Waste oracle, `--compare` | `2026-07-27-waste-oracle-design.md` | — |
| Витрина open source, `/2026`, аудит | `2026-12-31-oss-showcase-design.md` | срезы в самом спеке |

**Репо:** `README.md`, `METHODOLOGY.md`, `PRIVACY.md`, `CONTRIBUTING.md`, `LAUNCH.md`, `DESIGN.md`, `AGENTS.md`,
`packages/cli/README.md`, `packages/worker/DEPLOY.md`, `integrations/statusline/README.md`, `docs/launch/`.

**Беклог:** [`../BACKLOG.md`](../BACKLOG.md).
