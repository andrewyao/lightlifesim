import './ui/styles.css';
import { locale, setLocale } from './i18n';
import { Game } from './game';

setLocale(locale());

const game = new Game();
if (import.meta.env.DEV) Object.assign(window, { game });
