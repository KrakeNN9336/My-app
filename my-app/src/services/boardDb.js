// Робота № 12: локальна копія дошки та черга змін статусу в IndexedDB.
// snapshots — останній підтверджений сервером список, outbox — незавершені наміри користувача.
import { openDB } from 'idb';

let databasePromise = null;

function database() {
  if (!databasePromise) {
    databasePromise = openDB('taskflow-board-v12', 1, {
      upgrade(db) {
        db.createObjectStore('snapshots', { keyPath: 'owner' });
        const outbox = db.createObjectStore('outbox', { keyPath: ['owner', 'taskId'] });
        outbox.createIndex('owner', 'owner');
      },
      terminated() { databasePromise = null; },
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

// Знімок і черга читаються однією транзакцією, тому відповідають одному моменту.
export async function readBoard(owner) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox'], 'readonly');
  const [snapshot, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').index('owner').getAll(owner),
    tx.done,
  ]);
  return { cards: snapshot?.cards ?? [], pending };
}

// add() відхиляє другу незавершену зміну тієї самої картки (ConstraintError).
export async function enqueue(owner, card, status) {
  const db = await database();
  const tx = db.transaction('outbox', 'readwrite');
  await Promise.all([
    tx.store.add({
      owner,
      taskId: card.id,
      title: card.title,
      status,
      version: card.status_version,
      key: crypto.randomUUID(),
    }),
    tx.done,
  ]);
}

// Знімок і рішення щодо черги записуються разом або не записуються зовсім.
export async function settle(owner, decisions, cards) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox'], 'readwrite');
  const outbox = tx.objectStore('outbox');
  await Promise.all([
    tx.objectStore('snapshots').put({ owner, cards }),
    ...decisions.map(async ({ edit, issue, issueStatus }) => {
      const id = [owner, edit.taskId];
      const stored = await outbox.get(id);
      // Інший ключ означає, що в черзі вже новіша зміна цієї картки.
      if (stored?.key !== edit.key) return;
      // Робота № 13: issueStatus — код 409 або 404, за ним рахуємо конфлікти.
      if (issue) await outbox.put({ ...stored, issue, issueStatus });
      else await outbox.delete(id);
    }),
    tx.done,
  ]);
}

// Прибираємо саме ту зміну, яку бачив користувач.
export async function discard(owner, taskId, key) {
  const db = await database();
  const tx = db.transaction('outbox', 'readwrite');
  const stored = await tx.store.get([owner, taskId]);
  if (stored?.key === key) await tx.store.delete([owner, taskId]);
  await tx.done;
}
