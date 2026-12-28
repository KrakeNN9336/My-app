<script setup>
// Робота № 11: навчальна оболонка з входом і приватним робочим простором.
// Робота № 12: після входу відкривається дошка, форми № 11 — за перемикачем.
// Попередня оболонка з маршрутами збережена в AppBeforeAuth.vue.
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useAuthStore } from './stores/auth.js';
import AuthPage from './pages/AuthPage.vue';
import KanbanPage from './pages/KanbanPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';

const auth = useAuthStore();
const error = ref('');
const checking = ref(false);
const view = ref('board');
const unauthorized = () => auth.expire();

// Мережева помилка не скидає токен: після підключення досить натиснути «Повторити».
async function restore() {
  if (checking.value) return;
  checking.value = true;
  try {
    await auth.restore();
    error.value = '';
  } catch (e) { error.value = e.message; }
  finally { checking.value = false; }
}

// Вихід або завершення сесії повертає початковий екран — дошку.
watch(() => auth.user?.id, () => { view.value = 'board'; });

onMounted(() => {
  window.addEventListener('taskflow:unauthorized', unauthorized);
  return restore();
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized));
</script>

<template>
  <f7-app name="TaskFlow" theme="auto">
    <f7-view main>
      <f7-page>
        <f7-navbar title="TaskFlow" />
        <f7-block v-if="!auth.ready">Перевірка сесії…</f7-block>
        <f7-block v-else-if="error">
          <p role="alert" data-testid="restore-error">Не вдалося перевірити сесію: {{ error }}.</p>
          <button class="button button-fill" type="button" data-testid="restore-retry"
            :disabled="checking" @click="restore">
            {{ checking ? 'Перевірка сесії…' : 'Повторити' }}
          </button>
        </f7-block>
        <template v-else-if="auth.authenticated">
          <f7-block>
            <button class="button" type="button" data-testid="view-toggle"
              @click="view = view === 'board' ? 'workspace' : 'board'">
              {{ view === 'board' ? 'Завдання і проєкти' : 'Дошка' }}
            </button>
          </f7-block>
          <!-- v-if монтує дошку заново, тому після повернення вона синхронізується. -->
          <KanbanPage v-if="view === 'board'" :key="auth.user.id" :owner="auth.user.id" />
          <SecureWorkspace v-else :key="`workspace-${auth.user.id}`" />
        </template>
        <AuthPage v-else />
      </f7-page>
    </f7-view>
  </f7-app>
</template>
