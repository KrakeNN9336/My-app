<script setup>
// Робота № 11: приватний робочий простір — CRUD завдань і проєктів поточного власника.
import { ref, onMounted } from 'vue';
import { api } from '../services/secureApi.js';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const kind = ref('tasks');
const rows = ref([]);
const projects = ref([]);
const editing = ref(null);
const title = ref('');
const status = ref('todo');
const priority = ref('medium');
const description = ref('');
const projectId = ref(null);
const error = ref('');
const busy = ref(false);

const statusLabels = { todo: 'Нове', in_progress: 'У процесі', done: 'Виконано' };
const priorityLabels = { low: 'Низький', medium: 'Середній', high: 'Високий' };

function reset() {
  editing.value = null; title.value = ''; description.value = '';
  status.value = 'todo'; priority.value = 'medium'; projectId.value = null;
}

async function load() {
  projects.value = await api('/projects');
  rows.value = kind.value === 'projects' ? projects.value : await api('/tasks');
}

async function run(action) {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await action(); }
  catch (e) { error.value = e.message; }
  finally { busy.value = false; }
}

function edit(row) {
  editing.value = row.id; title.value = row.title ?? row.name;
  description.value = row.description ?? ''; status.value = row.status ?? 'todo';
  priority.value = row.priority ?? 'medium'; projectId.value = row.project_id ?? null;
}

function save() { return run(async () => {
  const data = kind.value === 'projects' ? { name: title.value } : {
    title: title.value, description: description.value, status: status.value,
    priority: priority.value, project_id: projectId.value,
  };
  const base = `/${kind.value}`;
  await api(editing.value === null ? base : `${base}/${editing.value}`,
    editing.value === null ? 'POST' : 'PUT', data);
  reset(); await load();
}); }

function remove(id) { return run(async () => {
  await api(`/${kind.value}/${id}`, 'DELETE'); reset(); await load();
}); }

function subtitle(row) {
  if (kind.value === 'projects') return '';
  const project = projects.value.find((p) => p.id === row.project_id);
  return [statusLabels[row.status], priorityLabels[row.priority], project?.name]
    .filter(Boolean).join(' · ');
}

onMounted(() => run(load));
</script>

<template>
  <f7-block strong>
    <p>{{ auth.user.email }}</p>
    <f7-button :disabled="busy" @click="run(() => auth.logout())">
      Вийти
    </f7-button>
    <label>Розділ
      <select v-model="kind" :disabled="busy"
        @change="reset(); run(load)">
        <option value="tasks">Завдання</option>
        <option value="projects">Проєкти</option>
      </select>
    </label>
    <form @submit.prevent="save">
      <fieldset :disabled="busy">
        <p><label>Назва <input v-model="title" required maxlength="120"></label></p>
        <template v-if="kind === 'tasks'">
          <p><label>Опис <textarea v-model="description" maxlength="2000" /></label></p>
          <p><label>Статус <select v-model="status">
            <option value="todo">Нове</option>
            <option value="in_progress">У процесі</option>
            <option value="done">Виконано</option>
          </select></label></p>
          <p><label>Пріоритет <select v-model="priority">
            <option value="low">Низький</option><option value="medium">Середній</option>
            <option value="high">Високий</option>
          </select></label></p>
          <p><label>Проєкт <select v-model="projectId">
            <option :value="null">Без проєкту</option>
            <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select></label></p>
        </template>
        <button class="button button-fill" type="submit">
          {{ editing === null ? 'Створити' : 'Зберегти' }}
        </button>
        <button class="button" type="button" @click="reset">Скасувати</button>
      </fieldset>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!rows.length">Немає записів</p>
  </f7-block>
  <f7-list>
    <f7-list-item v-for="row in rows" :key="row.id" :title="row.title ?? row.name"
      :footer="subtitle(row)">
      <template #after>
        <f7-button :disabled="busy" @click="edit(row)">Ред.</f7-button>
        <f7-button :disabled="busy" @click="remove(row.id)">Вид.</f7-button>
      </template>
    </f7-list-item>
  </f7-list>
</template>

<style scoped>
input, textarea, select { display: block; width: 100%; border: 1px solid #999;
  padding: 8px; border-radius: 6px; box-sizing: border-box; font: inherit; }
fieldset { border: 0; padding: 0; margin: 0; }
label { display: block; margin: 8px 0; }
.button { margin-top: 8px; }
</style>
