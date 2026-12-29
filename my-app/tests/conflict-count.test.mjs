// Робота № 13: лічильник конфліктів статусу. Запуск: node --test tests/conflict-count.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStatusConflict } from '../src/services/statusConflict.js';

const conflictText = 'Статус змінився в іншій вкладці.';
const missingText = 'Завдання більше недоступне.';

const queued = (taskId) => ({ taskId, status: 'done', version: 0 });
const rejected = (taskId, issueStatus) => ({
  ...queued(taskId), issueStatus, issue: issueStatus === 409 ? conflictText : missingText,
});
// Той самий вираз, що й conflictCount у KanbanPage.vue.
const count = (pending) => pending.filter(isStatusConflict).length;

test('новий запис: конфлікт визначає код 409, а не текст', () => {
  assert.equal(isStatusConflict({ ...queued('a'), issue: 'Інший текст', issueStatus: 409 }), true);
  assert.equal(isStatusConflict({ ...queued('a'), issue: conflictText, issueStatus: 404 }), false);
  assert.equal(isStatusConflict(queued('a')), false);
});

test('запис № 12 без issueStatus: конфлікт визначає текст', () => {
  assert.equal(isStatusConflict({ ...queued('a'), issue: conflictText }), true);
  assert.equal(isStatusConflict({ ...queued('a'), issue: missingText }), false);
});

test('дві офлайн-зміни не є конфліктами, доки сервер не поверне 409', () => {
  const offline = [queued('a'), queued('b')];
  assert.equal(offline.length, 2);
  assert.equal(count(offline), 0);
  const answered = offline.map((edit) => rejected(edit.taskId, 409));
  assert.equal(count(answered), 2);
});

test('прийняті рішення зменшують лічильник 2 → 1 → 0, запис із 404 не враховано', () => {
  let pending = [rejected('a', 409), rejected('b', 409), rejected('c', 404)];
  const accept = (taskId) => { pending = pending.filter((edit) => edit.taskId !== taskId); };
  assert.equal(count(pending), 2);
  accept('a');
  assert.equal(count(pending), 1);
  accept('b');
  assert.equal(count(pending), 0);
  assert.deepEqual(pending.map((edit) => edit.taskId), ['c']);
});
