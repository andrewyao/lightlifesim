import './ui/styles.css';
import { locale, tr } from './i18n';
import { Game } from './game';

document.documentElement.lang = locale();
document.title = tr('LifeSim: Choices');

const game = new Game();

// Offline support. When a new version is deployed, the new service worker activates and the page reloads
// into it; mid-scene progress is saved and resumes.
if (!import.meta.env.DEV) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
}
if (import.meta.env.DEV) Object.assign(window, { game });
