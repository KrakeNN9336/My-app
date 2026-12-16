// Робота № 11: стан автентифікації (лише публічні дані користувача).
import { defineStore } from 'pinia';
import { api, session } from '../services/secureApi.js';

export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, ready: false, notice: '' }),
  getters: { authenticated: (state) => Boolean(state.user) },
  actions: {
    reset() {
      session.clear();
      this.user = null;
    },
    // Додаткове завдання 1: сервер відповів 401 під час роботи — сесія завершилась
    // (строк 8 годин минув або вихід з іншої вкладки). Показуємо повідомлення і форму входу.
    expire() {
      if (this.user) this.notice = 'Сесія завершилася. Увійдіть знову.';
      this.reset();
    },
    async restore() {
      try {
        if (session.get()) this.user = await api('/auth/me');
      } catch (error) {
        if (error.status === 401) this.reset();
        else throw error;
      } finally {
        this.ready = true;
      }
    },
    async authenticate(mode, email, password) {
      const { token, user } = await api(`/auth/${mode}`, 'POST', {
        email,
        password,
      });
      session.set(token);
      this.notice = '';
      this.user = user;
    },
    async logout() {
      try {
        await api('/auth/logout', 'POST');
      } catch (error) {
        if (error.status !== 401) throw error;
      }
      this.notice = '';
      this.reset();
    },
  },
});
