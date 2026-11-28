import { tr } from '../../i18n';
import { giveRaise } from '../life';
import { clamp } from '../attributes';
import type { GameEvent } from './types';

const E = (e: GameEvent) => e;

export const TEEN_EVENTS: GameEvent[] = [
  // ---------- Party ----------
  E({
    id: 'party_drink_pressure',
    title: tr("Another round?"),
    icon: '🍺',
    scenes: ['party'],
    trigger: 'random',
    minAge: 14,
    maxAge: 20,
    weight: 3,
    actorVibe: ['party', 'popular'],
    text: (c) => tr("{actorName} pushes a red cup into your hand. \"Come on, everyone's drinking. Don't be weird.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Drink it"),
        tone: 'risky',
        resolve: () => ({
          text: tr("Warm and fizzy. The room gets louder and funnier, and a little less steady."),
          impairment: 20,
          needs: { fun: 12, social: 8 },
          friendship: 3,
          lesson: 'alcohol',
          tone: 'neutral',
        }),
      },
      {
        label: tr("\"I'm good, I'm driving later.\""),
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 35)
            ? { text: tr("{actorName} shrugs and moves on. Nobody actually cares as much as it felt like they would.", { actorName: c.actorName }), attrs: { eq: 2 }, lesson: 'peerPressure', tone: 'good' }
            : { text: tr("{actorName} rolls their eyes and calls you boring. It stings for about five minutes.", { actorName: c.actorName }), needs: { social: -6 }, friendship: -3, attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'neutral' },
      },
      {
        label: tr("Hold the cup, fill it with soda"),
        tone: 'neutral',
        gate: { eq: 40 },
        resolve: (c) => ({
          text: tr("Cup in hand, nobody asks. You stay clear-headed and {actorName} never notices.", { actorName: c.actorName }),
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
    title: tr("Just one hit"),
    icon: '💨',
    scenes: ['party', 'park', 'school'],
    trigger: 'random',
    minAge: 14,
    maxAge: 19,
    weight: 2,
    actorVibe: ['party', 'troubled', 'popular'],
    text: (c) => tr("{actorName} holds out a mango-flavored vape. \"It's basically just air. Try it.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Take a hit"),
        tone: 'risky',
        resolve: (c) => {
          const uses = c.s.firedEventsEver['party_vape'] ?? 0;
          const hooked = !c.s.flags.includes('vapes') && (uses >= 3 || c.bad(0.2));
          return hooked
            ? { text: tr("A head rush, then a weird calm. Lately you catch yourself wanting it before class, after class, before bed."), addFlags: ['vapes'], attrs: { physical: -2 }, money: -20, needs: { fun: 6 }, lesson: 'vaping', tone: 'bad' }
            : { text: tr("You cough, your head spins, and everyone laughs. It tastes like candy and burns like it isn't."), attrs: { physical: -1 }, needs: { fun: 4, social: 4 }, friendship: 2, lesson: 'vaping', tone: 'neutral' };
        },
      },
      {
        label: tr("\"Nah, I'm good.\""),
        tone: 'safe',
        resolve: (c) => ({ text: tr("{actorName} shrugs and pockets it. Easy.", { actorName: c.actorName }), attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'good' }),
      },
      {
        label: tr("Ask how much they spend on pods"),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) => ({
          text: tr("{actorName} does the math out loud and goes quiet. \"...Like forty bucks a week?\" They don't offer again.", { actorName: c.actorName }),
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
    title: tr("Something to relax"),
    icon: '💊',
    scenes: ['party'],
    trigger: 'random',
    minAge: 15,
    maxAge: 22,
    actorVibe: ['troubled', 'party'],
    text: (c) => tr("{actorName} opens a palm with a small blue pill. \"It's just to relax. My cousin gets them. Totally safe.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Take it"),
        tone: 'risky',
        resolve: (c) => {
          if (!c.bad(0.12)) {
            return { text: tr("You feel floaty and slow for a few hours, then hollow. You have no idea what was actually in it."), impairment: 30, attrs: { physical: -2, intelligence: -1 }, lesson: 'luck', tone: 'neutral' };
          }
          if (c.s.impairment > 40 && c.bad(0.05)) {
            return { text: tr("Your breathing slows until it stops. The pill was pressed with fentanyl, and the alcohol already in you made it worse."), death: tr('Overdose on a counterfeit pill'), lesson: 'fentanyl', tone: 'bad' };
          }
          return {
            text: tr("Your lips go blue and the room disappears. A friend calls 911 and paramedics bring you back with naloxone. You wake up in the ER."),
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
        label: tr("Say no"),
        tone: 'safe',
        resolve: (c) => ({ text: tr("\"I'm good.\" {actorName} shrugs. Pills that don't come from a pharmacy are a coin flip you don't need.", { actorName: c.actorName }), attrs: { eq: 1 }, lesson: 'fentanyl', tone: 'good' }),
      },
      {
        label: tr("Tell them pills like that are often fentanyl"),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 50)
            ? { text: tr("{actorName} goes pale and flushes the pill. \"I didn't know.\" You might have just saved their life.", { actorName: c.actorName }), attrs: { eq: 3 }, friendship: 6, lesson: 'fentanyl', tone: 'good' }
            : { text: tr("{actorName} tells you to chill. At least you said it. Maybe it sticks later.", { actorName: c.actorName }), attrs: { eq: 2 }, friendship: -2, lesson: 'fentanyl', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'party_drunk_driver',
    title: tr("Ride home"),
    icon: '🚗',
    scenes: ['party', 'pub'],
    trigger: 'random',
    minAge: 15,
    weight: 2,
    actorVibe: ['party', 'popular', 'sporty'],
    when: (s) => s.clock >= 21 * 60 || s.clock < 4 * 60,
    text: (c) => tr("{actorName} jingles their keys, slurring a little. \"I'm totally fine. Get in, I'll drop you off.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Get in the car"),
        tone: 'risky',
        resolve: (c) => {
          if (!c.bad(0.15)) return { text: tr("The car drifts over the line twice. You get home and sit shaking on your bed."), leave: true, lesson: 'luck', tone: 'neutral' };
          if (c.bad(0.04)) return { text: tr("The car leaves the road at the curve. Nobody survives the crash."), death: tr('Crash with an impaired driver'), lesson: 'drunkDriving', tone: 'bad' };
          return { text: tr("Headlights, a curb, a crunch of metal. You wake up in the ER with a broken arm and a lot of explaining to do."), attrs: { physical: -6 }, addFlags: ['injured'], needs: { energy: -25 }, money: -300, leave: true, lesson: 'drunkDriving', tone: 'bad' };
        },
      },
      {
        label: tr("Call a parent for a ride"),
        tone: 'safe',
        resolve: () => ({ text: tr("The call is awkward. The car ride home is quiet. Your parent hugs you a little too long at the door."), needs: { social: -4 }, attrs: { eq: 2 }, leave: true, lesson: 'drunkDriving', tone: 'good' }),
      },
      {
        label: tr("Take their keys and get everyone a cab"),
        tone: 'safe',
        gate: { eq: 50 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: tr("You palm the keys with a joke and order a ride. {actorName} thanks you the next morning, hungover and embarrassed.", { actorName: c.actorName }), attrs: { eq: 4 }, friendship: 8, money: -15, leave: true, lesson: 'drunkDriving', tone: 'good' }
            : { text: tr("{actorName} snatches the keys back, annoyed, but you talk them into crashing on the couch instead.", { actorName: c.actorName }), attrs: { eq: 3 }, friendship: -2, lesson: 'drunkDriving', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'party_upstairs',
    title: tr("Something feels wrong"),
    icon: '🛑',
    scenes: ['party'],
    trigger: 'random',
    minAge: 14,
    maxAge: 22,
    once: true,
    actorVibe: ['kind', 'studious', 'popular', 'sporty'],
    text: (c) => tr("{actorName} can barely stand. An older guest has an arm around them and is steering them toward the stairs. They're not really answering him.", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Not your business"),
        tone: 'risky',
        resolve: (c) => ({ text: tr("You look away. On Monday {actorName} won't meet anyone's eyes, and you wonder about it for a long time.", { actorName: c.actorName }), attrs: { eq: -3 }, friendship: -6, lesson: 'consent', tone: 'bad' }),
      },
      {
        label: tr("Interrupt: \"Hey! I've been looking for you.\""),
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 40)
            ? { text: tr("You step between them with a fake reason. The guy backs off. {actorName} leans on you, relieved.", { actorName: c.actorName }), attrs: { eq: 4 }, friendship: 12, lesson: 'consent', tone: 'good' }
            : { text: tr("He tells you to get lost. You don't move, and a couple of people turn to look. He leaves. {actorName} is safe.", { actorName: c.actorName }), attrs: { eq: 3 }, friendship: 10, needs: { social: -4 }, lesson: 'consent', tone: 'good' },
      },
      {
        label: tr("Get their friends and stay with them"),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) => ({
          text: tr("You round up {actorName}'s friends, get them water and stay until a ride shows up. Someone that drunk can't consent to anything.", { actorName: c.actorName }),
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
    title: tr("Pressure"),
    icon: '🤝',
    scenes: ['party', 'home'],
    trigger: 'random',
    minAge: 15,
    maxAge: 21,
    when: (s) => s.npcs.some((n) => n.dating),
    actorVibe: ['party', 'popular', 'sporty', 'kind', 'troubled', 'studious'],
    text: (c) => tr("In a quiet room, {actorName} pulls you close. \"If you really liked me, you'd want to. Nobody has protection, but it'll be fine.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("\"I'm not ready. That's a no.\""),
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 40)
            ? { text: tr("{actorName} nods, a little embarrassed, and you go back downstairs together. Someone worth being with hears a no.", { actorName: c.actorName }), attrs: { eq: 3 }, romance: 2, lesson: 'consent', tone: 'good' }
            : { text: tr("{actorName} sulks the rest of the night. It hurts, but someone who guilt-trips you over a no is showing you who they are.", { actorName: c.actorName }), attrs: { eq: 2 }, romance: -8, needs: { social: -6 }, lesson: 'consent', tone: 'neutral' },
      },
      {
        label: tr("Suggest slowing down and just talking"),
        tone: 'safe',
        gate: { eq: 50 },
        resolve: (c) => ({
          text: tr("You talk for an hour about what you both actually want. {actorName} admits they felt pressured by friends too.", { actorName: c.actorName }),
          attrs: { eq: 4 },
          romance: 8,
          needs: { social: 10 },
          lesson: 'consent',
          tone: 'good',
        }),
      },
      {
        label: tr("Go along with it"),
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.12)) return { text: tr("Weeks later, two lines on a test. Everything you had planned for the next few years just changed."), addFlags: ['teenParent'], attrs: { eq: 1 }, needs: { fun: -20 }, lesson: 'safeSex', tone: 'bad' };
          if (c.bad(0.1)) return { text: tr("A few weeks later something is definitely wrong. The clinic visit is mortifying, and the diagnosis is yours to manage now."), addFlags: ['sti'], attrs: { physical: -2 }, needs: { fun: -12 }, lesson: 'safeSex', tone: 'bad' };
          return { text: tr("You go along with it. Afterward you feel strange, like you skipped a decision instead of making one."), romance: 4, needs: { fun: -4 }, lesson: 'luck', tone: 'neutral' };
        },
      },
    ],
  }),
  E({
    id: 'party_blurry',
    title: tr("Everything is blurry"),
    icon: '🌀',
    scenes: ['party', 'pub'],
    trigger: 'random',
    weight: 4,
    when: (s) => s.impairment > 50,
    text: () => tr("The music is a wall of sound. Faces swim. Someone is chanting your name from the roof, and the pool glows below."),
    choices: [
      {
        label: tr("Jump off the roof into the pool"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: tr("You clip the edge. The pain arrives a second after the cold water. Ambulance lights end the party."), attrs: { physical: -6 }, addFlags: ['injured'], money: -400, leave: true, lesson: 'alcohol', tone: 'bad' }
            : { text: tr("You hit the water dead center and the crowd screams. Your heart is pounding way too hard."), needs: { fun: 15, social: 8 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: tr("Post a story of you dancing on the table"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.5)
            ? { text: tr("You wake up to 40 notifications. Your coach saw it. So did your grandma."), attrs: { appearance: -2 }, needs: { social: -10 }, lesson: 'digitalFootprint', tone: 'bad' }
            : { text: tr("You delete it the next morning before many people see. Probably."), needs: { fun: 5 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: tr("Find water and a quiet couch"),
        tone: 'safe',
        resolve: () => ({ text: tr("You sit, sip water, and let the room slow down. The night ends boring. Boring is good."), impairment: -15, needs: { energy: 5 }, lesson: 'alcohol', tone: 'good' }),
      },
      {
        label: tr("Text a friend to take you home"),
        tone: 'safe',
        resolve: () => ({ text: tr("Your friend shows up in ten minutes, no questions asked, and walks you to the door."), impairment: -5, attrs: { eq: 1 }, leave: true, lesson: 'drunkDriving', tone: 'good' }),
      },
    ],
  }),

  // ---------- Pub ----------
  E({
    id: 'pub_spiked',
    title: tr("Your drink tastes off"),
    icon: '🍸',
    scenes: ['pub', 'party'],
    trigger: 'action:leaveDrink',
    minAge: 14,
    weight: 2,
    text: () => tr("You come back from the dance floor and finish your drink. It tastes salty and the floor starts to tilt way faster than one drink should."),
    choices: [
      {
        label: tr("Tell a friend right now that something is wrong"),
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 35)
            ? { text: tr("Your friend takes one look at you, grabs your coat and gets you into a cab with them. They stay with you all night."), impairment: 25, needs: { energy: -20 }, leave: true, lesson: 'spiking', tone: 'good' }
            : { text: tr("The words come out wrong, but your friend gets it. They tell the bartender and get you outside to safety."), impairment: 35, needs: { energy: -25 }, leave: true, lesson: 'spiking', tone: 'neutral' },
      },
      {
        label: tr("Tell the bartender or staff"),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: () => ({ text: tr("Staff sit you in the back, call a ride and check the cameras. You are safe, shaken and furious."), impairment: 25, needs: { energy: -20 }, leave: true, lesson: 'spiking', tone: 'good' }),
      },
      {
        label: tr("Shake it off and keep dancing"),
        tone: 'risky',
        resolve: () => ({ text: tr("The lights smear into streaks and the next hours are just missing."), impairment: 60, next: 'pub_spiked_wake', lesson: 'spiking', tone: 'bad' }),
      },
    ],
  }),
  E({
    id: 'pub_spiked_wake',
    title: tr("Missing hours"),
    icon: '🌫️',
    scenes: ['pub', 'party'],
    trigger: 'random',
    weight: 0,
    when: (s) => s.impairment > 50,
    text: () => tr("You wake up at home, still dressed, with no idea how you got there. Your phone has twelve missed calls."),
    choices: [
      {
        label: tr("Tell a parent and get checked by a doctor"),
        tone: 'safe',
        resolve: () => ({ text: tr("It is the hardest conversation you have ever had. The doctor runs tests and a counselor helps you make sense of it. None of this was your fault."), attrs: { eq: 3 }, needs: { energy: -20, fun: -15 }, lesson: 'spiking', tone: 'neutral', leave: true }),
      },
      {
        label: tr("Call the friend who left with you"),
        tone: 'safe',
        resolve: () => ({ text: tr("They found you outside and got you home. You owe them more than you can say."), needs: { social: 8, energy: -15 }, attrs: { eq: 2 }, lesson: 'spiking', tone: 'neutral', leave: true }),
      },
      {
        label: tr("Pretend it never happened"),
        tone: 'risky',
        resolve: () => ({ text: tr("You bury it. It surfaces anyway, at 3 a.m., for weeks."), needs: { fun: -20, energy: -20 }, attrs: { eq: -2 }, lesson: 'mentalHealth', tone: 'bad', leave: true }),
      },
    ],
  }),
  E({
    id: 'pub_stranger_drink',
    title: tr("On the house"),
    icon: '🥃',
    scenes: ['pub'],
    trigger: 'random',
    minAge: 18,
    text: () => tr("A charming stranger slides a drink across the bar. \"Got you one. Already paid for it.\""),
    choices: [
      {
        label: tr("Drink it"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.12)
            ? { text: tr("Twenty minutes later your legs feel like rubber."), impairment: 30, lesson: 'spiking', tone: 'bad', next: 'pub_spiked' }
            : { text: tr("It is just a drink. You chat for a bit and the stranger drifts off."), impairment: 18, needs: { fun: 6, social: 6 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: tr("\"Thanks, but I'll order my own.\""),
        tone: 'safe',
        resolve: () => ({ text: tr("You order your own and watch the bartender pour it. The stranger loses interest fast."), money: -8, needs: { social: 4 }, lesson: 'spiking', tone: 'good' }),
      },
      {
        label: tr("Walk up to the bar with them so you see it poured"),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: () => ({ text: tr("You keep it friendly and keep your eyes on the glass. Fair trade, no risk."), impairment: 15, needs: { social: 8 }, attrs: { eq: 1 }, lesson: 'spiking', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'pub_fake_id',
    title: tr("The bouncer squints"),
    icon: '🪪',
    scenes: ['pub'],
    trigger: 'random',
    minAge: 16,
    maxAge: 17,
    weight: 3,
    text: () => tr("The bouncer holds your fake ID up to the light, then looks at you for a long second."),
    choices: [
      {
        label: tr("Argue that it's real"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.3)
            ? { text: tr("He confiscates it and the police are called. A fake-ID charge is now on your record."), addFlags: ['record'], money: -150, leave: true, lesson: 'theft', tone: 'bad' }
            : { text: tr("He tosses it in a bin and points at the door. You're out the $60 you paid for it."), money: -60, leave: true, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: tr("Apologize and leave"),
        tone: 'safe',
        resolve: () => ({ text: tr("He keeps the ID but lets you walk. You head home early, embarrassed but clean."), leave: true, attrs: { eq: 1 }, lesson: 'theft', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'pub_fight',
    title: tr("Tension at the bar"),
    icon: '👊',
    scenes: ['pub', 'party'],
    trigger: 'random',
    minAge: 16,
    actorVibe: ['sporty', 'party', 'troubled'],
    text: (c) => tr("Someone shoves {actorName}. Voices rise. {actorName2} looks at you: \"You got my back?\"", { actorName: c.actorName, actorName2: c.actorName }),
    choices: [
      {
        label: tr("Jump in"),
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.3)) return { text: tr("A bottle breaks. Security, then police. You leave with stitches and a charge."), attrs: { physical: -5 }, addFlags: ['injured', 'record'], money: -250, leave: true, lesson: 'peer', tone: 'bad' };
          if (c.bad(0.3)) return { text: tr("A fist catches your eye. It swells shut by morning."), attrs: { physical: -3, appearance: -2 }, friendship: 4, leave: true, lesson: 'peer', tone: 'bad' };
          return { text: tr("Security breaks it up before anything lands. Your heart pounds for an hour."), friendship: 4, leave: true, lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: tr("Walk away"),
        tone: 'safe',
        resolve: () => ({ text: tr("You step outside. Two minutes later the police roll up. You are glad to be on the sidewalk."), attrs: { eq: 1 }, friendship: -3, lesson: 'peer', tone: 'good' }),
      },
      {
        label: tr("Pull your friend out with a joke"),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: tr("\"He's not worth the bail money.\" {actorName} laughs despite themself and you both walk out.", { actorName: c.actorName }), attrs: { eq: 3 }, friendship: 8, leave: true, lesson: 'peer', tone: 'good' }
            : { text: tr("{actorName} shakes you off, but you grab a bouncer who ends it fast. No one gets hurt.", { actorName: c.actorName }), attrs: { eq: 2 }, friendship: 2, lesson: 'peer', tone: 'neutral' },
      },
    ],
  }),

  // ---------- School ----------
  E({
    id: 'school_cheat',
    title: tr("Wandering eyes"),
    icon: '📝',
    scenes: ['school'],
    trigger: 'action:takeTest',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['studious'],
    text: (c) => tr("Halfway through the test you blank. {actorName}'s paper is right there, answers in neat handwriting.", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Copy a few answers"),
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.3)) {
            c.s.gpa = clamp(c.s.gpa - 0.3, 0, 4);
            return { text: tr("The teacher was watching the whole time. Zero on the test, a call home, and a note in your file."), addFlags: ['cheated'], attrs: { eq: -1 }, needs: { fun: -15 }, lesson: 'cheating', tone: 'bad' };
          }
          c.s.gpa = clamp(c.s.gpa + 0.05, 0, 4);
          return { text: tr("You get a B. You also still don't understand the material that's on the final."), attrs: { intelligence: -1 }, lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: tr("Do your best on your own"),
        tone: 'safe',
        resolve: (c) =>
          c.check('intelligence', 45)
            ? { text: tr("You work it out from what you do remember. It is enough."), attrs: { intelligence: 2 }, lesson: 'cheating', tone: 'good' }
            : { text: tr("You leave two blank. A lower grade, but it is honestly yours, and now you know what to study."), attrs: { intelligence: 1 }, lesson: 'education', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'school_test',
    title: tr("Test day"),
    icon: '✏️',
    scenes: ['school'],
    trigger: 'action:takeTest',
    weight: 3,
    text: () => tr("The test lands face down on your desk. Pencils start scratching."),
    choices: [
      {
        label: tr("Work carefully, check every answer"),
        tone: 'safe',
        resolve: (c) => {
          const pass = c.check('intelligence', 45);
          c.s.gpa = clamp(c.s.gpa + (pass ? 0.12 : -0.08), 0, 4);
          return pass
            ? { text: tr("You finish with five minutes to spare. When it comes back: an A-minus."), attrs: { intelligence: 2, eq: 1 }, lesson: 'education', tone: 'good' }
            : { text: tr("Half of it might as well be in another language. A D. Time to change how you study."), needs: { fun: -10 }, lesson: 'sleep', tone: 'bad' };
        },
      },
      {
        label: tr("Rush through it to be done"),
        tone: 'risky',
        resolve: (c) => {
          const pass = c.check('intelligence', 60);
          c.s.gpa = clamp(c.s.gpa + (pass ? 0.04 : -0.12), 0, 4);
          return pass
            ? { text: tr("You fly through and somehow pull a B. Careless mistakes cost you the A."), lesson: 'luck', tone: 'neutral' }
            : { text: tr("Careless errors everywhere. A low C that you didn't need to get."), needs: { fun: -6 }, lesson: 'education', tone: 'bad' };
        },
      },
    ],
  }),
  E({
    id: 'school_bullying',
    title: tr("At the lockers"),
    icon: '🚪',
    scenes: ['school'],
    trigger: 'action:locker',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['studious', 'kind', 'troubled'],
    text: (c) => tr("A group has {actorName} pinned against a locker, knocking their books down and filming it.", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Keep walking"),
        tone: 'neutral',
        resolve: (c) => ({ text: tr("You keep walking. The video gets passed around later. {actorName} eats lunch alone for weeks.", { actorName: c.actorName }), attrs: { eq: -2 }, friendship: -5, lesson: 'bullying', tone: 'bad' }),
      },
      {
        label: tr("Go get a teacher"),
        tone: 'safe',
        resolve: (c) => ({ text: tr("A teacher arrives in under a minute and the group scatters. {actorName} mouths \"thank you.\"", { actorName: c.actorName }), attrs: { eq: 2 }, friendship: 6, lesson: 'bullying', tone: 'good' }),
      },
      {
        label: tr("Step in and help them up"),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: tr("\"Come on, we're late.\" You help {actorName} gather their books. The group loses interest without an audience.", { actorName: c.actorName }), attrs: { eq: 4 }, friendship: 12, lesson: 'bullying', tone: 'good' }
            : { text: tr("They mock you too, but they leave. {actorName} isn't alone anymore, and that matters.", { actorName: c.actorName }), attrs: { eq: 3 }, friendship: 10, needs: { social: -5 }, lesson: 'bullying', tone: 'good' },
      },
      {
        label: tr("Laugh along"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.3)
            ? { text: tr("You are in the video too. The principal sees it. Three-day suspension."), addFlags: ['suspended'], attrs: { eq: -3 }, friendship: -15, lesson: 'bullying', tone: 'bad' }
            : { text: tr("The group nods at you. {actorName} sees you laughing and never forgets it.", { actorName: c.actorName }), attrs: { eq: -3 }, friendship: -15, needs: { social: 4 }, lesson: 'peer', tone: 'bad' },
      },
    ],
  }),
  E({
    id: 'school_dealer',
    title: tr("Behind the gym"),
    icon: '🌿',
    scenes: ['school', 'park'],
    trigger: 'random',
    minAge: 14,
    maxAge: 19,
    actorVibe: ['troubled'],
    text: (c) => tr("{actorName} waves you over behind the gym. \"Need something for finals? Focus pills, edibles, whatever. Friend price.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Buy some \"focus pills\""),
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.15)) return { text: tr("Your heart races for hours and you can't sleep. Two weeks later you are buying more just to feel normal."), addFlags: ['addicted'], money: -40, attrs: { physical: -3 }, needs: { energy: -20 }, lesson: 'addiction', tone: 'bad' };
          if (c.bad(0.15)) return { text: tr("A teacher sees the hand-off. Suspension, a search of your locker, a talk with the police."), addFlags: ['suspended', 'record'], money: -40, lesson: 'theft', tone: 'bad' };
          return { text: tr("You cram all night, jittery and wired, and crash hard the next day. Who knows what was in them."), money: -40, needs: { energy: -20 }, lesson: 'fentanyl', tone: 'neutral' };
        },
      },
      {
        label: tr("Walk away"),
        tone: 'safe',
        resolve: () => ({ text: tr("You keep walking. Finals will be hard either way, and at least this way your brain is your own."), attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'school_friend_crisis',
    title: tr("A heavy conversation"),
    icon: '🫂',
    scenes: ['school', 'park', 'home'],
    trigger: 'random',
    minAge: 13,
    once: true,
    actorVibe: ['kind', 'troubled', 'studious'],
    text: (c) => tr("{actorName} has been quiet for weeks. Today they say, barely audible: \"Sometimes I don't see the point of anything anymore.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("\"Cheer up, it's not that bad!\""),
        tone: 'neutral',
        resolve: (c) => ({ text: tr("{actorName} forces a smile and changes the subject. They don't bring it up again.", { actorName: c.actorName }), friendship: -3, lesson: 'listening', tone: 'bad' }),
      },
      {
        label: tr("Listen, and ask how long they've felt this way"),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: (c) => ({ text: tr("You just listen. {actorName} talks for a long time and then exhales like they've been holding it for months.", { actorName: c.actorName }), attrs: { eq: 4 }, friendship: 12, lesson: 'listening', tone: 'good' }),
      },
      {
        label: tr("Offer to go with them to the counselor, and share 988"),
        tone: 'safe',
        gate: { eq: 50 },
        resolve: (c) =>
          c.check('eq', 45)
            ? { text: tr("You walk with {actorName} to the counselor's office. They save 988 in their phone. Getting help is not a weakness.", { actorName: c.actorName }), attrs: { eq: 5 }, friendship: 18, lesson: 'mentalHealth', tone: 'good' }
            : { text: tr("{actorName} isn't ready today, but they take the number. You tell a trusted adult you're worried, and check in again tomorrow.", { actorName: c.actorName }), attrs: { eq: 4 }, friendship: 10, lesson: 'mentalHealth', tone: 'good' },
      },
      {
        label: tr("Promise to keep it secret"),
        tone: 'risky',
        resolve: (c) => ({ text: tr("{actorName} thanks you, but carrying this alone scares you. Some secrets are too heavy to keep. Telling a trusted adult is the right call.", { actorName: c.actorName }), friendship: 4, needs: { fun: -10 }, lesson: 'mentalHealth', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'school_skip',
    title: tr("Ditch with us?"),
    icon: '🏃',
    scenes: ['school'],
    trigger: 'action:goofOff',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['party', 'popular', 'troubled'],
    text: (c) => tr("{actorName} jerks a thumb at the exit. \"We're skipping fourth period. Mall. You in?\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Skip"),
        tone: 'risky',
        resolve: (c) => {
          c.s.gpa = clamp(c.s.gpa - 0.05, 0, 4);
          return c.bad(0.3)
            ? { text: tr("The attendance office calls home before you even reach the mall. Detention and a grounded weekend."), needs: { fun: -10 }, friendship: 4, leave: true, lesson: 'education', tone: 'bad' }
            : { text: tr("A fun afternoon of nothing. You miss a quiz you'll have to make up."), needs: { fun: 15, social: 10 }, friendship: 5, leave: true, lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: tr("\"Can't, test next week.\""),
        tone: 'safe',
        resolve: () => ({ text: tr("They leave without you. Class is boring but you pick up exactly what's on the test."), attrs: { intelligence: 1 }, lesson: 'education', tone: 'good' }),
      },
      {
        label: tr("Suggest hanging out after school instead"),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: (c) => ({ text: tr("{actorName} shrugs: \"Fine, nerd. After school.\" You get both.", { actorName: c.actorName }), attrs: { eq: 2 }, friendship: 3, lesson: 'peerPressure', tone: 'good' }),
      },
    ],
  }),

  // ---------- Home / online ----------
  E({
    id: 'home_sexting',
    title: tr("Send a pic?"),
    icon: '📸',
    scenes: ['home'],
    trigger: 'action:scroll',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['popular', 'party', 'sporty', 'troubled', 'kind', 'studious'],
    text: (c) => tr("A message from {actorName}: \"send me something 😏 just for me, I promise I'll delete it\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Send a photo"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: tr("Two weeks later the photo is in a group chat with half the school. It isn't yours anymore."), addFlags: ['leakedPhoto'], attrs: { appearance: -2, eq: -1 }, needs: { social: -25, fun: -20 }, romance: -20, lesson: 'digitalFootprint', tone: 'bad' }
            : { text: tr("Nothing happens, as far as you know. You have no way to check where it went."), romance: 4, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: tr("\"Not happening.\" Block if they push."),
        tone: 'safe',
        resolve: (c) => ({ text: tr("{actorName} sends a sulky emoji, then nothing. Anyone who pressures you for a photo isn't safe to send one to.", { actorName: c.actorName }), attrs: { eq: 1 }, romance: -2, lesson: 'digitalFootprint', tone: 'good' }),
      },
      {
        label: tr("Send a meme of a potato instead"),
        tone: 'safe',
        gate: { eq: 40 },
        resolve: (c) => ({ text: tr("{actorName} replies \"lol ok fair.\" The moment passes without anyone getting hurt.", { actorName: c.actorName }), attrs: { eq: 2 }, romance: 3, needs: { fun: 4 }, lesson: 'digitalFootprint', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'home_doomscroll',
    title: tr("Everyone else's life"),
    icon: '📱',
    scenes: ['home'],
    trigger: 'action:scroll',
    weight: 2,
    text: () => tr("Beach trips, new cars, perfect skin, perfect friends. It's 1 a.m. and you feel worse every swipe."),
    choices: [
      {
        label: tr("Keep scrolling"),
        tone: 'risky',
        resolve: () => ({ text: tr("Two more hours vanish. You go to bed tired and feeling like you're losing a race nobody told you about."), needs: { energy: -15, fun: -8 }, attrs: { appearance: -1 }, addFlags: ['skippedSleep'], lesson: 'socialMedia', tone: 'bad' }),
      },
      {
        label: tr("Put the phone in another room"),
        tone: 'safe',
        resolve: () => ({ text: tr("The urge to check lasts about four minutes. Then you sleep better than you have in weeks."), needs: { energy: 10 }, attrs: { eq: 1 }, lesson: 'sleep', tone: 'good' }),
      },
      {
        label: tr("Mute the accounts that make you feel bad"),
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: tr("Thirty mutes later, your feed is friends, dogs and a guy who restores old furniture. Much better."), needs: { fun: 6 }, attrs: { eq: 2 }, lesson: 'socialMedia', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'home_crypto_ad',
    title: tr("Get rich quick"),
    icon: '🎰',
    scenes: ['home'],
    trigger: 'action:scroll',
    minAge: 14,
    text: () => tr("A slick ad: \"Teens are making $500/day with this betting app! Free $20 bonus, deposit now!\""),
    choices: [
      {
        label: tr("Deposit $50"),
        tone: 'risky',
        resolve: (c) =>
          c.r() < 0.3
            ? { text: tr("You win $80 on your first bet. It feels amazing. That feeling is exactly how they hook you."), money: 30, needs: { fun: 10 }, lesson: 'gambling', tone: 'neutral' }
            : { text: tr("The bonus has a catch and the $50 is gone by midnight. You almost deposit more to win it back."), money: -50, needs: { fun: -8 }, lesson: 'gambling', tone: 'bad' },
      },
      {
        label: tr("Scroll past"),
        tone: 'safe',
        resolve: () => ({ text: tr("Another ad. Another skip. The house always wins."), lesson: 'gambling', tone: 'good' }),
      },
      {
        label: tr("Look up the app's reviews first"),
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: tr("Hundreds of reviews from people who couldn't withdraw. You report the ad."), attrs: { intelligence: 1 }, lesson: 'scam', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'home_scam_dm',
    title: tr("You've been selected!"),
    icon: '🎣',
    scenes: ['home'],
    trigger: 'action:scroll',
    text: () => tr("A DM from a verified-looking account: \"Congrats! You won a gaming PC. Just pay $30 shipping and confirm your login to claim.\""),
    choices: [
      {
        label: tr("Pay and log in"),
        tone: 'risky',
        resolve: () => ({ text: tr("No PC. Your account starts spamming the same scam to all your friends. The $30 is gone."), money: -30, needs: { social: -10 }, lesson: 'scam', tone: 'bad' }),
      },
      {
        label: tr("Ignore it"),
        tone: 'safe',
        resolve: () => ({ text: tr("You didn't enter any contest. Delete."), lesson: 'scam', tone: 'good' }),
      },
      {
        label: tr("Report it and warn your friends"),
        tone: 'safe',
        gate: { eq: 35 },
        resolve: () => ({ text: tr("Your warning saves two friends who got the same message."), attrs: { eq: 1 }, needs: { social: 4 }, lesson: 'scam', tone: 'good' }),
      },
    ],
  }),

  // ---------- Mall ----------
  E({
    id: 'mall_shoplift',
    title: tr("Dare you"),
    icon: '🚨',
    scenes: ['mall'],
    trigger: 'action:browse',
    minAge: 13,
    maxAge: 19,
    actorVibe: ['party', 'troubled', 'popular'],
    text: (c) => tr("{actorName} grins and nods at a rack of sunglasses. \"Bet you won't just walk out with a pair.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Pocket them"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: tr("Loss prevention stops you at the door. Police, a parent pick-up and a theft charge, for a $20 item."), addFlags: ['record'], money: -100, needs: { fun: -15 }, leave: true, lesson: 'theft', tone: 'bad' }
            : { text: tr("You walk out, heart hammering. {actorName} cheers. The glasses look cheap in the car.", { actorName: c.actorName }), friendship: 4, needs: { fun: 6 }, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: tr("Laugh it off and keep browsing"),
        tone: 'safe',
        resolve: (c) => ({ text: tr("\"Not worth it.\" {actorName} calls you lame, then forgets about it five minutes later.", { actorName: c.actorName }), attrs: { eq: 1 }, lesson: 'peerPressure', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'mall_impulse',
    title: tr("Limited drop"),
    icon: '🛍️',
    scenes: ['mall'],
    trigger: 'action:browse',
    weight: 2,
    text: () => tr("Sneakers you've never heard of are \"selling out today only\" for $140. A line is forming."),
    choices: [
      {
        label: tr("Buy them"),
        tone: 'risky',
        resolve: (c) =>
          c.s.money >= 140
            ? { text: tr("Fun for a day. By next week they're just shoes, and that money is gone."), money: -140, attrs: { appearance: 1 }, needs: { fun: 10 }, lesson: 'impulse', tone: 'neutral' }
            : { text: tr("Your card declines in front of the whole line. Mortifying, but it saved you $140."), needs: { social: -6 }, lesson: 'impulse', tone: 'neutral' },
      },
      {
        label: tr("Sleep on it"),
        tone: 'safe',
        resolve: () => ({ text: tr("By tomorrow you don't even want them. $140 still in your pocket."), attrs: { intelligence: 1 }, lesson: 'impulse', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'mall_credit_card',
    title: tr("Free T-shirt with sign-up"),
    icon: '💳',
    scenes: ['mall'],
    trigger: 'random',
    minAge: 18,
    when: (s) => !s.flags.includes('creditCard'),
    text: () => tr("A booth offers a free hoodie and a $1,500 credit card. \"Takes thirty seconds, builds your credit!\""),
    choices: [
      {
        label: tr("Sign up and treat yourself"),
        tone: 'risky',
        resolve: (c) => {
          c.s.holdings.debt += 600;
          return { text: tr("New phone case, new jacket, dinner out. $600 on the card at 27% interest. The minimum payment looks so small."), addFlags: ['creditCard'], attrs: { appearance: 1 }, needs: { fun: 12 }, lesson: 'debt', tone: 'bad' };
        },
      },
      {
        label: tr("Sign up, use it only for gas, pay in full monthly"),
        tone: 'safe',
        gate: { intelligence: 45 },
        resolve: () => ({ text: tr("Autopay set to the full balance. Your credit score quietly climbs and you never pay a cent of interest."), addFlags: ['creditCard'], attrs: { intelligence: 2 }, lesson: 'debt', tone: 'good' }),
      },
      {
        label: tr("Take a pamphlet, decline the card"),
        tone: 'safe',
        resolve: () => ({ text: tr("No hoodie, no debt. You read the fine print at home: 27% APR. Yikes."), attrs: { intelligence: 1 }, lesson: 'debt', tone: 'good' }),
      },
    ],
  }),

  // ---------- Work ----------
  E({
    id: 'work_rude_customer',
    title: tr("The customer is always..."),
    icon: '😤',
    scenes: ['work'],
    trigger: 'action:shift',
    weight: 2,
    text: () => tr("A customer slams their coffee down. \"This is WRONG. Are you stupid? Get me your manager.\""),
    choices: [
      {
        label: tr("Snap back"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.4)
            ? { text: tr("Your manager hears the whole thing. You're sent home without pay for the rest of the shift."), money: -40, attrs: { eq: -2 }, leave: true, lesson: 'work', tone: 'bad' }
            : { text: tr("It feels great for a second. Your manager gives you a long look."), attrs: { eq: -1 }, lesson: 'work', tone: 'neutral' },
      },
      {
        label: tr("Apologize and remake it"),
        tone: 'safe',
        resolve: () => ({ text: tr("You remake it with a calm smile. They leave grumbling but don't complain."), attrs: { eq: 2 }, lesson: 'work', tone: 'good' }),
      },
      {
        label: tr("Stay calm, acknowledge their frustration, fix it fast"),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: (c) =>
          c.check('eq', 50)
            ? { text: tr("\"That's frustrating, let me fix it right now.\" They soften and leave a $5 tip. Your manager noticed."), money: 5, attrs: { eq: 3 }, lesson: 'work', tone: 'good' }
            : { text: tr("They stay rude, but you stay steady. Your manager thanks you afterward."), attrs: { eq: 3 }, lesson: 'work', tone: 'good' },
      },
    ],
  }),
  E({
    id: 'work_stay_late',
    title: tr("Can you stay late?"),
    icon: '⏰',
    scenes: ['work'],
    trigger: 'action:shift',
    text: () => tr("Your boss catches you clocking out. \"Someone called in sick. Can you stay three more hours?\" You have a test tomorrow."),
    choices: [
      {
        label: tr("Stay"),
        tone: 'neutral',
        resolve: () => ({ text: tr("Extra cash and your boss owes you one. You'll study on four hours of sleep."), money: 45, needs: { energy: -20 }, addFlags: ['skippedSleep'], lesson: 'sleep', tone: 'neutral' }),
      },
      {
        label: tr("Explain you have a test and offer to cover this weekend instead"),
        tone: 'safe',
        gate: { eq: 35 },
        resolve: () => ({ text: tr("Your boss respects the counter-offer. Weekend shift it is."), attrs: { eq: 2 }, lesson: 'negotiation', tone: 'good' }),
      },
      {
        label: tr("Just say no"),
        tone: 'safe',
        resolve: (c) =>
          c.check('eq', 35)
            ? { text: tr("\"No worries, I'll find someone.\" Your evening is yours."), lesson: 'burnout', tone: 'good' }
            : { text: tr("Your boss sighs loudly. You go home anyway. Boundaries feel awkward at first."), attrs: { eq: 1 }, lesson: 'burnout', tone: 'neutral' },
      },
    ],
  }),
  E({
    id: 'work_ask_raise',
    title: tr("The raise talk"),
    icon: '💰',
    scenes: ['work'],
    trigger: 'action:askRaise',
    weight: 5,
    text: () => tr("Your manager leans back. \"So, you wanted to talk?\""),
    choices: [
      {
        label: tr("Lay out what you've done: on time, trained new hires, covered shifts"),
        tone: 'safe',
        resolve: (c) => {
          if (!c.check('eq', 45)) return { text: tr("\"Not yet, but keep this up and we'll revisit in three months.\" Now you know exactly what to work on."), attrs: { eq: 2 }, lesson: 'negotiation', tone: 'neutral' };
          giveRaise(c.s, 0.1);
          return { text: tr("\"Honestly, you're right.\" A 10% raise starting next paycheck, plus a little back pay."), money: 60, attrs: { eq: 2 }, lesson: 'negotiation', tone: 'good' };
        },
      },
      {
        label: tr("Say you'll quit if you don't get one"),
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.5)) return { text: tr("\"Then I guess this is your two weeks' notice.\" Oops."), needs: { fun: -15 }, attrs: { eq: -1 }, leave: true, lesson: 'negotiation', tone: 'bad' };
          giveRaise(c.s, 0.05);
          return { text: tr("They cave, grudgingly, with a small raise. You lost a lot of goodwill getting it."), lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: tr("Chicken out and ask about the schedule instead"),
        tone: 'neutral',
        resolve: () => ({ text: tr("You leave with next week's schedule and the same pay. You don't get what you don't ask for."), lesson: 'negotiation', tone: 'neutral' }),
      },
    ],
  }),

  // ---------- Park / gym ----------
  E({
    id: 'gym_steroids',
    title: tr("Faster gains"),
    icon: '💉',
    scenes: ['gym'],
    trigger: 'random',
    minAge: 14,
    actorVibe: ['sporty', 'troubled'],
    text: (c) => tr("{actorName} flexes in the mirror. \"You want to get big fast? I've got stuff that's not exactly legal. Way better than protein.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Try it"),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.35)
            ? { text: tr("Gains at first, then acne, mood swings and a racing heart. Your doctor is alarmed by your bloodwork."), attrs: { physical: -4, appearance: -3, eq: -2 }, money: -80, lesson: 'gymSafety', tone: 'bad' }
            : { text: tr("Your arms grow and your temper shortens. You have no idea what you're putting in your body."), attrs: { physical: 2, eq: -2 }, money: -80, lesson: 'luck', tone: 'neutral' },
      },
      {
        label: tr("Stick with food, sleep and training"),
        tone: 'safe',
        resolve: () => ({ text: tr("Slower gains, but they're yours and they last."), attrs: { physical: 1 }, lesson: 'gymSafety', tone: 'good' }),
      },
      {
        label: tr("Ask the trainer about it"),
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: tr("The trainer explains what steroids do to a growing body and builds you a real program."), attrs: { physical: 2, intelligence: 1 }, lesson: 'gymSafety', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'park_modeling',
    title: tr("You could be a model"),
    icon: '📷',
    scenes: ['park', 'mall'],
    trigger: 'random',
    minAge: 13,
    maxAge: 20,
    once: true,
    text: () => tr("An older stranger approaches with a business card. \"You have the look. I'm scouting. Come to my studio tonight, just you, and bring $200 for headshots.\""),
    choices: [
      {
        label: tr("Go to the \"studio\""),
        tone: 'risky',
        resolve: (c) =>
          c.bad(0.5)
            ? { text: tr("The address is an empty apartment and he won't stop insisting you stay. You get out, shaking, and call home."), money: -200, needs: { fun: -20, social: -10 }, leave: true, lesson: 'scam', tone: 'bad' }
            : { text: tr("He takes the $200 and some blurry photos. The \"agency\" stops answering by the next week."), money: -200, lesson: 'scam', tone: 'bad' },
      },
      {
        label: tr("Say no and walk to where people are"),
        tone: 'safe',
        resolve: () => ({ text: tr("Real agencies don't charge you up front or ask you to come alone. You tell a parent about it."), attrs: { eq: 1 }, lesson: 'scam', tone: 'good' }),
      },
      {
        label: tr("Look up the \"agency\" on your phone right there"),
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: tr("No website, no reviews, a scam warning on a forum. When you look up, he's already walking away."), attrs: { intelligence: 1, eq: 1 }, lesson: 'scam', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'park_bench_talk',
    title: tr("Advice from a stranger"),
    icon: '🪑',
    scenes: ['park'],
    trigger: 'action:sitBench',
    actorVibe: ['mentor'],
    text: (c) => tr("{actorName}, an older regular, sits next to you. \"Want some advice I wish I'd heard at your age?\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Sure, listen"),
        tone: 'safe',
        resolve: (c) => ({ text: tr("\"Start saving something, anything, now. And pick friends who make you better.\" {actorName} smiles and feeds the ducks.", { actorName: c.actorName }), attrs: { intelligence: 1, eq: 1 }, friendship: 5, lesson: 'compound', tone: 'good' }),
      },
      {
        label: tr("Put your earbuds in"),
        tone: 'neutral',
        resolve: () => ({ text: tr("You zone out to music. A nice, empty twenty minutes."), needs: { fun: 4 }, lesson: 'listening', tone: 'neutral' }),
      },
    ],
  }),
];
