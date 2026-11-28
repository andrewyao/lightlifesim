import './ui/styles.css';
import { locale, tr } from './i18n';
import { Game } from './game';

document.documentElement.lang = locale();
document.title = tr('LifeSim: Choices');

const game = new Game();
if (import.meta.env.DEV) Object.assign(window, { game });
