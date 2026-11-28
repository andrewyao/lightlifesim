import { tr } from '../../i18n';
import { giveRaise } from '../life';
import { spend } from '../finance';
import type { GameEvent } from './types';

const E = (e: GameEvent) => e;

export const ADULT_EVENTS: GameEvent[] = [
  E({
    id: 'adult_job_offer',
    title: tr("A job offer"),
    icon: '📨',
    scenes: ['work', 'home'],
    trigger: 'random',
    minAge: 19,
    text: () => tr("A recruiter calls. A company across town wants you: 20% more pay, but longer hours and a new team."),
    choices: [
      {
        label: tr("Take it"),
        tone: 'neutral',
        resolve: (c) => {
          giveRaise(c.s, 0.2);
          return c.check('intelligence', 45)
            ? { text: tr("The new role stretches you in the best way. Your first paycheck makes it real."), money: 400, attrs: { intelligence: 2 }, needs: { energy: -10 }, lesson: 'work', tone: 'good' }
            : { text: tr("The pay is better, the hours are brutal. You're learning, but you're tired."), money: 300, needs: { energy: -20, social: -10 }, lesson: 'burnout', tone: 'neutral' };
        },
      },
      {
        label: tr("Use it to negotiate with your current boss"),
        tone: 'safe',
        gate: { eq: 50 },
        resolve: (c) =>
          c.check('eq', 50) && (giveRaise(c.s, 0.2), true)
            ? { text: tr("Your boss matches it. Same desk, more money, and they know your value now."), money: 300, attrs: { eq: 2 }, lesson: 'negotiation', tone: 'good' }
            : { text: tr("Your boss can't match. At least you know your market value now."), attrs: { eq: 1 }, lesson: 'negotiation', tone: 'neutral' },
      },
      {
        label: tr("Turn it down"),
        tone: 'safe',
        resolve: () => ({ text: tr("You like your life as it is. That's a real answer too."), needs: { fun: 4 }, lesson: 'burnout', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'adult_promotion',
    title: tr("Promotion on the table"),
    icon: '📈',
    scenes: ['work'],
    trigger: 'action:shift',
    minAge: 21,
    when: (s) => s.player.attrs.eq >= 40 || s.player.attrs.intelligence >= 50,
    text: () => tr("Your manager pulls you aside. \"We want you to lead the team. More pay, more responsibility.\""),
    choices: [
      {
        label: tr("Accept"),
        tone: 'safe',
        resolve: (c) => {
          c.s.salary = Math.round(c.s.salary * 1.15);
          return c.check('eq', 50)
            ? { text: tr("You turn out to be a natural at it. Your team actually likes coming to work."), attrs: { eq: 3 }, lesson: 'work', tone: 'good' }
            : { text: tr("Managing people is harder than doing the work. You take a leadership course."), needs: { energy: -15 }, attrs: { eq: 2 }, lesson: 'work', tone: 'neutral' };
        },
      },
      {
        label: tr("Decline, you love the hands-on work"),
        tone: 'neutral',
        resolve: () => ({ text: tr("Your manager respects it. Not every path has to go up."), needs: { fun: 6 }, lesson: 'burnout', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'adult_lifestyle_creep',
    title: tr("You deserve it"),
    icon: '🚘',
    scenes: ['mall', 'home'],
    trigger: 'random',
    minAge: 22,
    when: (s) => s.money > 1500,
    text: () => tr("Your raise just hit. A shiny new car lease is calling, and so is a nicer apartment."),
    choices: [
      {
        label: tr("Upgrade everything"),
        tone: 'risky',
        resolve: (c) => {
          c.s.holdings.debt += 3000;
          return { text: tr("It feels amazing for a month. Then the new payments eat the whole raise and then some."), money: -800, attrs: { appearance: 1 }, needs: { fun: 10 }, lesson: 'lifestyleCreep', tone: 'bad' };
        },
      },
      {
        label: tr("Invest half the raise, enjoy the other half"),
        tone: 'safe',
        gate: { intelligence: 45 },
        resolve: (c) => {
          c.s.holdings.index += 500;
          return { text: tr("A nice dinner out, and $500 into an index fund. Future you is grinning."), money: -600, needs: { fun: 8 }, lesson: 'compound', tone: 'good' };
        },
      },
      {
        label: tr("Keep living like before"),
        tone: 'safe',
        resolve: (c) => {
          c.s.holdings.savings += 500;
          return { text: tr("Same car, same apartment, growing savings. Quietly powerful."), money: -500, lesson: 'lifestyleCreep', tone: 'good' };
        },
      },
    ],
  }),
  E({
    id: 'adult_hot_tip',
    title: tr("Can't-miss stock tip"),
    icon: '💹',
    scenes: ['work', 'pub', 'gym'],
    trigger: 'random',
    minAge: 19,
    actorVibe: ['popular', 'party', 'sporty'],
    text: (c) => tr("{actorName} leans in. \"My buddy says this coin is going to 10x by Friday. Put in everything you can.\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Put in $1,000"),
        tone: 'risky',
        resolve: (c) =>
          c.r() < 0.2
            ? { text: tr("It actually pops. You sell at 2x and feel like a genius. You'll be tempted to try that again."), money: 1000, lesson: 'speculation', tone: 'neutral' }
            : { text: tr("It drops 80% by Friday and the \"buddy\" stops answering. $800 gone."), money: -800, lesson: 'speculation', tone: 'bad' },
      },
      {
        label: tr("Pass, stick to your index fund"),
        tone: 'safe',
        resolve: () => ({ text: tr("Boring wins. You check back in a month and the coin is down 90%."), lesson: 'speculation', tone: 'good' }),
      },
      {
        label: tr("Research money basics instead"),
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: tr("You read about diversification and fees for an hour. Best investment you made all year."), attrs: { intelligence: 2 }, lesson: 'compound', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'adult_invest_research',
    title: tr("Down the rabbit hole"),
    icon: '📚',
    scenes: ['home', 'library'],
    trigger: 'action:researchMoney',
    text: () => tr("You read about the stock market. One article screams \"Options trading: turn $500 into $50,000!\" Another explains index funds."),
    choices: [
      {
        label: tr("Try options trading"),
        tone: 'risky',
        resolve: (c) =>
          c.r() < 0.25
            ? { text: tr("You make $150. Then you lose $400 trying to do it again."), money: -250, lesson: 'speculation', tone: 'bad' }
            : { text: tr("Your $300 evaporates in an afternoon."), money: -300, lesson: 'speculation', tone: 'bad' },
      },
      {
        label: tr("Start a small index fund habit"),
        tone: 'safe',
        resolve: (c) => {
          const amt = Math.min(100, Math.max(0, c.s.money));
          c.s.holdings.index += amt;
          return { text: tr("You move ${amt} into a broad index fund. It'll take decades, and that's the point.", { amt: amt }), money: -amt, attrs: { intelligence: 1 }, lesson: 'compound', tone: 'good' };
        },
      },
    ],
  }),
  E({
    id: 'adult_checkup',
    title: tr("The doctor's face"),
    icon: '🩺',
    scenes: ['home', 'gym'],
    trigger: 'random',
    minAge: 25,
    weight: 2,
    when: (s) => s.player.attrs.physical < 35,
    text: () => tr("At your checkup, the doctor frowns at your blood pressure. \"If nothing changes, we're looking at real problems in ten years.\""),
    choices: [
      {
        label: tr("Start walking every day and cook more"),
        tone: 'safe',
        resolve: () => ({ text: tr("It's hard for two weeks, then it's routine. Your next numbers are better."), attrs: { physical: 4 }, needs: { energy: 5 }, lesson: 'health', tone: 'good' }),
      },
      {
        label: tr("Ignore it, you feel fine"),
        tone: 'risky',
        resolve: () => ({ text: tr("You feel fine. Until you don't. The doctor's warning echoes the next time you get winded on the stairs."), attrs: { physical: -2 }, lesson: 'health', tone: 'bad' }),
      },
      {
        label: tr("Ask for a plan and a follow-up date"),
        tone: 'safe',
        gate: { intelligence: 40 },
        resolve: () => ({ text: tr("A real plan with checkpoints. Six months later the doctor is smiling."), attrs: { physical: 5, intelligence: 1 }, lesson: 'health', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'adult_family_emergency',
    title: tr("A call from home"),
    icon: '📞',
    scenes: ['home', 'work'],
    trigger: 'random',
    minAge: 20,
    once: true,
    text: () => tr("Your parent's car broke down and they need $1,200 to keep getting to work."),
    choices: [
      {
        label: tr("Pay from your emergency fund"),
        tone: 'safe',
        resolve: (c) => {
          const fromSavings = Math.min(c.s.holdings.savings, 1200);
          c.s.holdings.savings -= fromSavings;
          return fromSavings === 1200
            ? { text: tr("You cover it without breaking a sweat. This is exactly what an emergency fund is for."), needs: { social: 10 }, attrs: { eq: 2 }, lesson: 'emergencyFund', tone: 'good' }
            : { text: tr("Your savings only covers ${fromSavings}. The rest comes out of rent money. It's tight for a month.", { fromSavings: fromSavings }), money: -(1200 - fromSavings), needs: { social: 8, fun: -8 }, lesson: 'emergencyFund', tone: 'neutral' };
        },
      },
      {
        label: tr("Put it on a credit card"),
        tone: 'risky',
        resolve: (c) => {
          c.s.holdings.debt += 1200;
          return { text: tr("Problem solved today. The interest will keep solving itself into a bigger problem."), addFlags: ['creditCard'], needs: { social: 8 }, lesson: 'debt', tone: 'neutral' };
        },
      },
      {
        label: tr("Say you can't right now"),
        tone: 'neutral',
        resolve: () => ({ text: tr("They understand, but it's a quiet call. You promise yourself you'll build a cushion."), needs: { social: -10 }, lesson: 'emergencyFund', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'adult_mlm',
    title: tr("Be your own boss!"),
    icon: '🔺',
    scenes: ['home', 'park', 'mall'],
    trigger: 'random',
    minAge: 19,
    actorVibe: ['popular', 'party', 'kind'],
    text: (c) => tr("{actorName} messages after years of silence. \"Hey hun! Amazing opportunity, just $500 for a starter kit and you'll be earning in weeks!\"", { actorName: c.actorName }),
    choices: [
      {
        label: tr("Buy the starter kit"),
        tone: 'risky',
        resolve: (c) => ({ text: tr("You sell three bottles to your aunt. The rest sit in your closet. {actorName} wants you to recruit your friends now.", { actorName: c.actorName }), money: -440, needs: { social: -8 }, friendship: 2, lesson: 'mlm', tone: 'bad' }),
      },
      {
        label: tr("Politely decline"),
        tone: 'safe',
        resolve: (c) => ({ text: tr("\"Not for me, but I hope it goes well!\" {actorName} sends a sad emoji.", { actorName: c.actorName }), friendship: -1, lesson: 'mlm', tone: 'good' }),
      },
      {
        label: tr("Ask what percentage of sellers actually profit"),
        tone: 'safe',
        gate: { intelligence: 45 },
        resolve: (c) => ({ text: tr("{actorName} can't answer. You look it up: most people in these schemes lose money.", { actorName: c.actorName }), attrs: { intelligence: 1 }, lesson: 'mlm', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'adult_house',
    title: tr("Open house"),
    icon: '🏡',
    scenes: ['home'],
    trigger: 'random',
    minAge: 25,
    once: true,
    when: (s) => s.holdings.house === 0,
    text: () => tr("You tour a small house you love. The agent says you're approved for way more than you planned to spend."),
    choices: [
      {
        label: tr("Buy the bigger house you're \"approved\" for"),
        tone: 'risky',
        resolve: (c) => {
          if (!spend(c.s, 20000)) return { text: tr("You don't have enough for the down payment anyway. Maybe that's a blessing."), lesson: 'mortgage', tone: 'neutral' };
          c.s.holdings.house += 400000;
          c.s.holdings.debt += 380000;
          return { text: tr("Gorgeous house. Every paycheck now disappears into the mortgage, and nothing is left over."), needs: { fun: -10 }, lesson: 'mortgage', tone: 'neutral' };
        },
      },
      {
        label: tr("Buy the small one, keep payments under a third of income"),
        tone: 'safe',
        gate: { intelligence: 45 },
        resolve: (c) => {
          if (!spend(c.s, 10000)) return { text: tr("Not quite enough saved yet. You set a down-payment goal."), lesson: 'mortgage', tone: 'neutral' };
          c.s.holdings.house += 220000;
          c.s.holdings.debt += 210000;
          return { text: tr("You own a home and still have breathing room every month."), needs: { fun: 10 }, lesson: 'mortgage', tone: 'good' };
        },
      },
      {
        label: tr("Keep renting for now"),
        tone: 'safe',
        resolve: () => ({ text: tr("Renting isn't throwing money away when it keeps you flexible. You keep saving."), lesson: 'mortgage', tone: 'neutral' }),
      },
    ],
  }),
  E({
    id: 'adult_drunk_drive',
    title: tr("Just a few blocks"),
    icon: '🚗',
    scenes: ['pub', 'party'],
    trigger: 'random',
    minAge: 19,
    weight: 2,
    when: (s) => s.impairment > 30,
    text: () => tr("Closing time. Your car is right outside and home is only ten minutes away. You feel... mostly fine."),
    choices: [
      {
        label: tr("Drive yourself home"),
        tone: 'risky',
        resolve: (c) => {
          if (c.bad(0.1)) return { text: tr("You drift through a red light into another car. Everyone lives, barely. DUI, license suspended, lawyer bills."), addFlags: ['record', 'injured'], attrs: { physical: -5 }, money: -5000, leave: true, lesson: 'drunkDriving', tone: 'bad' };
          if (c.bad(0.15)) return { text: tr("Blue lights in the mirror. DUI, a night in a cell, a suspended license and a $3,000 fine."), addFlags: ['record'], money: -3000, leave: true, lesson: 'drunkDriving', tone: 'bad' };
          return { text: tr("You make it home. You don't remember the drive, which is terrifying."), leave: true, lesson: 'luck', tone: 'neutral' };
        },
      },
      {
        label: tr("Call a ride, get the car tomorrow"),
        tone: 'safe',
        resolve: () => ({ text: tr("Twenty bucks and a slightly annoying morning. That's the whole cost."), money: -20, leave: true, lesson: 'drunkDriving', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'adult_burnout',
    title: tr("Running on empty"),
    icon: '🔥',
    scenes: ['work', 'home'],
    trigger: 'random',
    minAge: 30,
    when: (s) => s.needs.energy < 35 || s.needs.fun < 30,
    text: () => tr("You stare at your screen for twenty minutes without typing. Everything feels pointless and heavy."),
    choices: [
      {
        label: tr("Push through, more coffee"),
        tone: 'risky',
        resolve: () => ({ text: tr("You make the deadline and then sleep through your weekend. The tank is lower than before."), needs: { energy: -15, fun: -10 }, attrs: { physical: -2 }, lesson: 'burnout', tone: 'bad' }),
      },
      {
        label: tr("Take a few days off"),
        tone: 'safe',
        resolve: () => ({ text: tr("You sleep, walk, see friends. Coming back, you work better in half the hours."), needs: { energy: 25, fun: 20, social: 10 }, money: -200, lesson: 'burnout', tone: 'good' }),
      },
      {
        label: tr("Talk to someone about how you've been feeling"),
        tone: 'safe',
        gate: { eq: 45 },
        resolve: () => ({ text: tr("A therapist helps you see the pattern. You set real boundaries at work."), needs: { energy: 15, fun: 15 }, attrs: { eq: 3 }, money: -150, lesson: 'mentalHealth', tone: 'good' }),
      },
    ],
  }),
  E({
    id: 'adult_retirement',
    title: tr("Future you"),
    icon: '🏖️',
    scenes: ['work', 'home'],
    trigger: 'random',
    minAge: 28,
    once: true,
    text: () => tr("HR emails: \"Reminder: we match 401(k) contributions up to 5%. You're currently contributing 0%.\""),
    choices: [
      {
        label: tr("Sign up for the full match"),
        tone: 'safe',
        resolve: (c) => {
          c.s.holdings.index += 2000;
          return { text: tr("Free money from your employer, invested for decades. Your paycheck barely notices."), money: -1000, attrs: { intelligence: 1 }, lesson: 'retirement', tone: 'good' };
        },
      },
      {
        label: tr("Later, money is tight"),
        tone: 'risky',
        resolve: () => ({ text: tr("Later becomes next year, then the year after. Every year you wait costs future you more."), lesson: 'retirement', tone: 'bad' }),
      },
    ],
  }),
];
