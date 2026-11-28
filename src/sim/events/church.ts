import { tr } from '../../i18n';
import type { GameEvent } from './types';

const E = (e: GameEvent) => e;

/** Weekend church: caring for other people and volunteering. */
export const CHURCH_EVENTS: GameEvent[] = [
  E({
    id: 'church_new_kid',
    title: tr('Sitting alone'),
    icon: '🪑',
    scenes: ['church'],
    trigger: 'random',
    text: () => tr('A kid about your age sits alone in the back pew, looking at their phone so they don’t have to look at anyone. It’s their first time here.'),
    choices: [
      {
        label: tr('Sit next to them and say hi'),
        tone: 'safe',
        resolve: () => ({ text: tr('Their shoulders drop a little. You find out they just moved here and know nobody yet. You trade numbers.'), attrs: { eq: 2 }, needs: { social: 12, fun: 5 }, lesson: 'kindness', tone: 'good' }),
      },
      {
        label: tr('Invite them to the youth group after the service'),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: () => ({ text: tr('They come along. By the end they’re laughing with three new people. Sometimes one invitation changes someone’s whole month.'), attrs: { eq: 3 }, needs: { social: 15, fun: 8 }, lesson: 'kindness', tone: 'good' }),
      },
      {
        label: tr('Stay with your friends'),
        tone: 'neutral',
        resolve: () => ({ text: tr('They slip out early. You wonder if they’ll come back.'), attrs: { eq: -0.5 }, lesson: 'kindness', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'church_senior_phone',
    title: tr('Mrs. Chen’s phone'),
    icon: '👵',
    scenes: ['church'],
    trigger: 'action:visitElders',
    text: () => tr('Mrs. Chen, 84, holds out her phone. “My grandson says I can see him on video, but I keep getting lost. Do you have a minute?”'),
    choices: [
      {
        label: tr('Show her step by step, then let her try'),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: () => ({ text: tr('On her third try she does it alone. Her grandson’s face appears and she covers her mouth with both hands. You’ll remember that look.'), attrs: { eq: 3, intelligence: 1 }, needs: { fun: 10, social: 10 }, lesson: 'service', tone: 'good' }),
      },
      {
        label: tr('Set it up for her quickly'),
        tone: 'neutral',
        resolve: () => ({ text: tr('It works, and she thanks you warmly. Next week she’ll probably be stuck again, but today she gets to see him.'), attrs: { eq: 1.5 }, needs: { social: 8 }, lesson: 'kindness', tone: 'good' }),
      },
      {
        label: tr('“Sorry, I’m kind of busy”'),
        tone: 'neutral',
        resolve: () => ({ text: tr('She nods and puts the phone away. A few minutes would have meant a lot to her.'), attrs: { eq: -1 }, lesson: 'kindness', tone: 'bad' }),
      },
    ],
  }),
  E({
    id: 'church_food_drive',
    title: tr('The food drive'),
    icon: '🥫',
    scenes: ['church'],
    trigger: 'action:donate',
    text: () => tr('The volunteer at the donation box sighs. “We’re short for twelve families this week. Every can helps.”'),
    choices: [
      {
        label: tr('Get your friends to collect food at school next week'),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: () => ({ text: tr('Your group chat turns into a competition. You bring in four boxes. Organizing people to help is a skill, and you just used it.'), attrs: { eq: 3, intelligence: 1 }, needs: { social: 10 }, lesson: 'service', tone: 'good' }),
      },
      {
        label: tr('Give another $20'),
        tone: 'safe',
        resolve: (c) => (c.s.money >= 20
          ? { text: tr('That’s a family’s groceries for a couple of days. Giving a little regularly adds up, just like saving does.'), money: -20, attrs: { eq: 1.5 }, lesson: 'service', tone: 'good' }
          : { text: tr('You don’t have it right now, so you sign up to sort donations next weekend instead. Time counts too.'), attrs: { eq: 1 }, lesson: 'service', tone: 'neutral' }),
      },
      {
        label: tr('“Someone else will cover it”'),
        tone: 'neutral',
        resolve: () => ({ text: tr('Maybe. Usually “someone else” is a few people doing most of the work.'), lesson: 'service', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'church_meal_guest',
    title: tr('Community meal'),
    icon: '🍲',
    scenes: ['church'],
    trigger: 'action:serveMeals',
    text: () => tr('A man in a worn jacket keeps his eyes down as you fill his bowl. He mutters, “Sorry, I don’t usually need this.”'),
    choices: [
      {
        label: tr('Smile, ask his name, and save him a seat'),
        tone: 'safe',
        resolve: () => ({ text: tr('His name is Daniel. He was a cook for twenty years until the restaurant closed. He tells you how to make the soup better.'), attrs: { eq: 2.5 }, needs: { social: 10, fun: 6 }, lesson: 'kindness', tone: 'good' }),
      },
      {
        label: tr('Ask how he’s really doing and listen'),
        tone: 'safe',
        gate: { eq: 50 },
        resolve: () => ({ text: tr('He talks for ten minutes. You don’t fix anything, but you point him to the job board the church keeps. Being heard gave him some dignity back.'), attrs: { eq: 3.5 }, needs: { social: 12 }, lesson: 'listening', tone: 'good' }),
      },
      {
        label: tr('Keep the line moving'),
        tone: 'neutral',
        resolve: () => ({ text: tr('Efficient. But people remember whether they were treated like a person or a number.'), attrs: { eq: 0.5 }, lesson: 'service', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'church_grief',
    title: tr('A hard week'),
    icon: '🕯️',
    scenes: ['church'],
    trigger: 'random',
    actorVibe: ['kind', 'popular', 'studious'],
    text: ({ actorName }) => tr('{actorName} is sitting by the candles, eyes red. Their grandmother died on Tuesday.', { actorName }),
    choices: [
      {
        label: tr('Sit with them and ask what she was like'),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: () => ({ text: tr('They tell you about her cooking and her terrible jokes, and laugh through the tears. You didn’t need the right words. You just needed to be there.'), attrs: { eq: 3 }, friendship: 15, lesson: 'listening', tone: 'good' }),
      },
      {
        label: tr('Say “she’s in a better place”'),
        tone: 'neutral',
        resolve: () => ({ text: tr('They nod politely. Quick comfort can feel like being rushed. Sometimes listening helps more than answers.'), friendship: 3, lesson: 'listening', tone: 'neutral' }),
      },
      {
        label: tr('Give them space'),
        tone: 'neutral',
        resolve: () => ({ text: tr('You leave them alone. Later you text “thinking of you,” and they reply with a heart.'), friendship: 5, lesson: 'mentalHealth', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'church_kids_program',
    title: tr('The kids’ program'),
    icon: '🧸',
    scenes: ['church'],
    trigger: 'action:mentorKids',
    text: () => tr('During the game, a seven-year-old keeps getting left out and finally just sits down. The other kids don’t notice.'),
    choices: [
      {
        label: tr('Make them your teammate and cheer every try'),
        tone: 'safe',
        resolve: () => ({ text: tr('By the end they’re running and shouting with everyone else. Little kids copy what older kids do, and today they copied kindness.'), attrs: { eq: 2.5 }, needs: { fun: 12 }, lesson: 'kindness', tone: 'good' }),
      },
      {
        label: tr('Change the game so everyone has a role'),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: () => ({ text: tr('Nobody is left out, and nobody felt singled out either. That’s leadership: fixing the system, not just the moment.'), attrs: { eq: 3, intelligence: 1 }, needs: { fun: 10 }, lesson: 'service', tone: 'good' }),
      },
      {
        label: tr('Let them sort it out themselves'),
        tone: 'neutral',
        resolve: () => ({ text: tr('The kid spends the rest of the hour watching. Small moments like this stick with kids longer than you think.'), lesson: 'kindness', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'church_service_trip',
    title: tr('Rebuild weekend'),
    icon: '🔨',
    scenes: ['church'],
    trigger: 'random',
    once: true,
    minAge: 15,
    text: () => tr('The youth group is spending next weekend repairing homes for families hit by a flood. They need more hands. No experience needed.'),
    choices: [
      {
        label: tr('Sign up'),
        tone: 'safe',
        resolve: () => ({ text: tr('Two days of painting, hauling and laughing with people you barely knew. You’re sore and happier than you’ve been in weeks. Purpose feels good.'), attrs: { eq: 4, physical: 1.5 }, needs: { energy: -25, social: 20, fun: 10 }, lesson: 'service', tone: 'good' }),
      },
      {
        label: tr('Say you’re too busy'),
        tone: 'neutral',
        resolve: () => ({ text: tr('Later you see the photos: before-and-after kitchens and a family hugging the volunteers. Maybe next time.'), lesson: 'service', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'church_gossip',
    title: tr('Whispers'),
    icon: '🤫',
    scenes: ['church'],
    trigger: 'random',
    text: () => tr('Two people behind you whisper about a family whose dad lost his job. “I heard they might lose the house.” They look at you to join in.'),
    choices: [
      {
        label: tr('Change the subject: “Is there any way we could help them?”'),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: () => ({ text: tr('Awkward pause. Then one of them says, “Actually, they could use meals.” Gossip turned into a plan.'), attrs: { eq: 3 }, lesson: 'kindness', tone: 'good' }),
      },
      {
        label: tr('Walk away'),
        tone: 'safe',
        resolve: () => ({ text: tr('You don’t add to it. Not spreading a story is a quiet kind of kindness.'), attrs: { eq: 1 }, lesson: 'kindness', tone: 'neutral' }),
      },
      {
        label: tr('Join in'),
        tone: 'risky',
        resolve: () => ({ text: tr('It feels like bonding for a minute. Then you picture the family hearing it.'), attrs: { eq: -2 }, lesson: 'bullying', tone: 'bad' }),
      },
    ],
  }),
  E({
    id: 'church_gratitude',
    title: tr('Gratitude circle'),
    icon: '🙏',
    scenes: ['church'],
    trigger: 'action:reflect',
    text: () => tr('The youth leader asks everyone to name three things they’re grateful for this week. Your mind goes blank.'),
    choices: [
      {
        label: tr('Think it through and share honestly'),
        tone: 'safe',
        resolve: () => ({ text: tr('Your friend who checked on you. A good grade. Dinner with your family. Saying them out loud makes the week feel lighter.'), attrs: { eq: 1.5 }, needs: { fun: 10 }, lesson: 'gratitude', tone: 'good' }),
      },
      {
        label: tr('Make a joke instead'),
        tone: 'neutral',
        resolve: () => ({ text: tr('Everyone laughs, and the moment passes. Later you realize you never answered the question for yourself.'), needs: { fun: 4 }, lesson: 'gratitude', tone: 'neutral' }),
      },
    ],
  }),
];
