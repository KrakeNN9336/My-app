import HomePage from './pages/HomePage.vue';
import TasksPage from './pages/TasksPage.vue';
import AboutPage from './pages/AboutPage.vue';
import SettingsPage from './pages/SettingsPage.vue'; // Додаткове завдання 5
import ServerDataPage from './pages/ServerDataPage.vue'; // Робота № 10 (D1)

const routes = [
  { path: '/', component: HomePage },
  { path: '/tasks/', component: TasksPage },
  { path: '/settings/', component: SettingsPage },
  { path: '/about/', component: AboutPage },
  { path: '/server-data/', component: ServerDataPage }, // Робота № 10 (D1)
];
export default routes;
