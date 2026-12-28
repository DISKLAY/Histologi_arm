# AGENTS.md

Репозиторий управляется через систему скилов (Agent Skills). Агенты читают этот
файл как точку входа: здесь — направления работы и полный список скилов.

## Регламент работы

На КАЖДУЮ задачу обязателен скил **`agent-workflow`** — он кодирует 5 фаз:
брейншторм → реализация через PR с разбивкой на коммиты → аудит → ревью
(не мержить без явной команды) → вопросы по ходу. Читай и соблюдай его первым.
Он лежит в `.agents/skills/agent-workflow/SKILL.md`.

В фазе 1 (брейншторм) для глубокого допроса сложного или спорного плана/дизайна
используй `grill-with-docs`: он проводит жёсткое интервью и по ходу создаёт ADR
и глоссарий.

## Скилы

### Обязательные (на каждую работу)

| Скил | Назначение |
|---|---|
| `agent-workflow` | Регламент всех фаз работы агента. Применять всегда. |

### Условные (по обстоятельствам)

| Скил | Источник | Когда применять |
|---|---|---|
| `frontend-design` | anthropics/skills | Дизайн UI, визуальное оформление, типографика, верстка. |
| `find-skills` | vercel-labs/skills | Найти и установить нужный скил из экосистемы. |
| `agent-browser` | vercel-labs/agent-browser | Браузерная автоматизация: скриншоты, тесты веб-приложений, проверка UI. |
| `grill-with-docs` | mattpocock/skills | Жёсткий допрос плана/дизайна с созданием ADR и глоссария. |

## Структура

```
.agents/skills/<skill>/SKILL.md   ← скилы (обязательный + условные)
AGENTS.md                         ← это описание (вход для агентов)
README.md                         ← обзор репозитория
skills-lock.json                  ← версии установленных скилов (от npx skills)
```

## Установка/обновление скилов

Скилы ставятся через `npx skills add`:

```bash
npx --yes skills add https://github.com/anthropics/skills --skill frontend-design -p -y --copy
npx --yes skills add https://github.com/vercel-labs/skills --skill find-skills -p -y --copy
npx --yes skills add https://github.com/vercel-labs/agent-browser --skill agent-browser -p -y --copy
npx --yes skills add https://github.com/mattpocock/skills --skill grill-with-docs -p -y --copy
```

Флаг `--copy` кладёт файлы в репозиторий (а не симлинки), `-p` — проектный
scope в `.agents/skills/`. После установки обновляется `skills-lock.json`.

При добавлении новых скилов: добавь их в таблицу выше и убедись, что они лежат
в `.agents/skills/`.
