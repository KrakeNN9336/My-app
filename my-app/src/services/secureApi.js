// Робота № 11: запити до захищеного API з bearer-токеном сесії.
// Токен у sessionStorage — навчальний варіант (доступний JavaScript, тобто вразливий до XSS);
// у production слід використати HttpOnly/Secure cookies та CSRF-захист.
const key = 'taskflow.session';

export const session = {
  get: () => sessionStorage.getItem(key),
  set: (token) => sessionStorage.setItem(key, token),
  clear: () => sessionStorage.removeItem(key),
};

// Немає відповіді від сервера: у помилки немає status, є ознака network.
function networkError() {
  const error = new Error('Немає зв’язку із сервером');
  error.network = true;
  return error;
}

// Робота № 12: token можна зафіксувати, щоб черга акаунта A не пішла із сесією акаунта B.
export async function api(path, method = 'GET', data, token = session.get()) {
  const response = await fetch(`/api${path}`, {
    method,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  }).catch(() => { throw networkError(); });
  // Якщо Worker не запущено, proxy повертає не-JSON відповідь.
  const result = await response.json().catch(() => {
    // Успішний код без JSON (обірвана відповідь, HTML) не є підтвердженням сервера.
    if (response.ok) throw networkError();
    return { error: 'Сервер недоступний' };
  });
  if (!response.ok) {
    const error = new Error(result.error ?? 'Request failed');
    error.status = response.status;
    // 401 для вже зміненого токена не повинен завершувати нову сесію.
    if (response.status === 401 && !path.startsWith('/auth/login') && token === session.get()) {
      session.clear();
      window.dispatchEvent(new Event('taskflow:unauthorized'));
    }
    throw error;
  }
  return result;
}
