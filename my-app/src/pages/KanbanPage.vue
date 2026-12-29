<script setup>
// Робота № 12: Kanban-дошка з офлайн-чергою змін статусу.
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { discard, enqueue, readBoard } from '../services/boardDb.js';
import { session } from '../services/secureApi.js';
import { isStatusConflict } from '../services/statusConflict.js';
import { syncBoard } from '../services/syncBoard.js';

const props = defineProps({ owner: { type: String, required: true } });

const columns = [
  { status: 'todo', title: 'Нові' },
  { status: 'in_progress', title: 'У роботі' },
  { status: 'done', title: 'Виконано' },
];
const statusTitle = (status) => columns.find((c) => c.status === status)?.title ?? status;

// Код 404 — не конфлікт статусу, тому позначка інша.
function markOf(edit) {
  if (!edit.issue) return 'Очікує';
  return isStatusConflict(edit) ? 'Конфлікт' : 'Недоступна';
}

const cards = ref([]);
const pending = ref([]);
const online = ref(navigator.onLine);
const unreachable = ref(false);
const error = ref('');

// Токен фіксуємо один раз: черга цього власника не піде з чужою сесією.
let token = null;
let active = false;
let reads = 0;
let syncing = false;
let syncAgain = false;

const issues = computed(() => pending.value.filter((edit) => edit.issue).map((edit) => ({
  ...edit, missing: !cards.value.some((card) => card.id === edit.taskId),
})));

// Робота № 13: скільки змін у черзі чекають рішення через конфлікт статусу.
const conflictCount = computed(() => pending.value.filter(isStatusConflict).length);

// Намір без проблеми накладається на знімок; за конфлікту лишається стан сервера.
const board = computed(() => {
  const edits = new Map(pending.value.map((edit) => [edit.taskId, edit]));
  const shown = cards.value.map((card) => {
    const edit = edits.get(card.id);
    return {
      ...card,
      status: edit && !edit.issue ? edit.status : card.status,
      locked: Boolean(edit),
      mark: edit ? markOf(edit) : '',
    };
  });
  return columns.map((column) => ({
    ...column, cards: shown.filter((card) => card.status === column.status),
  }));
});

async function refresh() {
  const read = ++reads;
  const data = await readBoard(props.owner);
  // Відповідь після закриття дошки або застаріле читання не показуємо.
  if (!active || read !== reads) return;
  cards.value = data.cards;
  pending.value = data.pending;
}

function report(e) {
  if (!active) return;
  console.error('TaskFlow: помилка дошки:', e);
  error.value = e.message || 'Невідома помилка';
}

async function sync() {
  // Зміна, додана під час обміну, піде наступним проходом.
  if (syncing) { syncAgain = true; return; }
  syncing = true;
  try {
    do {
      syncAgain = false;
      error.value = '';
      try {
        await syncBoard(props.owner, token);
        unreachable.value = false;
      } catch (e) {
        // Мережева помилка: черга лишається. 401 уже обробив secureApi.
        if (e.network) unreachable.value = true;
        else if (e.status !== 401) report(e);
      }
      await refresh();
    } while (syncAgain && active);
  } catch (e) {
    report(e);
  } finally {
    syncing = false;
  }
}

async function move(card, event) {
  const select = event.target;
  try {
    await enqueue(props.owner, card, select.value);
  } catch (e) {
    select.value = card.status;
    if (e.name === 'ConstraintError') {
      await refresh().catch(report);
      if (active) error.value = 'Попередня зміна цієї картки ще не узгоджена.';
    } else report(e);
    return;
  }
  await refresh().catch(report);
  if (active) await sync();
}

async function accept(edit) {
  try {
    await discard(props.owner, edit.taskId, edit.key);
    await refresh();
  } catch (e) {
    report(e);
    return;
  }
  if (active) await sync();
}

function goOnline() { online.value = true; sync(); }
function goOffline() { online.value = false; }

onMounted(async () => {
  active = true;
  token = session.get();
  window.addEventListener('online', goOnline);
  window.addEventListener('offline', goOffline);
  // Спершу локальний знімок, потім обмін із сервером.
  await refresh().catch(report);
  if (active) await sync();
});

onUnmounted(() => {
  active = false;
  window.removeEventListener('online', goOnline);
  window.removeEventListener('offline', goOffline);
});
</script>

<template>
  <div class="kanban">
    <p class="state" role="status" data-testid="board-status">{{ online ? 'Онлайн' : 'Офлайн' }} · <span
      data-testid="queue-count">У черзі: {{ pending.length }}</span> · <span
      data-testid="conflict-count">Конфліктів: {{ conflictCount }}</span></p>
    <button class="button button-outline" type="button" data-testid="sync-button" @click="sync">
      Синхронізувати
    </button>
    <p v-if="online && unreachable" class="calm" role="status" data-testid="board-notice">
      Сервер зараз недоступний. Зміни збережено в черзі, спробуйте синхронізувати пізніше.
    </p>
    <p v-if="error" class="error" role="alert" data-testid="board-error">{{ error }}</p>

    <section v-for="edit in issues" :key="edit.key" class="issue" data-testid="issue"
      :data-id="edit.taskId">
      <p><strong>{{ edit.title }}</strong> · {{ edit.issue }}</p>
      <p>Ваш вибір: {{ statusTitle(edit.status) }}.</p>
      <button type="button" data-testid="issue-accept" @click="accept(edit)">
        {{ edit.missing ? 'Прибрати зміну' : 'Прийняти стан сервера' }}
      </button>
    </section>

    <div class="columns">
      <section v-for="column in board" :key="column.status" class="column"
        :data-testid="`column-${column.status}`">
        <h2>{{ column.title }}</h2>
        <p v-if="!column.cards.length" class="empty">Немає карток</p>
        <article v-for="card in column.cards" :key="card.id" class="card-item"
          data-testid="card" :data-id="card.id" :data-version="card.status_version">
          <h3>{{ card.title }}</h3>
          <small v-if="card.mark">{{ card.mark }}</small>
          <label>Статус
            <select :value="card.status" :disabled="card.locked" @change="move(card, $event)">
              <option v-for="option in columns" :key="option.status" :value="option.status">
                {{ option.title }}
              </option>
            </select>
          </label>
        </article>
      </section>
    </div>
  </div>
</template>

<style scoped>
.kanban { padding: 0 16px 32px; color: #1f2937; }
.state { margin: 0 0 12px; font-size: 14px; }
.calm, .error { margin: 12px 0 0; padding: 8px 12px; border-radius: 6px; font-size: 14px; }
.calm { background: #eaf1f6; }
.error { background: #fdecea; color: #8c1d18; }
.issue { margin-top: 12px; padding: 12px; border-radius: 8px; background: #ffefc6; }
.issue p { margin: 0 0 10px; overflow-wrap: anywhere; }
.issue button { display: block; width: 100%; min-height: 36px; padding: 6px 12px;
  border: 1px solid #6b7280; border-radius: 4px; background: #f3f4f6; color: #111827;
  font: inherit; cursor: pointer; }
.columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;
  margin-top: 12px; }
.column { min-width: 0; min-height: 160px; padding: 12px; border-radius: 8px;
  background: #ecf2f7; box-sizing: border-box; }
.column h2 { margin: 0 0 12px; font-size: 17px; }
.empty { margin: 0; font-size: 14px; }
.card-item { margin-top: 8px; padding: 12px; border-radius: 6px; background: #fff; }
.card-item h3 { margin: 0; font-size: 15px; overflow-wrap: anywhere; }
.card-item small { display: block; margin-top: 4px; font-size: 12px; }
.card-item label { display: block; margin-top: 6px; font-size: 14px; }
/* Framework7 прибирає рамку і стрілку select — повертаємо звичайний вигляд. */
.card-item select { display: block; width: auto; max-width: 100%; min-height: 36px;
  margin-top: 4px; padding: 6px 8px; border: 1px solid #9ca3af; border-radius: 4px;
  background: #fff; color: inherit; font: inherit; appearance: auto; }
.card-item select:disabled { opacity: .6; }
@media (max-width: 640px) {
  .columns { grid-template-columns: minmax(0, 1fr); }
  .column { min-height: 0; }
}
</style>
