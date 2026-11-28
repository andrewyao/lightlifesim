import './ui/styles.css';
import { Game } from './game';

const game = new Game();
if (import.meta.env.DEV) Object.assign(window, { game });
