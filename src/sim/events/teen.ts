import { clamp } from '../attributes';
import type { GameEvent } from './types';

const E = (e: GameEvent) => e;

export const TEEN_EVENTS: GameEvent[] = [
  // ---------- Party ----------
  E({
    id: 'party_drink_pressure',
    title: 'Another round?',
    icon: '🍺',
    scenes: ['party'],
    trigger: 'random',
    minAge: 14,
    maxAge: 20,
    weight: 3,
    actorVibe: ['party', 'popular'],
    text: (c) => `${c.actorName} pushes a red cup into your hand. "Come on, everyone's drinking. Don't be weird."`,
    choices: [
      {
        label: 'Drink it',
        tone: 'risky',
        resolve: () => ({
          text: 'Warm and fizzy. The room gets louder and funnier, and a little less steady.',
          impairment: 20,
          needs: { fun: 12, social: 8 },
          friendship: 3,
          lesson: 'alcohol',
          tone: 'neutral',
        }),
      },
      {
        label: '"I\'m good, I\'m driving later."',
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 35)
            ? { text: `${c.actorName} shrugs and moves on. Nobody actually cares as much as it felt like they would.`, attrs: { eq: 2 }, lesson: 'peerPressure', tone: 'good' }
            : { text: `${c.actorName} rolls their eyes and calls you boring. It stings for about five minutes.`, needs: { social: -6 }, friendship: -3, attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'neutral' },
      },
      {
        label: 'Hold the cup, fill it with soda',
        tone: 'neutral',
        gate: { eq: 40 },
        resolve: (c) => ({
          text: `Cup in hand, nobody asks. You stay clear-headed and ${c.actorName} never notices.`,
          needs: { social: 6, fun: 4 },
          attrs: { eq: 2 },
          lesson: 'peerPressure',
          tone: 'good',
        }),
      },
    ],
  }),
  E({
    id: 'party_vape',
    title: 'Just one hit',
    icon: '💨',
    scenes: ['party', 'park', 'school'],
    trigger: 'random',
    minAge: 14,
    maxAge: 19,
    weight: 2,
    actorVibe: ['party', 'troubled', 'popular'],
    text: (c) => `${c.actorName} holds out a mango-flavored vape. "It's basically just air. Try it."`,
    choices: [
      {
        label: 'Take a hit',
        tone: 'risky',
        resolve: (c) => {
          const uses = c.s.firedEventsEver['party_vape'] ?? 0;
          const hooked = !c.s.flags.includes('vapes') && (uses >= 3 || c.bad(0.2));
          return hooked
            ? { text: 'A head rush, then a weird calm. Lately you catch yourself wanting it before class, after class, before bed.', addFlags: ['vapes'], attrs: { physical: -2 }, money: -20, needs: { fun: 6 }, lesson: 'vaping', tone: 'bad' }
            : { text: 'You cough, your head spins, and everyone laughs. It tastes like candy and burns like it isn\'t.', attrs: { physical: -1 }, needs: { fun: 4, social: 4 }, friendship: 2, lesson: 'vaping', tone: 'neutral' };
        },
      },
      {
        label: '"Nah, I\'m good."',
        tone: 'safe',
        resolve: (c) => ({ text: `${c.actorName} shrugs and pockets it. Easy.`, attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'good' }),
      },
      {
        label: 'Ask how much they spend on pods',
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) => ({
          text: `${c.actorName} does the math out loud and goes quiet. "...Like forty bucks a week?" They don't offer again.`,
          attrs: { eq: 2, intelligence: 1 },
          friendship: 2,
          lesson: 'vaping',
          tone: 'good',
        }),
      },
    ],
  }),
  E({
    id: 'party_pill',
    title: 'Something to relax',
    icon: '💊',
    scenes: ['party'],
    trigger: 'random',
    minAge: 15,
    maxAge: 22,
    actorVibe: ['troubled', 'party'],
    text: (c) => `${c.actorName} opens a palm with a small blue pill. "It's just to relax. My cousin gets them. Totally safe."`,
    choices: [
      {
        label: 'Take it',
        tone: 'risky',
        resolve: (c) => {
          if (!c.bad(0.12)) {
            return { text: 'You feel floaty and slow for a few hours, then hollow. You have no idea what was actually in it.', impairment: 30, attrs: { physical: -2, intelligence: -1 }, lesson: 'luck', tone: 'neutral' };
          }
          if (c.s.impairment > 40 && c.bad(0.05)) {
            return { text: 'Your breathing slows until it stops. The pill was pressed with fentanyl, and the alcohol already in you made it worse.', death: 'Overdose on a counterfeit pill', lesson: 'fentanyl', tone: 'bad' };
          }
          return {
            text: 'Your lips go blue and the room disappears. A friend calls 911 and paramedics bring you back with naloxone. You wake up in the ER.',
            attrs: { physical: -6, eq: 2 },
            needs: { energy: -30 },
            impairment: 20,
            leave: true,
            lesson: 'fentanyl',
            tone: 'bad',
          };
        },
      },
      {
        label: 'Say no',
        tone: 'safe',
        resolve: (c) => ({ text: `"I'm good." ${c.actorName} shrugs. Pills that don't come from a pharmacy are a coin flip you don't need.`, attrs: { eq: 1 }, lesson: 'fentanyl', tone: 'good' }),
      },
      {
        label: 'Tell them pills like that are often fentanyl',
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 50)
            ? { text: `${c.actorName} goes pale and flushes the pill. "I didn't know." You might have just saved their life.`, attrs: { eq: 3 }, friendship: 6, lesson: 'fentanyl', tone: 'good' }
            : { text: `${c.actorName} tells you to chill. At least you said it. Maybe it sticks later.`, attrs: { eq: 2 }, friendship: -2, lesson: 'fentanyl', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'party_drunk_driver',
    title: 'Ride home',
    icon: '🚗',
    scenes: ['party', 'pub'],
    trigger: 'random',
    minAge: 15,
    weight: 2,
    actorVibe: ['party', 'popular', 'sporty'],
    when: (s) => s.clock >= 21 * 60 || s.clock < 4 * 60,
    text: (c) => `${c.actorName} jingles their keys, slurring a little. "I'm totally fine. Get in, I'll drop you off."`,
    choices: [
      {
        label: 'Get in the car',
        tone: 'risky',
        resolve: (c) => {
          if (!c.bad(0.15)) return { text: 'The car drifts over the line twice. You get home and sit shaking on your bed.', leave: true, lesson: 'luck', tone: 'neutral' };
          if (c.bad(0.04)) return { text: 'The car leaves the road at the curve. Nobody survives the crash.', death: 'Crash with an impaired driver', lesson: 'drunkDriving', tone: 'bad' };
          return { text: 'Headlights, a curb, a crunch of metal. You wake up in the ER with a broken arm and a lot of explaining to do.', attrs: { physical: -6 }, addFlags: ['injured'], needs: { energy: -25 }, money: -300, leave: true, lesson: 'drunkDriving', tone: 'bad' };
        },
      },
      {
        label: 'Call a parent for a ride',
        tone: 'safe',
        resolve: () => ({ text: 'The call is awkward. The car ride home is quiet. Your parent hugs you a little too long at the door.', needs: { social: -4 }, attrs: { eq: 2 }, leave: true, lesson: 'drunkDriving', tone: 'good' }),
      },
      {
        label: 'Take their keys and get everyone a cab',
        tone: 'safe',
        gate: { eq: 50 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: `You palm the keys with a joke and order a ride. ${c.actorName} thanks you the next morning, hungover and embarrassed.`, attrs: { eq: 4 }, friendship: 8, money: -15, leave: true, lesson: 'drunkDriving', tone: 'good' }
            : { text: `${c.actorName} snatches the keys back, annoyed, but you talk them into crashing on the couch instead.`, attrs: { eq: 3 }, friendship: -2, lesson: 'drunkDriving', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'party_upstairs',
    title: 'Something feels wrong',
    icon: '🛑',
    scenes: ['party'],
    trigger: 'random',
    minAge: 14,
    maxAge: 22,
    once: true,
    actorVibe: ['kind', 'studious', 'popular', 'sporty'],
    text: (c) => `${c.actorName} can barely stand. An older guest has an arm around them and is steering them toward the stairs. They're not really answering him.`,
    choices: [
      {
        label: 'Not your business',
        tone: 'risky',
        resolve: (c) => ({ text: `You look away. On Monday ${c.actorName} won't meet anyone's eyes, and you wonder about it for a long time.`, attrs: { eq: -3 }, friendship: -6, lesson: 'consent', tone: 'bad' }),
      },
      {
        label: 'Interrupt: "Hey! I\'ve been looking for you."',
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 40)
            ? { text: `You step between them with a fake reason. The guy backs off. ${c.actorName} leans on you, relieved.`, attrs: { eq: 4 }, friendship: 12, lesson: 'consent', tone: 'good' }
            : { text: `He tells you to get lost. You don't move, and a couple of people turn to look. He leaves. ${c.actorName} is safe.`, attrs: { eq: 3 }, friendship: 10, needs: { social: -4 }, lesson: 'consent', tone: 'good' },
      },
      {
        label: 'Get their friends and stay with them',
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) => ({
          text: `You round up ${c.actorName}'s friends, get them water and stay until a ride shows up. Someone that drunk can't consent to anything.`,
          attrs: { eq: 5 },
          friendship: 15,
          needs: { social: 6 },
          lesson: 'consent',
          tone: 'good',
        }),
      },
    ],
  }),
  E({
    id: 'party_partner_pressure',
    title: 'Pressure',
    icon: '🤝',
    scenes: ['party', 'home'],
    trigger: 'random',
    minAge: 15,
    maxAge: 21,
    when: (s) => s.npcs.some((n) => n.dating),
    actorVibe: ['party', 'popular', 'sporty', 'kind', 'troubled', 'studious'],
    text: (c) => `In a quiet room, ${c.actorName} pulls you close. "If you really liked me, you'd want to. Nobody has protection, but it'll be fine."`,
    choices: [
      {
        label: '"I\'m not ready. That\'s a no."',
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 40)
            ? { text: `${c.actorName} nods, a little embarrassed, and you go back downstairs together. Someone worth being with hears a no.`, attrs: { eq: 3 }, romance: 2, lesson: 'consent', tone: 'good' }
            : { text: `${c.actorName} sulks the rest of the night. It hurts, but someone who guilt-trips you over a no is showing you who they are.`, attrs: { eq: 2 }, romance: -8, needs: { social: -6 }, lesson: 'consent', tone: 'neutral' },
      },
      {
        label: 'Suggest slowing down and just talking',
        tone: 'safe',
        gate: { eq: 50 },
        resolve: (c) => ({
          text: `You talk for an hour about what you both actually want. ${c.actorName} admits they felt pressured by friends too.`,
          attrs: { eq: 4 },
          romance: 8,
          needs: { social: 10 },
          lesson: 'consent',
          tone: 'good',
        }),
      },
      {
        label: 'Go along with it',
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.12)) return { text: 'Weeks later, two lines on a test. Everything you had planned for the next few years just changed.', addFlags: ['teenParent'], attrs: { eq: 1 }, needs: { fun: -20 }, lesson: 'safeSex', tone: 'bad' };
          if (c.bad(0.1)) return { text: 'A few weeks later something is definitely wrong. The clinic visit is mortifying, and the diagnosis is yours to manage now.', addFlags: ['sti'], attrs: { physical: -2 }, needs: { fun: -12 }, lesson: 'safeSex', tone: 'bad' };
          return { text: 'You go along with it. Afterward you feel strange, like you skipped a decision instead of making one.', romance: 4, needs: { fun: -4 }, lesson: 'luck', tone: 'neutral' };
        },
      },
    ],
  }),
  E({
    id: 'party_blurry',
    title: 'Everything is blurry',
    icon: '🌀',
    scenes: ['party', 'pub'],
    trigger: 'random',
    weight: 4,
    when: (s) => s.impairment > 50,
    text: () => 'The music is a wall of sound. Faces swim. Someone is chanting your name from the roof, and the pool glows below.',
    choices: [
      {
        label: 'Jump off the roof into the pool',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: 'You clip the edge. The pain arrives a second after the cold water. Ambulance lights end the party.', attrs: { physical: -6 }, addFlags: ['injured'], money: -400, leave: true, lesson: 'alcohol', tone: 'bad' }
            : { text: 'You hit the water dead center and the crowd screams. Your heart is pounding way too hard.', needs: { fun: 15, social: 8 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: 'Post a story of you dancing on the table',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.5)
            ? { text: 'You wake up to 40 notifications. Your coach saw it. So did your grandma.', attrs: { appearance: -2 }, needs: { social: -10 }, lesson: 'digitalFootprint', tone: 'bad' }
            : { text: 'You delete it the next morning before many people see. Probably.', needs: { fun: 5 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: 'Find water and a quiet couch',
        tone: 'safe',
        resolve: () => ({ text: 'You sit, sip water, and let the room slow down. The night ends boring. Boring is good.', impairment: -15, needs: { energy: 5 }, lesson: 'alcohol', tone: 'good' }),
      },
      {
        label: 'Text a friend to take you home',
        tone: 'safe',
        resolve: () => ({ text: 'Your friend shows up in ten minutes, no questions asked, and walks you to the door.', impairment: -5, attrs: { eq: 1 }, leave: true, lesson: 'drunkDriving', tone: 'good' }),
      },
    ],
  }),

  // ---------- Pub ----------
  E({
    id: 'pub_spiked',
    title: 'Your drink tastes off',
    icon: '🍸',
    scenes: ['pub', 'party'],
    trigger: 'action:leaveDrink',
    minAge: 14,
    weight: 2,
    text: () => 'You come back from the dance floor and finish your drink. It tastes salty and the floor starts to tilt way faster than one drink should.',
    choices: [
      {
        label: 'Tell a friend right now that something is wrong',
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 35)
            ? { text: 'Your friend takes one look at you, grabs your coat and gets you into a cab with them. They stay with you all night.', impairment: 25, needs: { energy: -20 }, leave: true, lesson: 'spiking', tone: 'good' }
            : { text: 'The words come out wrong, but your friend gets it. They tell the bartender and get you outside to safety.', impairment: 35, needs: { energy: -25 }, leave: true, lesson: 'spiking', tone: 'neutral' },
      },
      {
        label: 'Tell the bartender or staff',
        tone: 'safe',
        gate: { eq: 40 },
        resolve: () => ({ text: 'Staff sit you in the back, call a ride and check the cameras. You are safe, shaken and furious.', impairment: 25, needs: { energy: -20 }, leave: true, lesson: 'spiking', tone: 'good' }),
      },
      {
        label: 'Shake it off and keep dancing',
        tone: 'risky',
        resolve: () => ({ text: 'The lights smear into streaks and the next hours are just missing.', impairment: 60, next: 'pub_spiked_wake', lesson: 'spiking', tone: 'bad' }),
      },
    ],
  }),
  E({
    id: 'pub_spiked_wake',
    title: 'Missing hours',
    icon: '🌫️',
    scenes: ['pub', 'party'],
    trigger: 'random',
    weight: 0,
    when: (s) => s.impairment > 50,
    text: () => 'You wake up at home, still dressed, with no idea how you got there. Your phone has twelve missed calls.',
    choices: [
      {
        label: 'Tell a parent and get checked by a doctor',
        tone: 'safe',
        resolve: () => ({ text: 'It is the hardest conversation you have ever had. The doctor runs tests and a counselor helps you make sense of it. None of this was your fault.', attrs: { eq: 3 }, needs: { energy: -20, fun: -15 }, lesson: 'spiking', tone: 'neutral', leave: true }),
      },
      {
        label: 'Call the friend who left with you',
        tone: 'safe',
        resolve: () => ({ text: 'They found you outside and got you home. You owe them more than you can say.', needs: { social: 8, energy: -15 }, attrs: { eq: 2 }, lesson: 'spiking', tone: 'neutral', leave: true }),
      },
      {
        label: 'Pretend it never happened',
        tone: 'risky',
        resolve: () => ({ text: 'You bury it. It surfaces anyway, at 3 a.m., for weeks.', needs: { fun: -20, energy: -20 }, attrs: { eq: -2 }, lesson: 'mentalHealth', tone: 'bad', leave: true }),
      },
    ],
  }),
  E({
    id: 'pub_stranger_drink',
    title: 'On the house',
    icon: '🥃',
    scenes: ['pub'],
    trigger: 'random',
    minAge: 18,
    text: () => 'A charming stranger slides a drink across the bar. "Got you one. Already paid for it."',
    choices: [
      {
        label: 'Drink it',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.12)
            ? { text: 'Twenty minutes later your legs feel like rubber.', impairment: 30, lesson: 'spiking', tone: 'bad', next: 'pub_spiked' }
            : { text: 'It is just a drink. You chat for a bit and the stranger drifts off.', impairment: 18, needs: { fun: 6, social: 6 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: '"Thanks, but I\'ll order my own."',
        tone: 'safe',
        resolve: () => ({ text: 'You order your own and watch the bartender pour it. The stranger loses interest fast.', money: -8, needs: { social: 4 }, lesson: 'spiking', tone: 'good' }),
      },
      {
        label: 'Walk up to the bar with them so you see it poured',
        tone: 'safe',
        gate: { eq: 40 },
        resolve: () => ({ text: 'You keep it friendly and keep your eyes on the glass. Fair trade, no risk.', impairment: 15, needs: { social: 8 }, attrs: { eq: 1 }, lesson: 'spiking', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'pub_fake_id',
    title: 'The bouncer squints',
    icon: '🪪',
    scenes: ['pub'],
    trigger: 'random',
    minAge: 16,
    maxAge: 17,
    weight: 3,
    text: () => 'The bouncer holds your fake ID up to the light, then looks at you for a long second.',
    choices: [
      {
        label: 'Argue that it\'s real',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.3)
            ? { text: 'He confiscates it and the police are called. A fake-ID charge is now on your record.', addFlags: ['record'], money: -150, leave: true, lesson: 'theft', tone: 'bad' }
            : { text: 'He tosses it in a bin and points at the door. You\'re out the $60 you paid for it.', money: -60, leave: true, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: 'Apologize and leave',
        tone: 'safe',
        resolve: () => ({ text: 'He keeps the ID but lets you walk. You head home early, embarrassed but clean.', leave: true, attrs: { eq: 1 }, lesson: 'theft', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'pub_fight',
    title: 'Tension at the bar',
    icon: '👊',
    scenes: ['pub', 'party'],
    trigger: 'random',
    minAge: 16,
    actorVibe: ['sporty', 'party', 'troubled'],
    text: (c) => `Someone shoves ${c.actorName}. Voices rise. ${c.actorName} looks at you: "You got my back?"`,
    choices: [
      {
        label: 'Jump in',
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.3)) return { text: 'A bottle breaks. Security, then police. You leave with stitches and a charge.', attrs: { physical: -5 }, addFlags: ['injured', 'record'], money: -250, leave: true, lesson: 'peer', tone: 'bad' };
          if (c.bad(0.3)) return { text: 'A fist catches your eye. It swells shut by morning.', attrs: { physical: -3, appearance: -2 }, friendship: 4, leave: true, lesson: 'peer', tone: 'bad' };
          return { text: 'Security breaks it up before anything lands. Your heart pounds for an hour.', friendship: 4, leave: true, lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: 'Walk away',
        tone: 'safe',
        resolve: () => ({ text: 'You step outside. Two minutes later the police roll up. You are glad to be on the sidewalk.', attrs: { eq: 1 }, friendship: -3, lesson: 'peer', tone: 'good' }),
      },
      {
        label: 'Pull your friend out with a joke',
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: `"He's not worth the bail money." ${c.actorName} laughs despite themself and you both walk out.`, attrs: { eq: 3 }, friendship: 8, leave: true, lesson: 'peer', tone: 'good' }
            : { text: `${c.actorName} shakes you off, but you grab a bouncer who ends it fast. No one gets hurt.`, attrs: { eq: 2 }, friendship: 2, lesson: 'peer', tone: 'neutral' },
      },
    ],
  }),

  // ---------- School ----------
  E({
    id: 'school_cheat',
    title: 'Wandering eyes',
    icon: '📝',
    scenes: ['school'],
    trigger: 'action:takeTest',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['studious'],
    text: (c) => `Halfway through the test you blank. ${c.actorName}'s paper is right there, answers in neat handwriting.`,
    choices: [
      {
        label: 'Copy a few answers',
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.3)) {
            c.s.gpa = clamp(c.s.gpa - 0.3, 0, 4);
            return { text: 'The teacher was watching the whole time. Zero on the test, a call home, and a note in your file.', addFlags: ['cheated'], attrs: { eq: -1 }, needs: { fun: -15 }, lesson: 'cheating', tone: 'bad' };
          }
          c.s.gpa = clamp(c.s.gpa + 0.05, 0, 4);
          return { text: 'You get a B. You also still don\'t understand the material that\'s on the final.', attrs: { intelligence: -1 }, lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: 'Do your best on your own',
        tone: 'safe',
        resolve: (c) =>
          c.check('intelligence', 45)
            ? { text: 'You work it out from what you do remember. It is enough.', attrs: { intelligence: 2 }, lesson: 'cheating', tone: 'good' }
            : { text: 'You leave two blank. A lower grade, but it is honestly yours, and now you know what to study.', attrs: { intelligence: 1 }, lesson: 'education', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'school_test',
    title: 'Test day',
    icon: '✏️',
    scenes: ['school'],
    trigger: 'action:takeTest',
    weight: 3,
    text: () => 'The test lands face down on your desk. Pencils start scratching.',
    choices: [
      {
        label: 'Work carefully, check every answer',
        tone: 'safe',
        resolve: (c) => {
          const pass = c.check('intelligence', 45);
          c.s.gpa = clamp(c.s.gpa + (pass ? 0.12 : -0.08), 0, 4);
          return pass
            ? { text: 'You finish with five minutes to spare. When it comes back: an A-minus.', attrs: { intelligence: 2, eq: 1 }, lesson: 'education', tone: 'good' }
            : { text: 'Half of it might as well be in another language. A D. Time to change how you study.', needs: { fun: -10 }, lesson: 'sleep', tone: 'bad' };
        },
      },
      {
        label: 'Rush through it to be done',
        tone: 'risky',
        resolve: (c) => {
          const pass = c.check('intelligence', 60);
          c.s.gpa = clamp(c.s.gpa + (pass ? 0.04 : -0.12), 0, 4);
          return pass
            ? { text: 'You fly through and somehow pull a B. Careless mistakes cost you the A.', lesson: 'luck', tone: 'neutral' }
            : { text: 'Careless errors everywhere. A low C that you didn\'t need to get.', needs: { fun: -6 }, lesson: 'education', tone: 'bad' };
        },
      },
    ],
  }),
  E({
    id: 'school_bullying',
    title: 'At the lockers',
    icon: '🚪',
    scenes: ['school'],
    trigger: 'action:locker',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['studious', 'kind', 'troubled'],
    text: (c) => `A group has ${c.actorName} pinned against a locker, knocking their books down and filming it.`,
    choices: [
      {
        label: 'Keep walking',
        tone: 'neutral',
        resolve: (c) => ({ text: `You keep walking. The video gets passed around later. ${c.actorName} eats lunch alone for weeks.`, attrs: { eq: -2 }, friendship: -5, lesson: 'bullying', tone: 'bad' }),
      },
      {
        label: 'Go get a teacher',
        tone: 'safe',
        resolve: (c) => ({ text: `A teacher arrives in under a minute and the group scatters. ${c.actorName} mouths "thank you."`, attrs: { eq: 2 }, friendship: 6, lesson: 'bullying', tone: 'good' }),
      },
      {
        label: 'Step in and help them up',
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: `"Come on, we're late." You help ${c.actorName} gather their books. The group loses interest without an audience.`, attrs: { eq: 4 }, friendship: 12, lesson: 'bullying', tone: 'good' }
            : { text: `They mock you too, but they leave. ${c.actorName} isn't alone anymore, and that matters.`, attrs: { eq: 3 }, friendship: 10, needs: { social: -5 }, lesson: 'bullying', tone: 'good' },
      },
      {
        label: 'Laugh along',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.3)
            ? { text: 'You are in the video too. The principal sees it. Three-day suspension.', addFlags: ['suspended'], attrs: { eq: -3 }, friendship: -15, lesson: 'bullying', tone: 'bad' }
            : { text: `The group nods at you. ${c.actorName} sees you laughing and never forgets it.`, attrs: { eq: -3 }, friendship: -15, needs: { social: 4 }, lesson: 'peer', tone: 'bad' },
      },
    ],
  }),
  E({
    id: 'school_dealer',
    title: 'Behind the gym',
    icon: '🌿',
    scenes: ['school', 'park'],
    trigger: 'random',
    minAge: 14,
    maxAge: 19,
    actorVibe: ['troubled'],
    text: (c) => `${c.actorName} waves you over behind the gym. "Need something for finals? Focus pills, edibles, whatever. Friend price."`,
    choices: [
      {
        label: 'Buy some "focus pills"',
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.15)) return { text: 'Your heart races for hours and you can\'t sleep. Two weeks later you are buying more just to feel normal.', addFlags: ['addicted'], money: -40, attrs: { physical: -3 }, needs: { energy: -20 }, lesson: 'addiction', tone: 'bad' };
          if (c.bad(0.15)) return { text: 'A teacher sees the hand-off. Suspension, a search of your locker, a talk with the police.', addFlags: ['suspended', 'record'], money: -40, lesson: 'theft', tone: 'bad' };
          return { text: 'You cram all night, jittery and wired, and crash hard the next day. Who knows what was in them.', money: -40, needs: { energy: -20 }, lesson: 'fentanyl', tone: 'neutral' };
        },
      },
      {
        label: 'Walk away',
        tone: 'safe',
        resolve: () => ({ text: 'You keep walking. Finals will be hard either way, and at least this way your brain is your own.', attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'school_friend_crisis',
    title: 'A heavy conversation',
    icon: '🫂',
    scenes: ['school', 'park', 'home'],
    trigger: 'random',
    minAge: 13,
    once: true,
    actorVibe: ['kind', 'troubled', 'studious'],
    text: (c) => `${c.actorName} has been quiet for weeks. Today they say, barely audible: "Sometimes I don't see the point of anything anymore."`,
    choices: [
      {
        label: '"Cheer up, it\'s not that bad!"',
        tone: 'neutral',
        resolve: (c) => ({ text: `${c.actorName} forces a smile and changes the subject. They don't bring it up again.`, friendship: -3, lesson: 'listening', tone: 'bad' }),
      },
      {
        label: 'Listen, and ask how long they\'ve felt this way',
        tone: 'safe',
        gate: { eq: 40 },
        resolve: (c) => ({ text: `You just listen. ${c.actorName} talks for a long time and then exhales like they've been holding it for months.`, attrs: { eq: 4 }, friendship: 12, lesson: 'listening', tone: 'good' }),
      },
      {
        label: 'Offer to go with them to the counselor, and share 988',
        tone: 'safe',
        gate: { eq: 50 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: `You walk with ${c.actorName} to the counselor's office. They save 988 in their phone. Getting help is not a weakness.`, attrs: { eq: 5 }, friendship: 18, lesson: 'mentalHealth', tone: 'good' }
            : { text: `${c.actorName} isn't ready today, but they take the number. You tell a trusted adult you're worried, and check in again tomorrow.`, attrs: { eq: 4 }, friendship: 10, lesson: 'mentalHealth', tone: 'good' },
      },
      {
        label: 'Promise to keep it secret',
        tone: 'risky',
        resolve: (c) => ({ text: `${c.actorName} thanks you, but carrying this alone scares you. Some secrets are too heavy to keep. Telling a trusted adult is the right call.`, friendship: 4, needs: { fun: -10 }, lesson: 'mentalHealth', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'school_skip',
    title: 'Ditch with us?',
    icon: '🏃',
    scenes: ['school'],
    trigger: 'action:goofOff',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['party', 'popular', 'troubled'],
    text: (c) => `${c.actorName} jerks a thumb at the exit. "We're skipping fourth period. Mall. You in?"`,
    choices: [
      {
        label: 'Skip',
        tone: 'risky',
        resolve: (c) => {
          c.s.gpa = clamp(c.s.gpa - 0.05, 0, 4);
          return c.bad(0.3)
            ? { text: 'The attendance office calls home before you even reach the mall. Detention and a grounded weekend.', needs: { fun: -10 }, friendship: 4, leave: true, lesson: 'education', tone: 'bad' }
            : { text: 'A fun afternoon of nothing. You miss a quiz you\'ll have to make up.', needs: { fun: 15, social: 10 }, friendship: 5, leave: true, lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: '"Can\'t, test next week."',
        tone: 'safe',
        resolve: () => ({ text: 'They leave without you. Class is boring but you pick up exactly what\'s on the test.', attrs: { intelligence: 1 }, lesson: 'education', tone: 'good' }),
      },
      {
        label: 'Suggest hanging out after school instead',
        tone: 'safe',
        gate: { eq: 40 },
        resolve: (c) => ({ text: `${c.actorName} shrugs: "Fine, nerd. After school." You get both.`, attrs: { eq: 2 }, friendship: 3, lesson: 'peerPressure', tone: 'good' }),
      },
    ],
  }),

  // ---------- Home / online ----------
  E({
    id: 'home_sexting',
    title: 'Send a pic?',
    icon: '📸',
    scenes: ['home'],
    trigger: 'action:scroll',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['popular', 'party', 'sporty', 'troubled', 'kind', 'studious'],
    text: (c) => `A message from ${c.actorName}: "send me something 😏 just for me, I promise I'll delete it"`,
    choices: [
      {
        label: 'Send a photo',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: 'Two weeks later the photo is in a group chat with half the school. It isn\'t yours anymore.', addFlags: ['leakedPhoto'], attrs: { appearance: -2, eq: -1 }, needs: { social: -25, fun: -20 }, romance: -20, lesson: 'digitalFootprint', tone: 'bad' }
            : { text: 'Nothing happens, as far as you know. You have no way to check where it went.', romance: 4, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: '"Not happening." Block if they push.',
        tone: 'safe',
        resolve: (c) => ({ text: `${c.actorName} sends a sulky emoji, then nothing. Anyone who pressures you for a photo isn't safe to send one to.`, attrs: { eq: 1 }, romance: -2, lesson: 'digitalFootprint', tone: 'good' }),
      },
      {
        label: 'Send a meme of a potato instead',
        tone: 'safe',
        gate: { eq: 40 },
        resolve: (c) => ({ text: `${c.actorName} replies "lol ok fair." The moment passes without anyone getting hurt.`, attrs: { eq: 2 }, romance: 3, needs: { fun: 4 }, lesson: 'digitalFootprint', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'home_doomscroll',
    title: 'Everyone else\'s life',
    icon: '📱',
    scenes: ['home'],
    trigger: 'action:scroll',
    weight: 2,
    text: () => 'Beach trips, new cars, perfect skin, perfect friends. It\'s 1 a.m. and you feel worse every swipe.',
    choices: [
      {
        label: 'Keep scrolling',
        tone: 'risky',
        resolve: () => ({ text: 'Two more hours vanish. You go to bed tired and feeling like you\'re losing a race nobody told you about.', needs: { energy: -15, fun: -8 }, attrs: { appearance: -1 }, addFlags: ['skippedSleep'], lesson: 'socialMedia', tone: 'bad' }),
      },
      {
        label: 'Put the phone in another room',
        tone: 'safe',
        resolve: () => ({ text: 'The urge to check lasts about four minutes. Then you sleep better than you have in weeks.', needs: { energy: 10 }, attrs: { eq: 1 }, lesson: 'sleep', tone: 'good' }),
      },
      {
        label: 'Mute the accounts that make you feel bad',
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: 'Thirty mutes later, your feed is friends, dogs and a guy who restores old furniture. Much better.', needs: { fun: 6 }, attrs: { eq: 2 }, lesson: 'socialMedia', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'home_crypto_ad',
    title: 'Get rich quick',
    icon: '🎰',
    scenes: ['home'],
    trigger: 'action:scroll',
    minAge: 14,
    text: () => 'A slick ad: "Teens are making $500/day with this betting app! Free $20 bonus, deposit now!"',
    choices: [
      {
        label: 'Deposit $50',
        tone: 'risky',
        resolve: (c) =>
          c.r() < 0.3
            ? { text: 'You win $80 on your first bet. It feels amazing. That feeling is exactly how they hook you.', money: 30, needs: { fun: 10 }, lesson: 'gambling', tone: 'neutral' }
            : { text: 'The bonus has a catch and the $50 is gone by midnight. You almost deposit more to win it back.', money: -50, needs: { fun: -8 }, lesson: 'gambling', tone: 'bad' },
      },
      {
        label: 'Scroll past',
        tone: 'safe',
        resolve: () => ({ text: 'Another ad. Another skip. The house always wins.', lesson: 'gambling', tone: 'good' }),
      },
      {
        label: 'Look up the app\'s reviews first',
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: 'Hundreds of reviews from people who couldn\'t withdraw. You report the ad.', attrs: { intelligence: 1 }, lesson: 'scam', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'home_scam_dm',
    title: 'You\'ve been selected!',
    icon: '🎣',
    scenes: ['home'],
    trigger: 'action:scroll',
    text: () => 'A DM from a verified-looking account: "Congrats! You won a gaming PC. Just pay $30 shipping and confirm your login to claim."',
    choices: [
      {
        label: 'Pay and log in',
        tone: 'risky',
        resolve: () => ({ text: 'No PC. Your account starts spamming the same scam to all your friends. The $30 is gone.', money: -30, needs: { social: -10 }, lesson: 'scam', tone: 'bad' }),
      },
      {
        label: 'Ignore it',
        tone: 'safe',
        resolve: () => ({ text: 'You didn\'t enter any contest. Delete.', lesson: 'scam', tone: 'good' }),
      },
      {
        label: 'Report it and warn your friends',
        tone: 'safe',
        gate: { eq: 35 },
        resolve: () => ({ text: 'Your warning saves two friends who got the same message.', attrs: { eq: 1 }, needs: { social: 4 }, lesson: 'scam', tone: 'good' }),
      },
    ],
  }),

  // ---------- Mall ----------
  E({
    id: 'mall_shoplift',
    title: 'Dare you',
    icon: '🚨',
    scenes: ['mall'],
    trigger: 'action:browse',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['party', 'troubled', 'popular'],
    text: (c) => `${c.actorName} grins and nods at a rack of sunglasses. "Bet you won't just walk out with a pair."`,
    choices: [
      {
        label: 'Pocket them',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: 'Loss prevention stops you at the door. Police, a parent pick-up and a theft charge, for a $20 item.', addFlags: ['record'], money: -100, needs: { fun: -15 }, leave: true, lesson: 'theft', tone: 'bad' }
            : { text: `You walk out, heart hammering. ${c.actorName} cheers. The glasses look cheap in the car.`, friendship: 4, needs: { fun: 6 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: 'Laugh it off and keep browsing',
        tone: 'safe',
        resolve: (c) => ({ text: `"Not worth it." ${c.actorName} calls you lame, then forgets about it five minutes later.`, attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'mall_impulse',
    title: 'Limited drop',
    icon: '🛍️',
    scenes: ['mall'],
    trigger: 'action:browse',
    weight: 2,
    text: () => 'Sneakers you\'ve never heard of are "selling out today only" for $140. A line is forming.',
    choices: [
      {
        label: 'Buy them',
        tone: 'risky',
        resolve: (c) =>
          c.s.money >= 140
            ? { text: 'Fun for a day. By next week they\'re just shoes, and that money is gone.', money: -140, attrs: { appearance: 1 }, needs: { fun: 10 }, lesson: 'impulse', tone: 'neutral' }
            : { text: 'Your card declines in front of the whole line. Mortifying, but it saved you $140.', needs: { social: -6 }, lesson: 'impulse', tone: 'neutral' },
      },
      {
        label: 'Sleep on it',
        tone: 'safe',
        resolve: () => ({ text: 'By tomorrow you don\'t even want them. $140 still in your pocket.', attrs: { intelligence: 1 }, lesson: 'impulse', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'mall_credit_card',
    title: 'Free T-shirt with sign-up',
    icon: '💳',
    scenes: ['mall'],
    trigger: 'random',
    minAge: 18,
    when: (s) => !s.flags.includes('creditCard'),
    text: () => 'A booth offers a free hoodie and a $1,500 credit card. "Takes thirty seconds, builds your credit!"',
    choices: [
      {
        label: 'Sign up and treat yourself',
        tone: 'risky',
        resolve: (c) => {
          c.s.holdings.debt += 600;
          return { text: 'New phone case, new jacket, dinner out. $600 on the card at 27% interest. The minimum payment looks so small.', addFlags: ['creditCard'], attrs: { appearance: 1 }, needs: { fun: 12 }, lesson: 'debt', tone: 'bad' };
        },
      },
      {
        label: 'Sign up, use it only for gas, pay in full monthly',
        tone: 'safe',
        gate: { intelligence: 45 },
        resolve: () => ({ text: 'Autopay set to the full balance. Your credit score quietly climbs and you never pay a cent of interest.', addFlags: ['creditCard'], attrs: { intelligence: 2 }, lesson: 'debt', tone: 'good' }),
      },
      {
        label: 'Take a pamphlet, decline the card',
        tone: 'safe',
        resolve: () => ({ text: 'No hoodie, no debt. You read the fine print at home: 27% APR. Yikes.', attrs: { intelligence: 1 }, lesson: 'debt', tone: 'good' }),
      },
    ],
  }),

  // ---------- Work ----------
  E({
    id: 'work_rude_customer',
    title: 'The customer is always...',
    icon: '😤',
    scenes: ['work'],
    trigger: 'action:shift',
    weight: 2,
    text: () => 'A customer slams their coffee down. "This is WRONG. Are you stupid? Get me your manager."',
    choices: [
      {
        label: 'Snap back',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.4)
            ? { text: 'Your manager hears the whole thing. You\'re sent home without pay for the rest of the shift.', money: -40, attrs: { eq: -2 }, leave: true, lesson: 'work', tone: 'bad' }
            : { text: 'It feels great for a second. Your manager gives you a long look.', attrs: { eq: -1 }, lesson: 'work', tone: 'neutral' },
      },
      {
        label: 'Apologize and remake it',
        tone: 'safe',
        resolve: () => ({ text: 'You remake it with a calm smile. They leave grumbling but don\'t complain.', attrs: { eq: 2 }, lesson: 'work', tone: 'good' }),
      },
      {
        label: 'Stay calm, acknowledge their frustration, fix it fast',
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 50)
            ? { text: '"That\'s frustrating, let me fix it right now." They soften and leave a $5 tip. Your manager noticed.', money: 5, attrs: { eq: 3 }, lesson: 'work', tone: 'good' }
            : { text: 'They stay rude, but you stay steady. Your manager thanks you afterward.', attrs: { eq: 3 }, lesson: 'work', tone: 'good' },
      },
    ],
  }),
  E({
    id: 'work_stay_late',
    title: 'Can you stay late?',
    icon: '⏰',
    scenes: ['work'],
    trigger: 'action:shift',
    text: () => 'Your boss catches you clocking out. "Someone called in sick. Can you stay three more hours?" You have a test tomorrow.',
    choices: [
      {
        label: 'Stay',
        tone: 'neutral',
        resolve: () => ({ text: 'Extra cash and your boss owes you one. You\'ll study on four hours of sleep.', money: 45, needs: { energy: -20 }, addFlags: ['skippedSleep'], lesson: 'sleep', tone: 'neutral' }),
      },
      {
        label: 'Explain you have a test and offer to cover this weekend instead',
        tone: 'safe',
        gate: { eq: 35 },
        resolve: () => ({ text: 'Your boss respects the counter-offer. Weekend shift it is.', attrs: { eq: 2 }, lesson: 'negotiation', tone: 'good' }),
      },
      {
        label: 'Just say no',
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 35)
            ? { text: '"No worries, I\'ll find someone." Your evening is yours.', lesson: 'burnout', tone: 'good' }
            : { text: 'Your boss sighs loudly. You go home anyway. Boundaries feel awkward at first.', attrs: { eq: 1 }, lesson: 'burnout', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'work_ask_raise',
    title: 'The raise talk',
    icon: '💰',
    scenes: ['work'],
    trigger: 'action:askRaise',
    weight: 5,
    text: () => 'Your manager leans back. "So, you wanted to talk?"',
    choices: [
      {
        label: 'Lay out what you\'ve done: on time, trained new hires, covered shifts',
        tone: 'safe',
        resolve: (c) => {
          if (!c.check('eq', 45)) return { text: '"Not yet, but keep this up and we\'ll revisit in three months." Now you know exactly what to work on.', attrs: { eq: 2 }, lesson: 'negotiation', tone: 'neutral' };
          c.s.wage = Math.round(c.s.wage * 110) / 100;
          return { text: '"Honestly, you\'re right." A 10% raise starting next paycheck, plus a little back pay.', money: 60, attrs: { eq: 2 }, lesson: 'negotiation', tone: 'good' };
        },
      },
      {
        label: 'Say you\'ll quit if you don\'t get one',
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.5)) return { text: '"Then I guess this is your two weeks\' notice." Oops.', needs: { fun: -15 }, attrs: { eq: -1 }, leave: true, lesson: 'negotiation', tone: 'bad' };
          c.s.wage = Math.round(c.s.wage * 105) / 100;
          return { text: 'They cave, grudgingly, with a small raise. You lost a lot of goodwill getting it.', lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: 'Chicken out and ask about the schedule instead',
        tone: 'neutral',
        resolve: () => ({ text: 'You leave with next week\'s schedule and the same pay. You don\'t get what you don\'t ask for.', lesson: 'negotiation', tone: 'neutral' }),
      },
    ],
  }),

  // ---------- Park / gym ----------
  E({
    id: 'gym_steroids',
    title: 'Faster gains',
    icon: '💉',
    scenes: ['gym'],
    trigger: 'random',
    minAge: 14,
    actorVibe: ['sporty', 'troubled'],
    text: (c) => `${c.actorName} flexes in the mirror. "You want to get big fast? I've got stuff that's not exactly legal. Way better than protein."`,
    choices: [
      {
        label: 'Try it',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: 'Gains at first, then acne, mood swings and a racing heart. Your doctor is alarmed by your bloodwork.', attrs: { physical: -4, appearance: -3, eq: -2 }, money: -80, lesson: 'gymSafety', tone: 'bad' }
            : { text: 'Your arms grow and your temper shortens. You have no idea what you\'re putting in your body.', attrs: { physical: 2, eq: -2 }, money: -80, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: 'Stick with food, sleep and training',
        tone: 'safe',
        resolve: () => ({ text: 'Slower gains, but they\'re yours and they last.', attrs: { physical: 1 }, lesson: 'gymSafety', tone: 'good' }),
      },
      {
        label: 'Ask the trainer about it',
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: 'The trainer explains what steroids do to a growing body and builds you a real program.', attrs: { physical: 2, intelligence: 1 }, lesson: 'gymSafety', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'park_modeling',
    title: 'You could be a model',
    icon: '📷',
    scenes: ['park', 'mall'],
    trigger: 'random',
    minAge: 13,
    maxAge: 20,
    once: true,
    text: () => 'An older stranger approaches with a business card. "You have the look. I\'m scouting. Come to my studio tonight, just you, and bring $200 for headshots."',
    choices: [
      {
        label: 'Go to the "studio"',
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.5)
            ? { text: 'The address is an empty apartment and he won\'t stop insisting you stay. You get out, shaking, and call home.', money: -200, needs: { fun: -20, social: -10 }, leave: true, lesson: 'scam', tone: 'bad' }
            : { text: 'He takes the $200 and some blurry photos. The "agency" stops answering by the next week.', money: -200, lesson: 'scam', tone: 'bad' },
      },
      {
        label: 'Say no and walk to where people are',
        tone: 'safe',
        resolve: () => ({ text: 'Real agencies don\'t charge you up front or ask you to come alone. You tell a parent about it.', attrs: { eq: 1 }, lesson: 'scam', tone: 'good' }),
      },
      {
        label: 'Look up the "agency" on your phone right there',
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: 'No website, no reviews, a scam warning on a forum. When you look up, he\'s already walking away.', attrs: { intelligence: 1, eq: 1 }, lesson: 'scam', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'park_bench_talk',
    title: 'Advice from a stranger',
    icon: '🪑',
    scenes: ['park'],
    trigger: 'action:sitBench',
    actorVibe: ['mentor'],
    text: (c) => `${c.actorName}, an older regular, sits next to you. "Want some advice I wish I'd heard at your age?"`,
    choices: [
      {
        label: 'Sure, listen',
        tone: 'safe',
        resolve: (c) => ({ text: `"Start saving something, anything, now. And pick friends who make you better." ${c.actorName} smiles and feeds the ducks.`, attrs: { intelligence: 1, eq: 1 }, friendship: 5, lesson: 'compound', tone: 'good' }),
      },
      {
        label: 'Put your earbuds in',
        tone: 'neutral',
        resolve: () => ({ text: 'You zone out to music. A nice, empty twenty minutes.', needs: { fun: 4 }, lesson: 'listening', tone: 'neutral' }),
      },
    ],
  }),
];
