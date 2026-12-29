# TaskFlow — клієнт (PWA)

Vue 3, Framework7, Pinia, Vite та vite-plugin-pwa. Kanban-дошка з офлайн-чергою змін статусу,
вхід і форми завдань та проєктів.

Сервер — окремий репозиторій [taskflow-api](https://github.com/KrakeNN9336/taskflow-api).
Він віддає збірку цього клієнта та API з однієї адреси; порядок клонування і публікації описано в його README.

## Команди

```
npm ci
npm run build
npm run dev
```

`npm run build` створює `dist`, який публікує Worker. `npm run dev` запускає Vite на порту 5173
і передає `/api` на `http://localhost:8787` (Worker має бути запущений).

## Офлайн-дошка

| Файл | Призначення |
|---|---|
| `src/pages/KanbanPage.vue` | дошка, позначки «Очікує», «Конфлікт» і «Недоступна», лічильник конфліктів |
| `src/services/boardDb.js` | IndexedDB `taskflow-board-v12`: `snapshots` і `outbox` |
| `src/services/syncBoard.js` | надсилання черги (PATCH) і оновлення знімка (GET) |
| `src/services/statusConflict.js` | визначає, чи є запис черги конфліктом статусу |
| `src/services/secureApi.js` | запити до `/api` з токеном сесії |

## Лічильник конфліктів (робота № 13)

Рядок стану дошки показує довжину черги і кількість невирішених конфліктів статусу,
наприклад «Онлайн · У черзі: 2 · Конфліктів: 2». Конфліктом вважається лише відповідь 409.
Запис із відповіддю 404 лишається в черзі до рішення користувача, але не рахується.
Старі записи без `issueStatus` розпізнаються за текстом `issue`.

```
node --test tests/conflict-count.test.mjs
```

Те саме запускає `npm test`. Потрібен Node.js 24.
