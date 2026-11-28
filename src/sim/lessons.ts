import { tr } from '../i18n';
export interface Lesson {
  id: string;
  title: string;
  icon: string;
  text: string;
}

export const LESSONS: Lesson[] = [
  { id: 'compound', icon: '📈', title: tr("Compound interest is a superpower"), text: tr("Money invested early grows on its growth. $1,000 in an index fund at 15 can be worth over $20,000 at 65 without adding a cent. Cash under the mattress loses value to inflation.") },
  { id: 'speculation', icon: '🎰', title: tr("Hype is not a plan"), text: tr("Meme coins and hot tips swing wildly. Only risk what you can afford to lose. Boring, diversified investing wins over decades.") },
  { id: 'impulse', icon: '🛍️', title: tr("Delayed gratification"), text: tr("Waiting 24 hours before a purchase kills most impulse buys. Every dollar spent now is a dollar that cannot grow for you later.") },
  { id: 'debt', icon: '💳', title: tr("Credit card debt grows fast"), text: tr("At ~25% interest, a $1,000 balance paid at the minimum can take years and cost hundreds extra. Pay the full balance every month or don’t borrow.") },
  { id: 'scam', icon: '🎣', title: tr("If it sounds too good to be true…"), text: tr("Real opportunities don’t require you to send money first, share passwords, or act “right now.” Pressure and urgency are the scammer’s tools.") },
  { id: 'sleep', icon: '🌙', title: tr("Sleep is a performance drug"), text: tr("Teens need 8–10 hours. Missing sleep hurts memory, mood, reaction time and immune health — and the debt adds up night after night.") },
  { id: 'burnout', icon: '🔥', title: tr("Burnout is real"), text: tr("Running on empty makes every activity less effective. Rest, food and friends aren’t a luxury — they’re what makes progress possible.") },
  { id: 'health', icon: '❤️', title: tr("Health is wealth"), text: tr("Exercise and good food add years to your life and make you sharper. It’s the one asset you can’t buy back later.") },
  { id: 'peer', icon: '👥', title: tr("You become who you hang out with"), text: tr("Friends shape your habits. Kind, driven friends pull you up; reckless ones pull you into their risks. Choose your circle on purpose.") },
  { id: 'peerPressure', icon: '🙅', title: tr("Saying no is a skill"), text: tr("“No thanks, I’m good” is a complete sentence. Real friends respect it. Having an exit line ready makes it easier in the moment.") },
  { id: 'alcohol', icon: '🍺', title: tr("Alcohol changes your judgment first"), text: tr("Long before you feel drunk, alcohol lowers inhibition and slows reaction time. Decisions that seem fine while drinking often aren’t. For teens it also harms the developing brain.") },
  { id: 'spiking', icon: '🍸', title: tr("Watch your drink"), text: tr("Never leave a drink unattended or accept one you didn’t see poured. If you or a friend suddenly feel much drunker than you should, get to a trusted person and get help immediately.") },
  { id: 'drunkDriving', icon: '🚗', title: tr("Never ride with an impaired driver"), text: tr("Getting home safely beats any awkwardness. Call a parent, a cab, or stay over. Most parents would rather get a 2 a.m. call than a call from a hospital.") },
  { id: 'vaping', icon: '💨', title: tr("Vapes are built to hook you"), text: tr("One pod can hold as much nicotine as a pack of cigarettes. Teen brains get addicted faster, and the cravings then cost money, mood and lung health.") },
  { id: 'fentanyl', icon: '💊', title: tr("One pill can kill"), text: tr("Pills from friends or dealers are often counterfeit and can contain fentanyl — a few grains are lethal. There is no safe way to take a pill you didn’t get from a pharmacy.") },
  { id: 'addiction', icon: '⛓️', title: tr("Addiction is a trap, not a choice you keep making"), text: tr("Substances rewire reward circuits so you need more to feel normal. Getting help early — counseling, a doctor, a trusted adult — is strength, not weakness.") },
  { id: 'recovery', icon: '🌱', title: tr("It’s never too late to change course"), text: tr("Mistakes don’t have to define you. Asking for help, owning what happened and building new habits can turn a life around.") },
  { id: 'consent', icon: '🤝', title: tr("Consent is clear, ongoing and sober"), text: tr("Only a clear, freely given yes counts — and it can be taken back any time. Someone who is drunk or high can’t consent. Respecting a “no” is the bare minimum of respect.") },
  { id: 'safeSex', icon: '🛡️', title: tr("Choices have consequences you can’t undo"), text: tr("Unprotected sex risks pregnancy and STIs that can change your life plans. Waiting until you’re ready — and protection when you are — keeps your future open.") },
  { id: 'digitalFootprint', icon: '📸', title: tr("The internet never forgets"), text: tr("Once a photo is sent, you lose control of it. Sharing intimate images of minors is illegal — even of yourself. Colleges and employers look you up.") },
  { id: 'socialMedia', icon: '📱', title: tr("Feeds are designed to keep you scrolling"), text: tr("Everyone posts their highlight reel. Comparing your real life to it hurts your mood. Set limits and spend the time on things that build you.") },
  { id: 'cheating', icon: '📝', title: tr("Cheating robs you twice"), text: tr("You risk getting caught — and even if you don’t, you skip learning the thing the grade was supposed to prove.") },
  { id: 'bullying', icon: '🛑', title: tr("Bystanders have power"), text: tr("Most bullying stops within seconds when someone steps in or gets help. Silence tells the bully it’s okay.") },
  { id: 'theft', icon: '🚨', title: tr("A record follows you"), text: tr("A shoplifting charge for a $20 item can show up on background checks for jobs, college and apartments. The thrill lasts minutes.") },
  { id: 'kindness', icon: '💛', title: tr("Kindness compounds too"), text: tr("Small acts — listening, remembering birthdays, helping out — build trust over years. Strong relationships are one of the best predictors of a happy, long life.") },
  { id: 'listening', icon: '👂', title: tr("Listening is the core of EQ"), text: tr("People feel cared for when they are heard, not fixed. Ask questions, reflect what you hear, then help if they want it.") },
  { id: 'education', icon: '🎓', title: tr("Learning opens doors"), text: tr("Grades and skills widen your options: scholarships, better jobs, higher pay. The habit of learning matters even more than any one test.") },
  { id: 'work', icon: '💼', title: tr("Your first job teaches more than money"), text: tr("Showing up on time, handling difficult customers and being reliable build a reputation that leads to bigger opportunities.") },
  { id: 'negotiation', icon: '🗣️', title: tr("You don’t get what you don’t ask for"), text: tr("Asking for a raise with evidence of your value is normal. The worst answer is usually “not yet.”") },
  { id: 'mentalHealth', icon: '🧠', title: tr("Talk about it"), text: tr("Feeling low for weeks isn’t weakness. Talking to a friend, parent, counselor or a crisis line (like 988 in the US) helps more than holding it in.") },
  { id: 'gambling', icon: '🎲', title: tr("The house always wins"), text: tr("Betting apps are engineered so most users lose over time. Early wins are the hook.") },
  { id: 'appearance', icon: '✨', title: tr("Looking good is mostly habits"), text: tr("Sleep, hygiene, exercise and confidence do more for your appearance than expensive clothes — and they last longer.") },
  { id: 'gymSafety', icon: '💪', title: tr("There are no shortcuts to strength"), text: tr("Steroids and unregulated supplements can damage your heart, liver, hormones and mood, especially in a body that is still growing. Food, sleep and consistent training work.") },
  { id: 'lifestyleCreep', icon: '🚘', title: tr("Watch out for lifestyle creep"), text: tr("When every raise turns into a bigger car or apartment, you stay just as broke at a higher income. Save part of every raise before you get used to it.") },
  { id: 'emergencyFund', icon: '🛟', title: tr("Build an emergency fund"), text: tr("Three to six months of expenses in savings turns a crisis into an inconvenience — and keeps you off high-interest credit when life happens.") },
  { id: 'mlm', icon: '🔺', title: tr("Most MLM sellers lose money"), text: tr("Multi-level marketing pays mostly for recruiting, not selling. Studies find the vast majority of participants earn less than they spend.") },
  { id: 'mortgage', icon: '🏡', title: tr("Buy less house than you’re approved for"), text: tr("A lender’s maximum isn’t your budget. Keeping housing costs under about a third of income leaves room to save, invest and handle surprises.") },
  { id: 'retirement', icon: '🏖️', title: tr("Never skip the employer match"), text: tr("A 401(k) match is an instant 100% return. Starting at 25 instead of 35 can roughly double what you retire with.") },
  { id: 'service', icon: '🤲', title: tr('Helping others helps you too'), text: tr('Volunteering builds empathy, friendships and a sense of purpose, and people who regularly help others tend to be happier. You don’t need money to give: time and attention count.') },
  { id: 'gratitude', icon: '🙏', title: tr('Gratitude is a habit'), text: tr('Noticing a few good things each day, and thanking the people behind them, lifts your mood and strengthens relationships. It gets easier the more you practice.') },
  { id: 'luck', icon: '🍀', title: tr("Getting lucky isn’t the same as making a good choice"), text: tr("Nothing bad happened this time. That doesn’t make the choice safe — risky choices are a lottery you eventually lose.") },
];

export const LESSON_BY_ID: Record<string, Lesson> = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
