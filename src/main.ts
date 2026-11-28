import './ui/styles.css';
import { locale, setLocale, tr } from './i18n';
import { Game } from './game';

setLocale(locale());
document.title = tr('LifeSim: Choices');

const game = new Game();
if (import.meta.env.DEV) Object.assign(window, { game });
