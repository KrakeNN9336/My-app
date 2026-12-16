// Робота № 11: запити до захищеного API з bearer-токеном сесії.
// Токен у sessionStorage — навчальний варіант (доступний JavaScript, тобто вразливий до XSS);
// у production слід використати HttpOnly/Secure cookies та CSRF-захист.
const key = 'taskflow.session';

export const session = {
  get: () => sessionStorage.getItem(key),
  set: (token) => sessionStorage.setItem(key, token),
  clear: () => sessionStorage.removeItem(key),
};

export async function api(path, method = 'GET', data) {
  const token = session.get();
  const response = await fetch(`/api${path}`, {
    method,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  });
  // Якщо Worker не запущено, proxy повертає не-JSON відповідь.
  const result = await response.json().catch(() => ({ error: 'Сервер недоступний' }));
  if (!response.ok) {
    const error = new Error(result.error ?? 'Request failed');
    error.status = response.status;
    if (response.status === 401 && !path.startsWith('/auth/login')) {
      session.clear();
      window.dispatchEvent(new Event('taskflow:unauthorized'));
    }
    throw error;
  }
  return result;
}
