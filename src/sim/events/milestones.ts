import { bestJob, log } from '../life';
import type { SceneId } from '../types';
import type { GameEvent } from './types';

const EVERYWHERE: SceneId[] = ['home', 'school', 'library', 'gym', 'park', 'mall', 'work', 'party', 'pub'];

export const MILESTONES: GameEvent[] = [
  {
    id: 'graduation',
    title: 'Graduation day',
    icon: '🎓',
    scenes: EVERYWHERE,
    trigger: 'random',
    weight: 0,
    once: true,
    text: ({ s }) =>
      `You walk across the stage with a ${s.gpa.toFixed(1)} GPA. Caps fly. Now what? Your grades and record decide which doors are open.`,
    choices: [
      {
        label: 'Go to college (scholarship)',
        tone: 'safe',
        gate: { intelligence: 62 },
        resolve: ({ s }) => {
          s.education = 'college';
          log(s, 'Started college on a scholarship.', 'good');
          return { text: 'Your hard work paid off: a scholarship covers most of tuition.', tone: 'good', lesson: 'education', attrs: { intelligence: 3 } };
        },
      },
      {
        label: 'Go to college (student loans, $40k)',
        tone: 'neutral',
        gate: { intelligence: 45 },
        resolve: ({ s }) => {
          s.education = 'college';
          s.holdings.debt += 40000;
          log(s, 'Started college with $40k in loans.', 'neutral');
          return { text: 'You’re in! The loan paperwork is long. That debt will grow if you ignore it.', tone: 'neutral', lesson: 'education', attrs: { intelligence: 2 } };
        },
      },
      {
        label: 'Trade school (electrician)',
        tone: 'safe',
        resolve: ({ s }) => {
          s.education = 'trade';
          s.holdings.debt += 8000;
          log(s, 'Enrolled in trade school.', 'good');
          return { text: 'Hands-on training, small loans, and a skill that’s always in demand.', tone: 'good', lesson: 'education', attrs: { physical: 1, intelligence: 1 } };
        },
      },
      {
        label: 'Start working full-time now',
        tone: 'neutral',
        resolve: ({ s }) => {
          s.education = 'highschool';
          const job = bestJob(s);
          s.job = job.id;
          log(s, `Started working as a ${job.title}.`, 'neutral');
          return { text: `You start as a ${job.title} at $${s.salary.toLocaleString()} a year. Money now; fewer doors later.`, tone: 'neutral', lesson: 'work', money: 500 };
        },
      },
    ],
  },
];
