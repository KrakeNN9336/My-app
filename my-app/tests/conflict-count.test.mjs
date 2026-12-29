// Робота № 13: перевірка лічильника конфліктів на справжніх syncBoard.js і boardDb.js.
// У Node немає IndexedDB, тому пакет idb замінено простим сховищем у пам'яті, а сервер — fetch.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';

const owner = 'student';
const outbox = new Map();
const snapshots = new Map();
const opened = [];

// Лише ті методи idb, які використовує boardDb.js.
const stores = {
  outbox: {
    get: async (id) => structuredClone(outbox.get(id[1])),
    add: async (row) => {
      if (outbox.has(row.taskId)) throw new DOMException('Запис уже є', 'ConstraintError');
      outbox.set(row.taskId, structuredClone(row));
    },
    put: async (row) => { outbox.set(row.taskId, structuredClone(row)); },
    delete: async (id) => { outbox.delete(id[1]); },
    index: () => ({ getAll: async () => structuredClone([...outbox.values()]) }),
  },
  snapshots: {
    get: async (id) => structuredClone(snapshots.get(id)),
    put: async (row) => { snapshots.set(row.owner, structuredClone(row)); },
  },
};
globalThis.fakeOpenDB = async (name, version) => {
  opened.push([name, version]);
  return {
    transaction: () => ({
      store: stores.outbox, objectStore: (key) => stores[key], done: Promise.resolve(),
    }),
  };
};
registerHooks({
  resolve: (specifier, context, next) => (specifier === 'idb'
    ? { url: 'data:text/javascript,export const openDB = globalThis.fakeOpenDB', shortCircuit: true }
    : next(specifier, context)),
});
Object.defineProperty(globalThis, 'navigator', {
  value: { locks: { request: (name, run) => run() } }, configurable: true,
});

const { discard, enqueue, readBoard } = await import('../src/services/boardDb.js');
const { isStatusConflict } = await import('../src/services/statusConflict.js');
const { syncBoard } = await import('../src/services/syncBoard.js');

// answers: id картки -> код, яким сервер відповідає на PATCH.
function server(answers) {
  globalThis.fetch = async (url, { method }) => {
    if (method === 'GET') return Response.json([]);
    const status = answers[url.split('/')[3]];
    return Response.json(status === 200 ? {} : { error: 'Відмова' }, { status });
  };
}

const move = (id) => enqueue(owner, { id, title: `Картка ${id}`, status_version: 1 }, 'done');

// Так само рахує KanbanPage.vue.
async function counts() {
  const { pending } = await readBoard(owner);
  return { queue: pending.length, conflicts: pending.filter(isStatusConflict).length };
}

beforeEach(() => { outbox.clear(); snapshots.clear(); });

test('нові записи: відповідь 409 рахується як конфлікт', async () => {
  await move('a');
  await move('b');
  await move('c');
  server({ a: 409, b: 409, c: 200 });
  await syncBoard(owner, 'token');

  assert.deepEqual(await counts(), { queue: 2, conflicts: 2 });
  assert.equal(outbox.get('a').issueStatus, 409);
  assert.equal(outbox.get('a').issue, 'Статус змінився в іншій вкладці.');
});

test('офлайн-запис і відповідь 404 лишаються в черзі, але не рахуються', async () => {
  await move('a');
  assert.deepEqual(await counts(), { queue: 1, conflicts: 0 });

  server({ a: 404 });
  await syncBoard(owner, 'token');
  assert.deepEqual(await counts(), { queue: 1, conflicts: 0 });
  assert.equal(outbox.get('a').issueStatus, 404);
  assert.equal(outbox.get('a').issue, 'Завдання більше недоступне.');
});

test('раніше збережені записи без issueStatus розпізнаються за текстом', async () => {
  const old = { owner, status: 'done', version: 1 };
  outbox.set('a', { ...old, taskId: 'a', key: '1', issue: 'Статус змінився в іншій вкладці.' });
  outbox.set('b', { ...old, taskId: 'b', key: '2', issue: 'Завдання більше недоступне.' });

  assert.deepEqual(await counts(), { queue: 2, conflicts: 1 });
  // Та сама назва і версія бази: старі записи лишаються у браузері.
  assert.deepEqual(opened, [['taskflow-board-v12', 1]]);
});

test('після прийняття рішень лічильник змінюється 2 -> 1 -> 0', async () => {
  await move('a');
  await move('b');
  server({ a: 409, b: 409 });
  await syncBoard(owner, 'token');
  assert.deepEqual(await counts(), { queue: 2, conflicts: 2 });

  await discard(owner, 'a', outbox.get('a').key);
  await syncBoard(owner, 'token');
  assert.deepEqual(await counts(), { queue: 1, conflicts: 1 });

  await discard(owner, 'b', outbox.get('b').key);
  await syncBoard(owner, 'token');
  assert.deepEqual(await counts(), { queue: 0, conflicts: 0 });
});
