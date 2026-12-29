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
node --test tests/conflict-count.test.mjs
```

`npm run build` створює `dist`, який публікує Worker. `npm run dev` запускає Vite на порту 5173
і передає `/api` на `http://localhost:8787` (Worker має бути запущений).
Остання команда перевіряє підрахунок конфліктів (чотири тести).

## Офлайн-дошка

| Файл | Призначення |
|---|---|
| `src/pages/KanbanPage.vue` | дошка, позначки «Очікує» і «Конфлікт», довжина черги та лічильник конфліктів |
| `src/services/boardDb.js` | IndexedDB `taskflow-board-v12`: `snapshots` і `outbox` |
| `src/services/syncBoard.js` | надсилання черги (PATCH) і оновлення знімка (GET) |
| `src/services/statusConflict.js` | чи є запис черги конфліктом статусу (HTTP 409) |
| `src/services/secureApi.js` | запити до `/api` з токеном сесії |

«У черзі» — скільки змін статусу ще зберігає браузер. «Конфліктів» — для скількох із них сервер
повернув 409. Зміна видаленої картки (404) лишається в черзі до рішення користувача, але конфліктом не є.
