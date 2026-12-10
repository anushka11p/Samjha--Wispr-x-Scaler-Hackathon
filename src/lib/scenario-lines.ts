/*
  What she hears in the scenario check (scenarios.ts), in the five languages that have it.
  Hindi and English were written for Samjha. Marathi, Tamil and Kannada are machine-drafted and
  NEED NATIVE REVIEW before anyone hears them (NATIVE_REVIEW_SCENARIOS).

  Money is always rupees, never a percentage. The early-payoff charge is said as "₹2 on every
  ₹100", as everywhere else in Samjha.
*/
import type { FactId, Terms } from "./kfs"
import type { Question } from "./questions"
import type { Decision, Light, SarathiStep } from "./sarathi"
import type { Archetype } from "./profile"
import { rupees } from "./utils"
import { SCENARIO_LANGS, type Action, type Scenario, type ScenarioLang, type Shock } from "./scenarios"

export { SCENARIO_LANGS }
/**
  Who has read each language's lines. team: written by Samjha's team in that language, not yet
  reviewed by an independent native speaker. drafted: machine-drafted, must be reviewed by a native
  speaker before any borrower hears it. reviewed: read and corrected by a native speaker (none yet).
*/
export const REVIEW_STATUS: Record<ScenarioLang, "team" | "drafted" | "reviewed"> = { hi: "team", en: "team", mr: "drafted", ta: "drafted", kn: "drafted" }
export const NATIVE_REVIEW_SCENARIOS: ScenarioLang[] = SCENARIO_LANGS.filter((l) => REVIEW_STATUS[l] === "drafted")

export type ScenarioLines = {
  /** before the first scenario */
  intro: string
  shock: Record<Shock, (must: string) => string>
  cash: (amount: string) => string
  due: (days: number) => string
  incoming: (source: string, amount: string, days: number) => string
  nothing: string
  /** whose money is coming: milk money, wages… */
  source: Record<Archetype, string>
  what: string
  ordinal: [string, string, string]
  /** the three options, as spoken */
  action: Record<Action, string>
  /** sentence end */
  stop: string
  ask: { lateFee: (days: number) => string; monthly: string; total: string; earlyPayoff: (month: number, per: string) => string }
  /** her choice was right; the number comes next */
  right: string
  rightWas: (ordinal: string, action: string) => string
  why: { green: (left: string) => string; amber: (daysAfterDue: number, grace: number) => string; red: (lateFee: string, grace: number) => string }
  /** "I didn't understand": the sums done for her */
  simpler: { cash: (cash: string, must: string, left: string) => string; kisht: (emi: string) => string; comes: (amount: string, daysAfterDue: number) => string; grace: (g: number) => string }
  late: { inside: (grace: number) => string; after: (fee: string, grace: number) => string }
  payoff: { charged: (within: number, per: string, amount: string) => string; free: (month: number) => string }
  monthlyIs: (emi: string) => string
  totalIs: (total: string, emi: string, months: number) => string
  sayChoice: string
  /** added to the late-fee card when the check is scenarios: what the choice will test */
  graceCard: (grace: number) => string
  callCard: string
  /** before the cards no situation needed, at the end: every fact on her paper is told */
  rest: string
  /** the loan's terms changed during the check: it starts again from the new ones */
  changed: string
  /** explained: on her copy, a fact told to her but not asked in the situations. sealedSub: under "you understood your loan", what she did */
  ui: { title: string; cash: string; must: string; due: string; coming: string; nothing: string; inDays: (n: number) => string; tile: Record<Action, string>; explained: string; sealedSub: string }
  /** Sarathi, "paisa de doon?" after the seal: one number at a time, then her light and one short answer */
  sarathi: {
    chip: string
    start: string
    ask: Record<SarathiStep, string>
    /** green: what is left; when the money comes, or null for today */
    green: (left: string, when: string | null) => string
    /** amber: when the money comes, how many days after the due date that is, and the grace days on her paper; never just "wait" */
    amber: (when: string, afterDue: number, grace: number) => string
    red: (lateFee: string) => string
    /** red, when her paper shows no late fee */
    redNoFee: string
    /** red: money she isn't sure of that would have changed the answer, not counted */
    notSure: (amount: string) => string
    /** red: the money comes just after the due date, and her paper doesn't say whether there are grace days */
    graceUnknown: (lateFee: string) => string
    /** no light: a number that can't be right; no instalment on her paper */
    cantTell: { input: string; emi: string }
    /** red, only if she brings it up: what another lender would take back extra, in her words; never a rate of ours */
    otherAsk: string
    other: (lateFee: string, other: string, costlier: boolean) => string
    /** red: a real person, only with her yes */
    handoffAsk: string
    handoffYes: string
    handoffNo: string
    ui: { title: string; back: string; again: string; light: Record<Light, string>; lateFee: string; other: string; tell: string; dont: string; today: string; none: string; sent: string; sure: string; notSure: string; compare: string; cantTell: string }
  }
}

const hi: ScenarioLines = {
  intro: "अब आपकी ज़िंदगी जैसे दो-तीन हालात सुनिए। हर बार बताइए आप क्या करेंगी: पहला, दूसरा या तीसरा।",
  shock: {
    animalSick: (m) => `भैंस बीमार है, दवाई ${m} की लगेगी।`,
    milkDrop: () => "गर्मी में दूध कम हो गया है।",
    illness: (m) => `बच्चे को बुखार है, दवाई ${m} की लगेगी।`,
    schoolFees: (m) => `स्कूल की फ़ीस ${m} भरनी है।`,
    rain: () => "बारिश की वजह से हफ़्ते भर काम नहीं हुआ।",
    monsoon: () => "इस बार बारिश कम हुई, फसल कम हुई।",
    latePay: () => "इस बार पैसा देर से मिलेगा।",
    festival: () => "त्योहार का समय है, काम ज़्यादा है।",
    harvest: () => "फसल कट गई है, बिकने वाली है।",
    marketDown: () => "मंडी में भाव गिर गए, सब्ज़ी सस्ती बिकी।",
    ordersLate: () => "सिलाई के ऑर्डर का पैसा देर से मिलेगा।",
    fewerDays: () => "इस महीने कम दिन काम मिला।",
    wedding: () => "घर में शादी थी, पैसा उसमें लग गया।",
    lowSeason: () => "यह कम कमाई वाला महीना है।",
    otherKisht: () => "इसी हफ़्ते समूह की किश्त भी भरी, हाथ में कम बचा।",
  },
  cash: (a) => `हाथ में ${a} हैं।`,
  due: (d) => (d === 1 ? "किश्त कल देनी है।" : `किश्त ${d} दिन बाद देनी है।`),
  incoming: (src, a, d) => (d === 1 ? `${src} ${a}, कल आएगा।` : `${src} ${a}, ${d} दिन में आएगा।`),
  nothing: "अगले महीने तक और पैसा नहीं आएगा।",
  source: { dairy: "दूध का पैसा", vendor: "बिक्री का पैसा", tailoring: "सिलाई का पैसा", dailyWage: "मज़दूरी का पैसा", farming: "फसल का पैसा", kirana: "दुकान का पैसा", salaried: "तनख़्वाह का पैसा", other: "कमाई का पैसा" },
  what: "आप क्या करेंगी?",
  ordinal: ["पहला", "दूसरा", "तीसरा"],
  action: { pay: "अभी किश्त दे दें", wait: "पहले ज़रूरी खर्च करें, पैसा आने पर किश्त दें", call: "किश्त की तारीख़ से पहले अफ़सर को बताएँ" },
  stop: "।",
  ask: {
    lateFee: (d) => `और अगर किश्त ${d} दिन देर से दें, तो कितना ज़्यादा देना होगा?`,
    monthly: "और हर महीने की किश्त कितनी है?",
    total: "और इस लोन में कुल कितना वापस देना है?",
    earlyPayoff: (m, per) => `और अगर ${m} महीने में पूरा लोन चुका दें, तो हर ${per} पर कितना ज़्यादा देना होगा?`,
  },
  right: "सही।",
  rightWas: (o, a) => `सही था: ${o}, ${a}।`,
  why: {
    green: (left) => `ज़रूरी खर्च के बाद भी किश्त का पैसा है। किश्त समय पर दें: ${left} बचेंगे।`,
    amber: (after, g) => `तारीख़ पर पैसा कम है, पर पैसा तारीख़ के ${after} दिन बाद आ जाएगा, छूट के ${g} दिनों के अंदर। तब किश्त दें: कोई जुर्माना नहीं।`,
    red: (late, g) => (g > 0 ? "छूट के दिनों में भी पूरा पैसा नहीं आएगा।" : "तारीख़ तक पूरा पैसा नहीं आएगा।") + ` देर होने पर ${late} जुर्माना लगेगा। इसलिए तारीख़ से पहले अफ़सर को बताएँ, और कहीं और से महँगा उधार न लें।`,
  },
  simpler: {
    cash: (c, m, l) => (m ? `हाथ में ${c}। पहले ज़रूरी खर्च ${m}, तो बचे ${l}।` : `हाथ में ${c}।`),
    kisht: (e) => `किश्त ${e} की है।`,
    comes: (a, after) => (after <= 0 ? `${a} किश्त की तारीख़ से पहले आ जाएगा।` : `${a} किश्त की तारीख़ के ${after} दिन बाद आएगा।`),
    grace: (g) => (g > 0 ? `छूट ${g} दिन की है।` : "छूट के कोई दिन नहीं हैं।"),
  },
  late: {
    inside: (g) => `छूट के ${g} दिनों के अंदर देने पर कोई जुर्माना नहीं।`,
    after: (fee, g) => (g > 0 ? `छूट के ${g} दिन के बाद देने पर ${fee} जुर्माना लगता है।` : `तारीख़ के बाद देने पर ${fee} जुर्माना लगता है।`),
  },
  payoff: {
    charged: (w, per, amt) => `${w} महीने से पहले पूरा चुकाने पर हर ${per} पर ${amt} ज़्यादा।`,
    free: (m) => `${m} महीने में पूरा चुकाने पर कोई ज़्यादा पैसा नहीं।`,
  },
  monthlyIs: (e) => `हर महीने की किश्त ${e} है।`,
  totalIs: (t, e, n) => `कुल ${t} वापस देना है: ${n} किश्तें, हर एक ${e} की।`,
  sayChoice: "पहला, दूसरा या तीसरा कहिए, या तस्वीर दबाइए।",
  graceCard: (g) => `किश्त की तारीख़ के बाद ${g} दिन तक कोई जुर्माना नहीं।`,
  callCard: "किश्त में दिक्कत हो, तो तारीख़ से पहले अफ़सर को बताइए।",
  rest: "आपके काग़ज़ की बाकी बातें भी सुन लीजिए।",
  changed: "आपके लोन की शर्तें बदल गई हैं। नई शर्तों से फिर से शुरू करते हैं।",
  sarathi: {
    chip: "पैसा दूँ?",
    start: "ठीक है, देखते हैं।",
    ask: {
      cash: "अभी हाथ में कितने पैसे हैं?",
      must: "किश्त की तारीख़ तक ज़रूरी खर्च कितना है? खाना, दवाई, स्कूल।",
      incoming: "तारीख़ के आसपास काम का खर्च (चारा, माल) निकालकर कितना पैसा आएगा? न आए तो 'कुछ नहीं' कहिए।",
      inDays: "वो पैसा कितने दिन में आएगा?",
      sure: "क्या वो पैसा पक्का आएगा? 'पक्का' या 'पक्का नहीं' कहिए।",
      due: "किश्त कितने दिन में देनी है?",
    },
    green: (left, when) => (when ? `हाँ। पैसा ${when} आएगा, तारीख़ से पहले: तब किश्त दीजिए, ${left} बचेंगे। न आए, तो तारीख़ से पहले अफ़सर को बताइए।` : `हाँ, किश्त दीजिए। उसके बाद ${left} बचेंगे।`),
    amber: (when, after, g) => `तारीख़ पर पैसा कम पड़ेगा। पैसा ${when} आएगा: तारीख़ के ${after} दिन बाद, आपके काग़ज़ पर लिखे छूट के ${g} दिनों के अंदर। आते ही किश्त दीजिए: तब कोई जुर्माना नहीं। न आए, तो अफ़सर को बताइए।`,
    red: (late) => `अभी पूरा पैसा नहीं बनता। देर होने पर ${late} जुर्माना लगेगा। तारीख़ से पहले अफ़सर को बताइए, और कहीं और से महँगा उधार मत लीजिए।`,
    redNoFee: "अभी पूरा पैसा नहीं बनता। आपके काग़ज़ पर देर का जुर्माना नहीं लिखा, इसलिए मैं नहीं बता सकती कि देर से कितना लगेगा। तारीख़ से पहले अफ़सर को बताइए।",
    notSure: (a) => `आपको ${a} पक्का नहीं लगता, इसलिए मैंने उसे नहीं गिना।`,
    graceUnknown: (late) => `पैसा तारीख़ के बाद आएगा, और आपके काग़ज़ पर छूट के दिन नहीं लिखे। इसलिए मैं पक्का नहीं कह सकती कि तब ${late} जुर्माना लगेगा या नहीं। तारीख़ से पहले अफ़सर से पूछिए।`,
    cantTell: { input: "इन रकमों से मैं नहीं बता सकती। जो रकम ग़लत है, उसे दबाकर बदलिए।", emi: "आपके काग़ज़ पर किश्त नहीं लिखी, इसलिए मैं नहीं बता सकती। अफ़सर से पूछिए।" },
    otherAsk: "दूसरा उधार कुल कितना ज़्यादा वापस लेगा?",
    other: (late, other, costlier) => `आपने बताया, दूसरा उधार ${other} ज़्यादा लेगा। देर का जुर्माना ${late} है।${costlier ? " यानी उधार ज़्यादा महँगा है।" : ""} पहले अफ़सर से बात कीजिए।`,
    handoffAsk: "क्या मैं अफ़सर को बता दूँ कि आप उनसे बात करना चाहती हैं? हाँ या ना कहिए।",
    handoffYes: "ठीक है, अफ़सर को बता दिया। वो आपसे बात करेंगे। आपके पैसों की कोई बात नहीं भेजी।",
    handoffNo: "ठीक है, कुछ नहीं भेजा। तारीख़ से पहले खुद अफ़सर को बता दीजिए।",
    ui: { title: "पैसा दूँ?", back: "वापस", again: "फिर से", light: { green: "हाँ, दीजिए", amber: "छूट के दिनों में", red: "अफ़सर को बताइए" }, lateFee: "देर का जुर्माना", other: "दूसरा उधार (आपने बताया)", tell: "हाँ, बताइए", dont: "नहीं", today: "आज", none: "कुछ नहीं", sent: "अफ़सर को बताया", sure: "पक्का", notSure: "पक्का नहीं", compare: "कोई उधार दे रहा है?", cantTell: "पता नहीं चल रहा" },
  },
  ui: { title: "आप क्या करेंगी?", cash: "हाथ में", must: "ज़रूरी खर्च", due: "किश्त", coming: "आने वाला पैसा", nothing: "कुछ नहीं", inDays: (n) => (n === 1 ? "कल" : `${n} दिन में`), tile: { pay: "अभी किश्त दें", wait: "पैसा आने पर दें", call: "अफ़सर को बताएँ" }, explained: "समझाया गया", sealedSub: "पाँचों बातें सुनीं, और अपनी ज़िंदगी के हालात में सही फ़ैसला चुना" },
}

const en: ScenarioLines = {
  intro: "Now a few situations like the ones in your life. Each time, say what you would do: first, second or third.",
  shock: {
    animalSick: (m) => `Your buffalo is sick; the medicine costs ${m}.`,
    milkDrop: () => "In the summer the milk has dropped.",
    illness: (m) => `Your child has a fever; the medicine costs ${m}.`,
    schoolFees: (m) => `School fees of ${m} are due.`,
    rain: () => "Because of the rain there was no work for a week.",
    monsoon: () => "The rains were poor this year, and so is the harvest.",
    latePay: () => "This time the money will come late.",
    festival: () => "It's festival time, and there's more work.",
    harvest: () => "The crop is cut and about to be sold.",
    marketDown: () => "Prices fell at the market, and the vegetables sold cheap.",
    ordersLate: () => "The money for the stitching orders will come late.",
    fewerDays: () => "There were fewer days of work this month.",
    wedding: () => "There was a wedding at home, and money went into it.",
    lowSeason: () => "This is a month when less money comes.",
    otherKisht: () => "The group's instalment was paid this week too, so less is left in hand.",
  },
  cash: (a) => `You have ${a} in hand.`,
  due: (d) => (d === 1 ? "The instalment is due tomorrow." : `The instalment is due in ${d} days.`),
  incoming: (src, a, d) => (d === 1 ? `${src} of ${a} comes tomorrow.` : `${src} of ${a} comes in ${d} days.`),
  nothing: "No more money comes until next month.",
  source: { dairy: "Milk money", vendor: "Sales money", tailoring: "Tailoring money", dailyWage: "Wages", farming: "Crop money", kirana: "Shop money", salaried: "Salary", other: "Money from work" },
  what: "What will you do?",
  ordinal: ["First", "Second", "Third"],
  // no "first" inside an option: it would be heard as the first option
  action: { pay: "pay the instalment now", wait: "spend on the essentials, and pay the instalment when the money comes", call: "tell the officer before the due date" },
  stop: ".",
  ask: {
    lateFee: (d) => `And if you pay the instalment ${d} days late, how much extra do you pay?`,
    monthly: "And how much is the instalment every month?",
    total: "And how much do you pay back in all on this loan?",
    earlyPayoff: (m, per) => `And if you pay off the whole loan in month ${m}, how much extra on every ${per}?`,
  },
  right: "Right.",
  rightWas: (o, a) => `The right one was: ${o}, ${a}.`,
  why: {
    green: (left) => `Even after the essentials, the instalment money is there. Pay on time: ${left} will be left.`,
    amber: (after, g) => `On the due date the money is short, but it comes ${after} days after the due date, inside the ${g} days of grace. Pay then: no late fee.`,
    red: (late, g) => (g > 0 ? "Even within the grace days, the money won't all come." : "The money won't all come by the due date.") + ` Paying late costs ${late}. So tell the officer before the due date, and don't take a costly loan elsewhere.`,
  },
  simpler: {
    cash: (c, m, l) => (m ? `You have ${c}. The essentials of ${m} come first, which leaves ${l}.` : `You have ${c}.`),
    kisht: (e) => `The instalment is ${e}.`,
    comes: (a, after) => (after <= 0 ? `${a} comes before the due date.` : `${a} comes ${after} days after the due date.`),
    grace: (g) => (g > 0 ? `There are ${g} days of grace.` : "There are no grace days."),
  },
  late: {
    inside: (g) => `Inside the ${g} days of grace there's no late fee.`,
    after: (fee, g) => (g > 0 ? `After the ${g} days of grace, paying late costs ${fee}.` : `After the due date, paying late costs ${fee}.`),
  },
  payoff: {
    charged: (w, per, amt) => `Paying it all off before month ${w} costs ${amt} on every ${per}.`,
    free: (m) => `Paying it all off in month ${m} costs nothing extra.`,
  },
  monthlyIs: (e) => `The instalment is ${e} every month.`,
  totalIs: (t, e, n) => `In all you pay back ${t}: ${n} instalments of ${e}.`,
  sayChoice: "Say first, second or third, or tap a picture.",
  graceCard: (g) => `For ${g} days after the due date, there is no late fee.`,
  callCard: "If the instalment is hard to pay, tell the officer before the due date.",
  rest: "Here are the other things on your loan paper.",
  changed: "Your loan's terms have changed. Let's start again with the new ones.",
  sarathi: {
    chip: "Should I pay?",
    start: "All right, let's see.",
    ask: {
      cash: "How much money do you have in hand right now?",
      must: "Before the instalment date, how much must go on essentials: food, medicine, school?",
      incoming: "Around the due date, how much money will come in after your work's own costs, like feed or stock? If none, say 'nothing'.",
      inDays: "In how many days will that money come?",
      sure: "Is that money sure to come? Say 'sure' or 'not sure'.",
      due: "In how many days is the instalment due?",
    },
    green: (left, when) => (when ? `Yes. The money comes ${when}, before the due date: pay then, and ${left} will be left. If it doesn't come, tell the officer before the date.` : `Yes, pay it. ${left} will be left after.`),
    amber: (when, after, g) => `You'll be short on the due date. The money comes ${when}: ${after} ${after === 1 ? "day" : "days"} after the due date, inside the ${g} grace days on your loan paper. Pay as soon as it comes: no late fee then. If it doesn't come, tell the officer.`,
    red: (late) => `There isn't enough yet. Paying late costs a ${late} fee. Tell the officer before the date, and don't take a costly loan elsewhere.`,
    redNoFee: "There isn't enough yet. Your loan paper doesn't show a late fee, so I can't say what paying late costs. Tell the officer before the date.",
    notSure: (a) => `You aren't sure the ${a} will come, so I haven't counted it.`,
    graceUnknown: (late) => `The money comes after the due date, and your loan paper doesn't say whether there are grace days, so I can't tell whether paying then costs the ${late} late fee. Ask the officer before the date.`,
    cantTell: { input: "I can't tell from these numbers. Tap the one that's wrong to change it.", emi: "Your loan paper doesn't show the instalment, so I can't tell. Ask the officer." },
    otherAsk: "How much extra would the other loan take back in all?",
    other: (late, other, costlier) => `You said the other loan would take ${other} extra; the late fee is ${late}.${costlier ? " The loan costs more." : ""} Talk to the officer first.`,
    handoffAsk: "Shall I tell the officer you'd like to talk? Say yes or no.",
    handoffYes: "Done: the officer has been told and will talk to you. Nothing about your money was sent.",
    handoffNo: "All right, nothing was sent. Tell the officer yourself before the date.",
    ui: { title: "Should I pay?", back: "Back", again: "Again", light: { green: "Yes, pay", amber: "Inside grace days", red: "Tell the officer" }, lateFee: "Late fee", other: "Other loan (you said)", tell: "Yes, tell", dont: "No", today: "today", none: "Nothing", sent: "Officer told", sure: "Sure", notSure: "Not sure", compare: "Someone offering a loan?", cantTell: "Can't tell" },
  },
  ui: { title: "What will you do?", cash: "In hand", must: "Essentials", due: "Instalment", coming: "Money coming", nothing: "Nothing", inDays: (n) => (n === 1 ? "tomorrow" : `in ${n} days`), tile: { pay: "Pay now", wait: "Pay when money comes", call: "Tell the officer" }, explained: "Explained", sealedSub: "All five explained, and you chose right in situations from your life" },
}

// ---- machine-drafted: needs native review ----

const mr: ScenarioLines = {
  intro: "आता तुमच्या आयुष्यासारख्या दोन-तीन परिस्थिती ऐका. प्रत्येक वेळी सांगा तुम्ही काय कराल: पहिला, दुसरा की तिसरा.",
  shock: {
    animalSick: (m) => `म्हैस आजारी आहे, औषधाला ${m} लागतील.`,
    milkDrop: () => "उन्हाळ्यात दूध कमी झालं आहे.",
    illness: (m) => `मुलाला ताप आहे, औषधाला ${m} लागतील.`,
    schoolFees: (m) => `शाळेची फी ${m} भरायची आहे.`,
    rain: () => "पावसामुळे आठवडाभर काम झालं नाही.",
    monsoon: () => "या वर्षी पाऊस कमी झाला, पीक कमी आलं.",
    latePay: () => "या वेळी पैसे उशिरा मिळतील.",
    festival: () => "सणाचे दिवस आहेत, काम जास्त आहे.",
    harvest: () => "पीक कापलं आहे, विकायचं आहे.",
    marketDown: () => "बाजारात भाव पडले, भाजी स्वस्तात विकली.",
    ordersLate: () => "शिवणकामाच्या ऑर्डरचे पैसे उशिरा मिळतील.",
    fewerDays: () => "या महिन्यात कमी दिवस काम मिळालं.",
    wedding: () => "घरी लग्न होतं, पैसे त्यात गेले.",
    lowSeason: () => "हा कमी कमाईचा महिना आहे.",
    otherKisht: () => "याच आठवड्यात बचत गटाचा हप्ताही भरला, हातात कमी उरले.",
  },
  cash: (a) => `हातात ${a} आहेत.`,
  due: (d) => (d === 1 ? "हप्ता उद्या भरायचा आहे." : `हप्ता ${d} दिवसांनी भरायचा आहे.`),
  incoming: (src, a, d) => (d === 1 ? `${src} ${a} उद्या येतील.` : `${src} ${a} ${d} दिवसांनी येतील.`),
  nothing: "पुढच्या महिन्यापर्यंत आणखी पैसे येणार नाहीत.",
  source: { dairy: "दुधाचे पैसे", vendor: "विक्रीचे पैसे", tailoring: "शिवणकामाचे पैसे", dailyWage: "मजुरीचे पैसे", farming: "पिकाचे पैसे", kirana: "दुकानाचे पैसे", salaried: "पगाराचे पैसे", other: "कमाईचे पैसे" },
  what: "तुम्ही काय कराल?",
  ordinal: ["पहिला", "दुसरा", "तिसरा"],
  action: { pay: "आत्ताच हप्ता भरा", wait: "आधी गरजेचा खर्च करा, पैसे आल्यावर हप्ता भरा", call: "हप्त्याच्या तारखेआधी अधिकाऱ्यांना सांगा" },
  stop: ".",
  ask: {
    lateFee: (d) => `आणि हप्ता ${d} दिवस उशिरा भरला, तर किती जास्त द्यावे लागतील?`,
    monthly: "आणि दर महिन्याचा हप्ता किती आहे?",
    total: "आणि या कर्जात एकूण किती परत द्यायचे आहेत?",
    earlyPayoff: (m, per) => `आणि ${m} व्या महिन्यात पूर्ण कर्ज फेडलं, तर प्रत्येक ${per} वर किती जास्त?`,
  },
  right: "बरोबर.",
  rightWas: (o, a) => `बरोबर होतं: ${o}, ${a}.`,
  why: {
    green: (left) => `गरजेच्या खर्चानंतरही हप्त्याचे पैसे आहेत. हप्ता वेळेवर भरा: ${left} उरतील.`,
    amber: (after, g) => `तारखेला पैसे कमी आहेत, पण पैसे तारखेनंतर ${after} दिवसांनी येतील, ${g} दिवसांच्या सवलतीत. तेव्हा भरा: दंड नाही.`,
    red: (late, g) => (g > 0 ? "सवलतीच्या दिवसांतही पूर्ण पैसे येणार नाहीत." : "तारखेपर्यंत पूर्ण पैसे येणार नाहीत.") + ` उशीर झाला तर ${late} दंड. म्हणून तारखेआधी अधिकाऱ्यांना सांगा, आणि दुसरीकडून महाग कर्ज घेऊ नका.`,
  },
  simpler: {
    cash: (c, m, l) => (m ? `हातात ${c}. आधी गरजेचा खर्च ${m}, म्हणजे उरतात ${l}.` : `हातात ${c}.`),
    kisht: (e) => `हप्ता ${e} आहे.`,
    comes: (a, after) => (after <= 0 ? `${a} तारखेआधी येतील.` : `${a} तारखेनंतर ${after} दिवसांनी येतील.`),
    grace: (g) => (g > 0 ? `सवलत ${g} दिवसांची आहे.` : "सवलतीचे दिवस नाहीत."),
  },
  late: {
    inside: (g) => `${g} दिवसांच्या सवलतीत भरलं तर दंड नाही.`,
    after: (fee, g) => (g > 0 ? `${g} दिवसांच्या सवलतीनंतर भरलं तर ${fee} दंड.` : `तारखेनंतर भरलं तर ${fee} दंड.`),
  },
  payoff: {
    charged: (w, per, amt) => `${w} महिन्यांच्या आत पूर्ण फेडलं तर प्रत्येक ${per} वर ${amt} जास्त.`,
    free: (m) => `${m} व्या महिन्यात पूर्ण फेडलं तर जास्त पैसे नाहीत.`,
  },
  monthlyIs: (e) => `दर महिन्याचा हप्ता ${e} आहे.`,
  totalIs: (t, e, n) => `एकूण ${t} परत द्यायचे: ${e} चे ${n} हप्ते.`,
  sayChoice: "पहिला, दुसरा की तिसरा सांगा, किंवा चित्र दाबा.",
  graceCard: (g) => `हप्त्याच्या तारखेनंतर ${g} दिवस दंड नाही.`,
  callCard: "हप्ता भरायला अडचण असेल, तर तारखेआधी अधिकाऱ्यांना सांगा.",
  rest: "तुमच्या कागदावरच्या बाकी गोष्टीही ऐकून घ्या.",
  changed: "तुमच्या कर्जाच्या अटी बदलल्या आहेत. नव्या अटींनी पुन्हा सुरू करूया.",
  sarathi: {
    chip: "पैसे देऊ का?",
    start: "ठीक आहे, पाहूया.",
    ask: {
      cash: "आत्ता हातात किती पैसे आहेत?",
      must: "हप्त्याच्या तारखेपर्यंत गरजेचा खर्च किती आहे? जेवण, औषध, शाळा.",
      incoming: "तारखेच्या आसपास कामाचा खर्च (चारा, माल) वजा करून किती पैसे येतील? काही येणार नसतील तर 'काही नाही' म्हणा.",
      inDays: "ते पैसे किती दिवसांत येतील?",
      sure: "ते पैसे नक्की येतील का? 'नक्की' किंवा 'नक्की नाही' म्हणा.",
      due: "हप्ता किती दिवसांत भरायचा आहे?",
    },
    green: (left, when) => (when ? `हो. पैसे ${when} येतील, तारखेआधी: तेव्हा हप्ता भरा, ${left} उरतील. आले नाहीत, तर तारखेआधी अधिकाऱ्यांना सांगा.` : `हो, हप्ता भरा. त्यानंतर ${left} उरतील.`),
    amber: (when, after, g) => `तारखेला पैसे कमी पडतील. पैसे ${when} येतील: तारखेनंतर ${after} दिवसांनी, तुमच्या कागदावर लिहिलेल्या ${g} दिवसांच्या सवलतीत. येताच हप्ता भरा: तेव्हा दंड नाही. आले नाहीत, तर अधिकाऱ्यांना सांगा.`,
    red: (late) => `अजून पुरेसे पैसे नाहीत. उशीर झाला तर ${late} दंड लागेल. तारखेआधी अधिकाऱ्यांना सांगा, आणि दुसरीकडून महाग कर्ज घेऊ नका.`,
    redNoFee: "अजून पुरेसे पैसे नाहीत. तुमच्या कागदावर उशिराचा दंड लिहिलेला नाही, म्हणून उशिराने किती लागेल हे मी सांगू शकत नाही. तारखेआधी अधिकाऱ्यांना सांगा.",
    notSure: (a) => `${a} नक्की येतील असे तुम्हाला वाटत नाही, म्हणून मी ते मोजले नाहीत.`,
    graceUnknown: (late) => `पैसे तारखेनंतर येतील, आणि तुमच्या कागदावर सवलतीचे दिवस लिहिलेले नाहीत. म्हणून तेव्हा ${late} दंड लागेल की नाही, हे मी नक्की सांगू शकत नाही. तारखेआधी अधिकाऱ्यांना विचारा.`,
    cantTell: { input: "या रकमांवरून मी सांगू शकत नाही. जी रक्कम चुकीची आहे, ती दाबून बदला.", emi: "तुमच्या कागदावर हप्ता लिहिलेला नाही, म्हणून मी सांगू शकत नाही. अधिकाऱ्यांना विचारा." },
    otherAsk: "दुसरे कर्ज एकूण किती जास्त परत घेईल?",
    other: (late, other, costlier) => `तुम्ही सांगितले, दुसरे कर्ज ${other} जास्त घेईल. उशिराचा दंड ${late} आहे.${costlier ? " म्हणजे कर्ज जास्त महाग आहे." : ""} आधी अधिकाऱ्यांशी बोला.`,
    handoffAsk: "तुम्हाला बोलायचे आहे असे मी अधिकाऱ्यांना सांगू का? हो किंवा नाही म्हणा.",
    handoffYes: "ठीक आहे, अधिकाऱ्यांना सांगितले. ते तुमच्याशी बोलतील. तुमच्या पैशांबद्दल काहीही पाठवले नाही.",
    handoffNo: "ठीक आहे, काहीही पाठवले नाही. तारखेआधी स्वतः अधिकाऱ्यांना सांगा.",
    ui: { title: "पैसे देऊ का?", back: "मागे", again: "पुन्हा", light: { green: "हो, भरा", amber: "सवलतीच्या दिवसांत", red: "अधिकाऱ्यांना सांगा" }, lateFee: "उशिराचा दंड", other: "दुसरे कर्ज (तुम्ही सांगितले)", tell: "हो, सांगा", dont: "नाही", today: "आज", none: "काही नाही", sent: "अधिकाऱ्यांना सांगितले", sure: "नक्की", notSure: "नक्की नाही", compare: "कोणी कर्ज देत आहे?", cantTell: "सांगता येत नाही" },
  },
  ui: { title: "तुम्ही काय कराल?", cash: "हातात", must: "गरजेचा खर्च", due: "हप्ता", coming: "येणारे पैसे", nothing: "काही नाही", inDays: (n) => (n === 1 ? "उद्या" : `${n} दिवसांनी`), tile: { pay: "आत्ता भरा", wait: "पैसे आल्यावर भरा", call: "अधिकाऱ्यांना सांगा" }, explained: "समजावून सांगितले", sealedSub: "पाचही गोष्टी ऐकल्या, आणि तुमच्या आयुष्यातील प्रसंगांत योग्य निर्णय निवडला" },
}

const ta: ScenarioLines = {
  intro: "இப்போது உங்கள் வாழ்க்கையில் நடப்பது போல இரண்டு மூன்று சூழ்நிலைகள். ஒவ்வொரு முறையும் நீங்கள் என்ன செய்வீர்கள் என்று சொல்லுங்கள்: முதலாவது, இரண்டாவது அல்லது மூன்றாவது.",
  shock: {
    animalSick: (m) => `எருமைக்கு உடம்பு சரியில்லை, மருந்துக்கு ${m} ஆகும்.`,
    milkDrop: () => "வெயில் காலத்தில் பால் குறைந்துவிட்டது.",
    illness: (m) => `குழந்தைக்கு காய்ச்சல், மருந்துக்கு ${m} ஆகும்.`,
    schoolFees: (m) => `பள்ளிக் கட்டணம் ${m} கட்ட வேண்டும்.`,
    rain: () => "மழையால் ஒரு வாரம் வேலை இல்லை.",
    monsoon: () => "இந்த முறை மழை குறைவு, விளைச்சல் குறைவு.",
    latePay: () => "இந்த முறை பணம் தாமதமாக வரும்.",
    festival: () => "பண்டிகை காலம், வேலை அதிகம்.",
    harvest: () => "அறுவடை முடிந்தது, விற்க வேண்டும்.",
    marketDown: () => "சந்தையில் விலை குறைந்தது, காய்கறி மலிவாக விற்றது.",
    ordersLate: () => "தையல் ஆர்டர் பணம் தாமதமாக வரும்.",
    fewerDays: () => "இந்த மாதம் குறைந்த நாட்களே வேலை கிடைத்தது.",
    wedding: () => "வீட்டில் கல்யாணம் நடந்தது, பணம் அதில் போனது.",
    lowSeason: () => "இது வருமானம் குறைவான மாதம்.",
    otherKisht: () => "இந்த வாரமே குழு தவணையும் கட்டினோம், கையில் குறைவாக உள்ளது.",
  },
  cash: (a) => `கையில் ${a} இருக்கிறது.`,
  due: (d) => (d === 1 ? "தவணை நாளை கட்ட வேண்டும்." : `தவணை ${d} நாளில் கட்ட வேண்டும்.`),
  incoming: (src, a, d) => (d === 1 ? `${src} ${a} நாளை வரும்.` : `${src} ${a} ${d} நாளில் வரும்.`),
  nothing: "அடுத்த மாதம் வரை வேறு பணம் வராது.",
  source: { dairy: "பால் பணம்", vendor: "விற்பனைப் பணம்", tailoring: "தையல் பணம்", dailyWage: "கூலிப் பணம்", farming: "விளைச்சல் பணம்", kirana: "கடைப் பணம்", salaried: "சம்பளம்", other: "வருமானம்" },
  what: "நீங்கள் என்ன செய்வீர்கள்?",
  ordinal: ["முதலாவது", "இரண்டாவது", "மூன்றாவது"],
  action: { pay: "இப்போதே தவணையைக் கட்டுங்கள்", wait: "முதலில் அவசியச் செலவு, பணம் வந்ததும் தவணையைக் கட்டுங்கள்", call: "தவணைத் தேதிக்கு முன் அதிகாரியிடம் சொல்லுங்கள்" },
  stop: ".",
  ask: {
    lateFee: (d) => `தவணையை ${d} நாள் தாமதமாகக் கட்டினால், எவ்வளவு அதிகம் கட்ட வேண்டும்?`,
    monthly: "ஒவ்வொரு மாதமும் தவணை எவ்வளவு?",
    total: "இந்தக் கடனில் மொத்தம் எவ்வளவு திருப்பிக் கட்ட வேண்டும்?",
    earlyPayoff: (m, per) => `${m}வது மாதத்தில் முழுக் கடனையும் அடைத்தால், ஒவ்வொரு ${per}க்கும் எவ்வளவு அதிகம்?`,
  },
  right: "சரி.",
  rightWas: (o, a) => `சரியானது: ${o}, ${a}.`,
  why: {
    green: (left) => `அவசியச் செலவுக்குப் பிறகும் தவணைப் பணம் இருக்கிறது. நேரத்தில் கட்டுங்கள்: ${left} மீதம் இருக்கும்.`,
    amber: (after, g) => `தேதியன்று பணம் குறைவு, ஆனால் தேதிக்கு ${after} நாள் கழித்து, ${g} நாள் சலுகைக்குள் பணம் வரும். அப்போது கட்டுங்கள்: அபராதம் இல்லை.`,
    red: (late, g) => (g > 0 ? "சலுகை நாட்களுக்குள்ளும் முழுப் பணம் வராது." : "தேதிக்குள் முழுப் பணம் வராது.") + ` தாமதமானால் ${late} அபராதம். அதனால் தேதிக்கு முன் அதிகாரியிடம் சொல்லுங்கள், வேறு இடத்தில் அதிக வட்டிக்குக் கடன் வாங்காதீர்கள்.`,
  },
  simpler: {
    cash: (c, m, l) => (m ? `கையில் ${c}. முதலில் அவசியச் செலவு ${m}, மீதம் ${l}.` : `கையில் ${c}.`),
    kisht: (e) => `தவணை ${e}.`,
    comes: (a, after) => (after <= 0 ? `${a} தேதிக்கு முன் வரும்.` : `${a} தேதிக்கு ${after} நாள் கழித்து வரும்.`),
    grace: (g) => (g > 0 ? `சலுகை ${g} நாள்.` : "சலுகை நாட்கள் இல்லை."),
  },
  late: {
    inside: (g) => `${g} நாள் சலுகைக்குள் கட்டினால் அபராதம் இல்லை.`,
    after: (fee, g) => (g > 0 ? `${g} நாள் சலுகைக்குப் பிறகு கட்டினால் ${fee} அபராதம்.` : `தேதிக்குப் பிறகு கட்டினால் ${fee} அபராதம்.`),
  },
  payoff: {
    charged: (w, per, amt) => `${w} மாதத்திற்கு முன் முழுவதும் அடைத்தால் ஒவ்வொரு ${per}க்கும் ${amt} அதிகம்.`,
    free: (m) => `${m}வது மாதத்தில் அடைத்தால் அதிகக் கட்டணம் இல்லை.`,
  },
  monthlyIs: (e) => `ஒவ்வொரு மாதமும் தவணை ${e}.`,
  totalIs: (t, e, n) => `மொத்தம் ${t} திருப்பிக் கட்ட வேண்டும்: ${e} வீதம் ${n} தவணைகள்.`,
  sayChoice: "முதலாவது, இரண்டாவது அல்லது மூன்றாவது என்று சொல்லுங்கள், அல்லது படத்தைத் தொடுங்கள்.",
  graceCard: (g) => `தவணைத் தேதிக்குப் பிறகு ${g} நாள் வரை அபராதம் இல்லை.`,
  callCard: "தவணை கட்ட சிரமம் இருந்தால், தேதிக்கு முன் அதிகாரியிடம் சொல்லுங்கள்.",
  rest: "உங்கள் கடன் தாளில் உள்ள மற்ற விஷயங்களையும் கேளுங்கள்.",
  changed: "உங்கள் கடனின் நிபந்தனைகள் மாறிவிட்டன. புதிய நிபந்தனைகளுடன் மீண்டும் தொடங்குவோம்.",
  sarathi: {
    chip: "பணம் கட்டலாமா?",
    start: "சரி, பார்க்கலாம்.",
    ask: {
      cash: "இப்போ கையில எவ்வளவு பணம் இருக்கு?",
      must: "தவணை தேதிக்குள்ள அவசியச் செலவு எவ்வளவு? சாப்பாடு, மருந்து, பள்ளிக்கூடம்.",
      incoming: "தேதிக்கு பக்கத்துல, தொழில் செலவு (தீவனம், சரக்கு) போக எவ்வளவு பணம் வரும்? வரலைன்னா 'ஒன்றும் இல்லை'ன்னு சொல்லுங்க.",
      inDays: "அந்த பணம் எத்தனை நாள்ல வரும்?",
      sure: "அந்த பணம் நிச்சயமா வருமா? 'நிச்சயம்' இல்லைன்னா 'நிச்சயம் இல்லை'ன்னு சொல்லுங்க.",
      due: "தவணை எத்தனை நாள்ல கட்டணும்?",
    },
    green: (left, when) => (when ? `ஆமா. பணம் ${when} வரும், தேதிக்கு முன்னாடி: அப்போ தவணை கட்டுங்க, ${left} மீதி இருக்கும். வரலைன்னா, தேதிக்கு முன்னாடி அதிகாரிகிட்ட சொல்லுங்க.` : `ஆமா, தவணை கட்டுங்க. அதுக்கப்புறம் ${left} மீதி இருக்கும்.`),
    amber: (when, after, g) => `தேதி அன்னைக்கு பணம் குறையும். பணம் ${when} வரும்: தேதிக்கு ${after} நாள் கழித்து, உங்க காகிதத்துல இருக்கிற ${g} நாள் சலுகைக்குள்ள. வந்ததும் தவணை கட்டுங்க: அப்போ அபராதம் இல்ல. வரலைன்னா அதிகாரிகிட்ட சொல்லுங்க.`,
    red: (late) => `இப்போ முழு பணம் இல்ல. தாமதமானா ${late} அபராதம். தேதிக்கு முன்னாடியே அதிகாரிகிட்ட சொல்லுங்க, வேற இடத்துல அதிக செலவுல கடன் வாங்காதீங்க.`,
    redNoFee: "இப்போ முழு பணம் இல்ல. உங்க காகிதத்துல தாமத அபராதம் இல்லை, அதனால தாமதத்துக்கு எவ்வளவுன்னு என்னால சொல்ல முடியாது. தேதிக்கு முன்னாடி அதிகாரிகிட்ட சொல்லுங்க.",
    notSure: (a) => `${a} நிச்சயமா வரும்னு உங்களுக்குத் தெரியல, அதனால நான் அதை எண்ணல.`,
    graceUnknown: (late) => `பணம் தேதிக்கு அப்புறம் வரும், உங்க காகிதத்துல சலுகை நாட்கள் இல்லை. அதனால அப்போ ${late} அபராதம் உண்டா இல்லையான்னு என்னால உறுதியா சொல்ல முடியாது. தேதிக்கு முன்னாடி அதிகாரிகிட்ட கேளுங்க.`,
    cantTell: { input: "இந்தத் தொகைகளை வெச்சு என்னால சொல்ல முடியாது. தப்பான தொகையை அழுத்தி மாத்துங்க.", emi: "உங்க காகிதத்துல தவணை இல்லை, அதனால என்னால சொல்ல முடியாது. அதிகாரிகிட்ட கேளுங்க." },
    otherAsk: "வேற கடன் மொத்தம் எவ்வளவு கூடுதலா திருப்பி வாங்கும்?",
    other: (late, other, costlier) => `நீங்க சொன்னது: வேற கடன் ${other} கூடுதலா வாங்கும். தாமத அபராதம் ${late}.${costlier ? " அதாவது கடன் அதிக செலவு." : ""} முதல்ல அதிகாரிகிட்ட பேசுங்க.`,
    handoffAsk: "நீங்க பேச விரும்புறீங்கன்னு அதிகாரிகிட்ட சொல்லட்டுமா? ஆமா இல்லை சொல்லுங்க.",
    handoffYes: "சரி, அதிகாரிகிட்ட சொல்லிட்டேன். அவங்க உங்ககிட்ட பேசுவாங்க. உங்க பணம் பத்தி எதுவும் அனுப்பலை.",
    handoffNo: "சரி, எதுவும் அனுப்பலை. தேதிக்கு முன்னாடி நீங்களே அதிகாரிகிட்ட சொல்லுங்க.",
    ui: { title: "பணம் கட்டலாமா?", back: "பின்னால்", again: "மறுபடி", light: { green: "ஆமா, கட்டுங்க", amber: "சலுகை நாட்களில்", red: "அதிகாரிகிட்ட சொல்லுங்க" }, lateFee: "தாமத அபராதம்", other: "வேற கடன் (நீங்க சொன்னது)", tell: "ஆமா, சொல்லுங்க", dont: "இல்லை", today: "இன்னைக்கு", none: "ஒன்றும் இல்லை", sent: "அதிகாரிகிட்ட சொன்னது", sure: "நிச்சயம்", notSure: "நிச்சயம் இல்லை", compare: "யாராவது கடன் தர்றாங்களா?", cantTell: "சொல்ல முடியல" },
  },
  ui: { title: "நீங்கள் என்ன செய்வீர்கள்?", cash: "கையில்", must: "அவசியச் செலவு", due: "தவணை", coming: "வரும் பணம்", nothing: "இல்லை", inDays: (n) => (n === 1 ? "நாளை" : `${n} நாளில்`), tile: { pay: "இப்போதே கட்டுங்கள்", wait: "பணம் வந்ததும் கட்டுங்கள்", call: "அதிகாரியிடம் சொல்லுங்கள்" }, explained: "விளக்கப்பட்டது", sealedSub: "ஐந்தையும் கேட்டீர்கள், உங்கள் வாழ்க்கைச் சூழல்களில் சரியான முடிவைத் தேர்ந்தெடுத்தீர்கள்" },
}

const kn: ScenarioLines = {
  intro: "ಈಗ ನಿಮ್ಮ ಜೀವನದಲ್ಲಿ ಆಗುವಂತಹ ಎರಡು ಮೂರು ಸನ್ನಿವೇಶಗಳು. ಪ್ರತಿ ಬಾರಿ ನೀವು ಏನು ಮಾಡುತ್ತೀರಿ ಎಂದು ಹೇಳಿ: ಮೊದಲನೆಯದು, ಎರಡನೆಯದು ಅಥವಾ ಮೂರನೆಯದು.",
  shock: {
    animalSick: (m) => `ಎಮ್ಮೆಗೆ ಹುಷಾರಿಲ್ಲ, ಔಷಧಿಗೆ ${m} ಬೇಕು.`,
    milkDrop: () => "ಬೇಸಿಗೆಯಲ್ಲಿ ಹಾಲು ಕಡಿಮೆಯಾಗಿದೆ.",
    illness: (m) => `ಮಗುವಿಗೆ ಜ್ವರ, ಔಷಧಿಗೆ ${m} ಬೇಕು.`,
    schoolFees: (m) => `ಶಾಲೆಯ ಶುಲ್ಕ ${m} ಕಟ್ಟಬೇಕು.`,
    rain: () => "ಮಳೆಯಿಂದ ಒಂದು ವಾರ ಕೆಲಸ ಇರಲಿಲ್ಲ.",
    monsoon: () => "ಈ ಬಾರಿ ಮಳೆ ಕಡಿಮೆ, ಬೆಳೆ ಕಡಿಮೆ.",
    latePay: () => "ಈ ಬಾರಿ ಹಣ ತಡವಾಗಿ ಬರುತ್ತದೆ.",
    festival: () => "ಹಬ್ಬದ ಸಮಯ, ಕೆಲಸ ಹೆಚ್ಚು.",
    harvest: () => "ಬೆಳೆ ಕೊಯ್ಲಾಗಿದೆ, ಮಾರಾಟ ಮಾಡಬೇಕು.",
    marketDown: () => "ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಬೆಲೆ ಇಳಿಯಿತು, ತರಕಾರಿ ಅಗ್ಗವಾಗಿ ಮಾರಾಯಿತು.",
    ordersLate: () => "ಹೊಲಿಗೆ ಆರ್ಡರ್‌ಗಳ ಹಣ ತಡವಾಗಿ ಬರುತ್ತದೆ.",
    fewerDays: () => "ಈ ತಿಂಗಳು ಕಡಿಮೆ ದಿನ ಕೆಲಸ ಸಿಕ್ಕಿತು.",
    wedding: () => "ಮನೆಯಲ್ಲಿ ಮದುವೆ ಇತ್ತು, ಹಣ ಅದಕ್ಕೆ ಹೋಯಿತು.",
    lowSeason: () => "ಇದು ಆದಾಯ ಕಡಿಮೆ ಇರುವ ತಿಂಗಳು.",
    otherKisht: () => "ಇದೇ ವಾರ ಸಂಘದ ಕಂತೂ ಕಟ್ಟಿದೆವು, ಕೈಯಲ್ಲಿ ಕಡಿಮೆ ಉಳಿದಿದೆ.",
  },
  cash: (a) => `ಕೈಯಲ್ಲಿ ${a} ಇದೆ.`,
  due: (d) => (d === 1 ? "ಕಂತು ನಾಳೆ ಕಟ್ಟಬೇಕು." : `ಕಂತು ${d} ದಿನದಲ್ಲಿ ಕಟ್ಟಬೇಕು.`),
  incoming: (src, a, d) => (d === 1 ? `${src} ${a} ನಾಳೆ ಬರುತ್ತದೆ.` : `${src} ${a} ${d} ದಿನದಲ್ಲಿ ಬರುತ್ತದೆ.`),
  nothing: "ಮುಂದಿನ ತಿಂಗಳವರೆಗೆ ಬೇರೆ ಹಣ ಬರುವುದಿಲ್ಲ.",
  source: { dairy: "ಹಾಲಿನ ಹಣ", vendor: "ಮಾರಾಟದ ಹಣ", tailoring: "ಹೊಲಿಗೆಯ ಹಣ", dailyWage: "ಕೂಲಿ ಹಣ", farming: "ಬೆಳೆಯ ಹಣ", kirana: "ಅಂಗಡಿಯ ಹಣ", salaried: "ಸಂಬಳ", other: "ಸಂಪಾದನೆ" },
  what: "ನೀವು ಏನು ಮಾಡುತ್ತೀರಿ?",
  ordinal: ["ಮೊದಲನೆಯದು", "ಎರಡನೆಯದು", "ಮೂರನೆಯದು"],
  action: { pay: "ಈಗಲೇ ಕಂತು ಕಟ್ಟಿ", wait: "ಮೊದಲು ಅಗತ್ಯ ಖರ್ಚು ಮಾಡಿ, ಹಣ ಬಂದ ಮೇಲೆ ಕಂತು ಕಟ್ಟಿ", call: "ಕಂತಿನ ದಿನಾಂಕಕ್ಕೆ ಮುಂಚೆ ಅಧಿಕಾರಿಗೆ ಹೇಳಿ" },
  stop: ".",
  ask: {
    lateFee: (d) => `ಕಂತನ್ನು ${d} ದಿನ ತಡವಾಗಿ ಕಟ್ಟಿದರೆ, ಎಷ್ಟು ಹೆಚ್ಚು ಕಟ್ಟಬೇಕು?`,
    monthly: "ಪ್ರತಿ ತಿಂಗಳ ಕಂತು ಎಷ್ಟು?",
    total: "ಈ ಸಾಲದಲ್ಲಿ ಒಟ್ಟು ಎಷ್ಟು ಹಿಂದಿರುಗಿಸಬೇಕು?",
    earlyPayoff: (m, per) => `${m}ನೇ ತಿಂಗಳಲ್ಲಿ ಪೂರ್ತಿ ಸಾಲ ತೀರಿಸಿದರೆ, ಪ್ರತಿ ${per}ಗೆ ಎಷ್ಟು ಹೆಚ್ಚು?`,
  },
  right: "ಸರಿ.",
  rightWas: (o, a) => `ಸರಿಯಾದದ್ದು: ${o}, ${a}.`,
  why: {
    green: (left) => `ಅಗತ್ಯ ಖರ್ಚಿನ ನಂತರವೂ ಕಂತಿನ ಹಣ ಇದೆ. ಸಮಯಕ್ಕೆ ಕಟ್ಟಿ: ${left} ಉಳಿಯುತ್ತದೆ.`,
    amber: (after, g) => `ದಿನಾಂಕದಂದು ಹಣ ಕಡಿಮೆ, ಆದರೆ ದಿನಾಂಕದ ${after} ದಿನದ ನಂತರ, ${g} ದಿನಗಳ ರಿಯಾಯಿತಿಯೊಳಗೆ ಹಣ ಬರುತ್ತದೆ. ಆಗ ಕಟ್ಟಿ: ದಂಡ ಇಲ್ಲ.`,
    red: (late, g) => (g > 0 ? "ರಿಯಾಯಿತಿ ದಿನಗಳಲ್ಲೂ ಪೂರ್ತಿ ಹಣ ಬರುವುದಿಲ್ಲ." : "ದಿನಾಂಕದೊಳಗೆ ಪೂರ್ತಿ ಹಣ ಬರುವುದಿಲ್ಲ.") + ` ತಡವಾದರೆ ${late} ದಂಡ. ಆದ್ದರಿಂದ ದಿನಾಂಕಕ್ಕೆ ಮುಂಚೆ ಅಧಿಕಾರಿಗೆ ಹೇಳಿ, ಬೇರೆ ಕಡೆ ದುಬಾರಿ ಸಾಲ ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ.`,
  },
  simpler: {
    cash: (c, m, l) => (m ? `ಕೈಯಲ್ಲಿ ${c}. ಮೊದಲು ಅಗತ್ಯ ಖರ್ಚು ${m}, ಉಳಿಯುವುದು ${l}.` : `ಕೈಯಲ್ಲಿ ${c}.`),
    kisht: (e) => `ಕಂತು ${e}.`,
    comes: (a, after) => (after <= 0 ? `${a} ದಿನಾಂಕದ ಮೊದಲೇ ಬರುತ್ತದೆ.` : `${a} ದಿನಾಂಕದ ${after} ದಿನದ ನಂತರ ಬರುತ್ತದೆ.`),
    grace: (g) => (g > 0 ? `ರಿಯಾಯಿತಿ ${g} ದಿನ.` : "ರಿಯಾಯಿತಿ ದಿನಗಳಿಲ್ಲ."),
  },
  late: {
    inside: (g) => `${g} ದಿನಗಳ ರಿಯಾಯಿತಿಯೊಳಗೆ ಕಟ್ಟಿದರೆ ದಂಡ ಇಲ್ಲ.`,
    after: (fee, g) => (g > 0 ? `${g} ದಿನಗಳ ರಿಯಾಯಿತಿಯ ನಂತರ ಕಟ್ಟಿದರೆ ${fee} ದಂಡ.` : `ದಿನಾಂಕದ ನಂತರ ಕಟ್ಟಿದರೆ ${fee} ದಂಡ.`),
  },
  payoff: {
    charged: (w, per, amt) => `${w} ತಿಂಗಳ ಮೊದಲು ಪೂರ್ತಿ ತೀರಿಸಿದರೆ ಪ್ರತಿ ${per}ಗೆ ${amt} ಹೆಚ್ಚು.`,
    free: (m) => `${m}ನೇ ತಿಂಗಳಲ್ಲಿ ತೀರಿಸಿದರೆ ಹೆಚ್ಚು ಹಣ ಇಲ್ಲ.`,
  },
  monthlyIs: (e) => `ಪ್ರತಿ ತಿಂಗಳ ಕಂತು ${e}.`,
  totalIs: (t, e, n) => `ಒಟ್ಟು ${t} ಹಿಂದಿರುಗಿಸಬೇಕು: ${e} ರಂತೆ ${n} ಕಂತುಗಳು.`,
  sayChoice: "ಮೊದಲನೆಯದು, ಎರಡನೆಯದು ಅಥವಾ ಮೂರನೆಯದು ಎಂದು ಹೇಳಿ, ಅಥವಾ ಚಿತ್ರವನ್ನು ಒತ್ತಿ.",
  graceCard: (g) => `ಕಂತಿನ ದಿನಾಂಕದ ನಂತರ ${g} ದಿನ ದಂಡ ಇಲ್ಲ.`,
  callCard: "ಕಂತು ಕಟ್ಟಲು ತೊಂದರೆಯಾದರೆ, ದಿನಾಂಕಕ್ಕೆ ಮುಂಚೆ ಅಧಿಕಾರಿಗೆ ಹೇಳಿ.",
  rest: "ನಿಮ್ಮ ಸಾಲದ ಕಾಗದದಲ್ಲಿರುವ ಉಳಿದ ವಿಷಯಗಳನ್ನೂ ಕೇಳಿ.",
  changed: "ನಿಮ್ಮ ಸಾಲದ ಷರತ್ತುಗಳು ಬದಲಾಗಿವೆ. ಹೊಸ ಷರತ್ತುಗಳೊಂದಿಗೆ ಮತ್ತೆ ಶುರು ಮಾಡೋಣ.",
  sarathi: {
    chip: "ಹಣ ಕಟ್ಟಲಾ?",
    start: "ಸರಿ, ನೋಡೋಣ.",
    ask: {
      cash: "ಈಗ ಕೈಯಲ್ಲಿ ಎಷ್ಟು ಹಣ ಇದೆ?",
      must: "ಕಂತಿನ ದಿನಾಂಕದವರೆಗೆ ಅಗತ್ಯ ಖರ್ಚು ಎಷ್ಟು? ಊಟ, ಔಷಧಿ, ಶಾಲೆ.",
      incoming: "ದಿನಾಂಕದ ಆಸುಪಾಸಿನಲ್ಲಿ, ಕೆಲಸದ ಖರ್ಚು (ಮೇವು, ಸರಕು) ಕಳೆದು ಎಷ್ಟು ಹಣ ಬರುತ್ತದೆ? ಬರದಿದ್ದರೆ 'ಏನೂ ಇಲ್ಲ' ಎನ್ನಿ.",
      inDays: "ಆ ಹಣ ಎಷ್ಟು ದಿನದಲ್ಲಿ ಬರುತ್ತದೆ?",
      sure: "ಆ ಹಣ ಖಂಡಿತ ಬರುತ್ತದಾ? 'ಖಂಡಿತ' ಅಥವಾ 'ಖಂಡಿತ ಇಲ್ಲ' ಎನ್ನಿ.",
      due: "ಕಂತು ಎಷ್ಟು ದಿನದಲ್ಲಿ ಕಟ್ಟಬೇಕು?",
    },
    green: (left, when) => (when ? `ಹೌದು. ಹಣ ${when} ಬರುತ್ತದೆ, ದಿನಾಂಕಕ್ಕಿಂತ ಮೊದಲು: ಆಗ ಕಂತು ಕಟ್ಟಿ, ${left} ಉಳಿಯುತ್ತದೆ. ಬರದಿದ್ದರೆ, ದಿನಾಂಕಕ್ಕಿಂತ ಮೊದಲು ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿ.` : `ಹೌದು, ಕಂತು ಕಟ್ಟಿ. ಅದರ ನಂತರ ${left} ಉಳಿಯುತ್ತದೆ.`),
    amber: (when, after, g) => `ದಿನಾಂಕದಂದು ಹಣ ಕಡಿಮೆ ಬೀಳುತ್ತದೆ. ಹಣ ${when} ಬರುತ್ತದೆ: ದಿನಾಂಕದ ${after} ದಿನದ ನಂತರ, ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿರುವ ${g} ದಿನಗಳ ರಿಯಾಯಿತಿಯೊಳಗೆ. ಬಂದ ತಕ್ಷಣ ಕಂತು ಕಟ್ಟಿ: ಆಗ ದಂಡ ಇಲ್ಲ. ಬರದಿದ್ದರೆ ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿ.`,
    red: (late) => `ಈಗ ಪೂರ್ತಿ ಹಣ ಇಲ್ಲ. ತಡವಾದರೆ ${late} ದಂಡ. ದಿನಾಂಕಕ್ಕಿಂತ ಮೊದಲೇ ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿ, ಬೇರೆ ಕಡೆ ದುಬಾರಿ ಸಾಲ ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ.`,
    redNoFee: "ಈಗ ಪೂರ್ತಿ ಹಣ ಇಲ್ಲ. ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿ ತಡದ ದಂಡ ಇಲ್ಲ, ಹಾಗಾಗಿ ತಡವಾದರೆ ಎಷ್ಟು ಎಂದು ನಾನು ಹೇಳಲಾರೆ. ದಿನಾಂಕಕ್ಕಿಂತ ಮೊದಲು ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿ.",
    notSure: (a) => `${a} ಖಂಡಿತ ಬರುತ್ತದೆ ಎಂದು ನಿಮಗೆ ಅನಿಸುತ್ತಿಲ್ಲ, ಹಾಗಾಗಿ ನಾನು ಅದನ್ನು ಎಣಿಸಿಲ್ಲ.`,
    graceUnknown: (late) => `ಹಣ ದಿನಾಂಕದ ನಂತರ ಬರುತ್ತದೆ, ಮತ್ತು ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿ ರಿಯಾಯಿತಿ ದಿನಗಳಿಲ್ಲ. ಹಾಗಾಗಿ ಆಗ ${late} ದಂಡ ಬರುತ್ತದೋ ಇಲ್ಲವೋ ನಾನು ಖಚಿತವಾಗಿ ಹೇಳಲಾರೆ. ದಿನಾಂಕಕ್ಕಿಂತ ಮೊದಲು ಅಧಿಕಾರಿಯನ್ನು ಕೇಳಿ.`,
    cantTell: { input: "ಈ ಮೊತ್ತಗಳಿಂದ ನಾನು ಹೇಳಲಾರೆ. ತಪ್ಪಾದ ಮೊತ್ತವನ್ನು ಒತ್ತಿ ಬದಲಿಸಿ.", emi: "ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿ ಕಂತು ಇಲ್ಲ, ಹಾಗಾಗಿ ನಾನು ಹೇಳಲಾರೆ. ಅಧಿಕಾರಿಯನ್ನು ಕೇಳಿ." },
    otherAsk: "ಬೇರೆ ಸಾಲ ಒಟ್ಟು ಎಷ್ಟು ಹೆಚ್ಚು ವಾಪಸ್ ತೆಗೆದುಕೊಳ್ಳುತ್ತದೆ?",
    other: (late, other, costlier) => `ನೀವು ಹೇಳಿದ್ದು: ಬೇರೆ ಸಾಲ ${other} ಹೆಚ್ಚು ತೆಗೆದುಕೊಳ್ಳುತ್ತದೆ. ತಡದ ದಂಡ ${late}.${costlier ? " ಅಂದರೆ ಸಾಲ ಹೆಚ್ಚು ದುಬಾರಿ." : ""} ಮೊದಲು ಅಧಿಕಾರಿಯ ಜೊತೆ ಮಾತಾಡಿ.`,
    handoffAsk: "ನೀವು ಮಾತಾಡಬೇಕು ಅಂತ ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಲಾ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎನ್ನಿ.",
    handoffYes: "ಸರಿ, ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿದೆ. ಅವರು ನಿಮ್ಮ ಜೊತೆ ಮಾತಾಡುತ್ತಾರೆ. ನಿಮ್ಮ ಹಣದ ಬಗ್ಗೆ ಏನೂ ಕಳಿಸಿಲ್ಲ.",
    handoffNo: "ಸರಿ, ಏನೂ ಕಳಿಸಿಲ್ಲ. ದಿನಾಂಕಕ್ಕಿಂತ ಮೊದಲು ನೀವೇ ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿ.",
    ui: { title: "ಹಣ ಕಟ್ಟಲಾ?", back: "ಹಿಂದೆ", again: "ಮತ್ತೆ", light: { green: "ಹೌದು, ಕಟ್ಟಿ", amber: "ರಿಯಾಯಿತಿ ದಿನಗಳಲ್ಲಿ", red: "ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿ" }, lateFee: "ತಡದ ದಂಡ", other: "ಬೇರೆ ಸಾಲ (ನೀವು ಹೇಳಿದ್ದು)", tell: "ಹೌದು, ತಿಳಿಸಿ", dont: "ಇಲ್ಲ", today: "ಇವತ್ತು", none: "ಏನೂ ಇಲ್ಲ", sent: "ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿದೆ", sure: "ಖಂಡಿತ", notSure: "ಖಂಡಿತ ಇಲ್ಲ", compare: "ಯಾರಾದರೂ ಸಾಲ ಕೊಡುತ್ತಿದ್ದಾರಾ?", cantTell: "ಹೇಳಲಾಗುತ್ತಿಲ್ಲ" },
  },
  ui: { title: "ನೀವು ಏನು ಮಾಡುತ್ತೀರಿ?", cash: "ಕೈಯಲ್ಲಿ", must: "ಅಗತ್ಯ ಖರ್ಚು", due: "ಕಂತು", coming: "ಬರುವ ಹಣ", nothing: "ಇಲ್ಲ", inDays: (n) => (n === 1 ? "ನಾಳೆ" : `${n} ದಿನದಲ್ಲಿ`), tile: { pay: "ಈಗಲೇ ಕಟ್ಟಿ", wait: "ಹಣ ಬಂದ ಮೇಲೆ ಕಟ್ಟಿ", call: "ಅಧಿಕಾರಿಗೆ ಹೇಳಿ" }, explained: "ವಿವರಿಸಲಾಗಿದೆ", sealedSub: "ಐದನ್ನೂ ಕೇಳಿದಿರಿ, ನಿಮ್ಮ ಜೀವನದ ಸಂದರ್ಭಗಳಲ್ಲಿ ಸರಿಯಾದ ನಿರ್ಧಾರ ಆರಿಸಿದಿರಿ" },
}

export const SCENARIO_LINES: Record<ScenarioLang, ScenarioLines> = { hi, mr, ta, kn, en }

/** The three options, in order: "पहला: अभी किश्त दे दें। दूसरा: …" */
export function optionsLine(sc: Scenario, lang: ScenarioLang) {
  const L = SCENARIO_LINES[lang]
  return sc.options.map((o, i) => `${L.ordinal[i]}: ${L.action[o]}${L.stop}`).join(" ")
}

/** The situation, then "what will you do?" and the three options. Never the instalment itself: knowing it is part of the check. */
export function storyOf(sc: Scenario, _t: Terms, lang: ScenarioLang) {
  const L = SCENARIO_LINES[lang]
  const s = sc.snap
  const parts = [L.shock[sc.shock](rupees(s.mustSpend)), L.cash(rupees(s.cash)), L.due(s.daysToDue)]
  parts.push(s.incoming > 0 ? L.incoming(L.source[sc.archetype], rupees(s.incoming), s.incomingDaysAway) : L.nothing)
  parts.push(L.what, optionsLine(sc, lang))
  return parts.join(" ")
}

/** "I didn't understand": the same situation with the sums done for her, then the options again. */
export function simplerStory(sc: Scenario, t: Terms, lang: ScenarioLang) {
  const L = SCENARIO_LINES[lang]
  const s = sc.snap
  const parts = [L.simpler.cash(rupees(s.cash), s.mustSpend ? rupees(s.mustSpend) : "", rupees(s.cash - s.mustSpend)), L.simpler.kisht(rupees(t.emi))]
  if (s.incoming > 0) parts.push(L.simpler.comes(rupees(s.incoming), s.incomingDaysAway - s.daysToDue))
  parts.push(L.simpler.grace(t.grace), L.what, optionsLine(sc, lang))
  return parts.join(" ")
}

/** Why the right option is right, from Sarathi's rule. */
export function whyLine(sc: Scenario, t: Terms, lang: ScenarioLang) {
  const L = SCENARIO_LINES[lang]
  const s = sc.snap
  if (sc.light === "green") return L.why.green(rupees(s.cash - s.mustSpend + (s.incomingDaysAway <= s.daysToDue ? s.incoming : 0) - t.emi))
  if (sc.light === "amber") return L.why.amber(s.incomingDaysAway - s.daysToDue, t.grace)
  return L.why.red(rupees(t.lateFee), t.grace)
}

/** The number part's question. */
export function numberAsk(q: Question, t: Terms, lang: ScenarioLang) {
  const A = SCENARIO_LINES[lang].ask
  switch (q.fact) {
    case "lateFee":
      return A.lateFee(q.scenario?.late ?? 1)
    case "monthly":
      return A.monthly
    case "total":
      return A.total
    default:
      return A.earlyPayoff(q.month ?? 1, rupees(t.charge.per))
  }
}

/**
  "I'm not sure" on the number: the rule again, a simpler way, with both sides of it where it has
  two (inside the grace days and after them; inside the window and after it), so she still works
  out this question herself. The instalment and the total have only one side: said plainly.
*/
export function numberHelp(sc: Scenario, q: Question, t: Terms, lang: ScenarioLang) {
  const L = SCENARIO_LINES[lang]
  switch (sc.fact) {
    case "lateFee":
      return t.grace > 0 ? `${L.graceCard(t.grace)} ${L.late.after(rupees(t.lateFee), t.grace)}` : L.late.after(rupees(t.lateFee), 0)
    case "monthly":
      return L.monthlyIs(rupees(t.emi))
    case "total":
      return L.totalIs(rupees(t.total), rupees(t.emi), t.months)
    case "earlyPayoff":
      return t.foreclosure.pct > 0 ? L.payoff.charged(t.foreclosure.withinMonths, rupees(t.charge.per), rupees(t.charge.amount)) : L.payoff.free(q.month ?? 1)
  }
}

/** After a wrong number, or a wrong choice: the right amount, said plainly. */
export function numberWhy(sc: Scenario, q: Question, t: Terms, lang: ScenarioLang) {
  const L = SCENARIO_LINES[lang]
  switch (sc.fact) {
    case "lateFee":
      return q.expected === 0 ? L.late.inside(t.grace) : L.late.after(rupees(t.lateFee), t.grace)
    case "monthly":
      return L.monthlyIs(rupees(t.emi))
    case "total":
      return L.totalIs(rupees(t.total), rupees(t.emi), t.months)
    case "earlyPayoff":
      return q.expected === 0 ? L.payoff.free(q.month ?? 1) : L.payoff.charged(t.foreclosure.withinMonths, rupees(t.charge.per), rupees(t.charge.amount))
  }
}

// ---------------- Sarathi: "paisa de doon?" ----------------

/** A number of days in her words: today, tomorrow, in N days. */
export function whenText(days: number, lang: ScenarioLang) {
  const L = SCENARIO_LINES[lang]
  return days <= 0 ? L.sarathi.ui.today : L.ui.inDays(days)
}

/**
  Sarathi's answer, from decide(): one short sentence for her light, and the rule of any fact she
  tripped on in the check (weakFacts), so the reminder lands where she needs it.
*/
export function sarathiLine(d: Decision, t: Pick<Terms, "emi" | "lateFee" | "grace">, lang: ScenarioLang, weak: FactId[] = []): string {
  const L = SCENARIO_LINES[lang]
  const S = L.sarathi
  // no light: only what to change, or whom to ask
  if (d.light === null) return d.unsure.includes("emi") ? S.cantTell.emi : S.cantTell.input
  // red says what it couldn't count or confirm, first
  const red = () =>
    [
      d.unsure.includes("income") ? S.notSure(rupees(d.notCounted)) : "",
      d.unsure.includes("grace") ? S.graceUnknown(rupees(t.lateFee)) : d.unsure.includes("lateFee") ? S.redNoFee : S.red(rupees(t.lateFee)),
    ]
      .filter(Boolean)
      .join(" ")
  const main =
    d.light === "green" ? S.green(rupees(d.left ?? 0), d.payOnDay ? whenText(d.payOnDay, lang) : null) : d.light === "amber" ? S.amber(whenText(d.payOnDay ?? 0, lang), d.afterDue ?? 0, t.grace) : red()
  const extra: string[] = []
  // red already says the late fee
  if (weak.includes("lateFee") && d.light !== "red") extra.push(L.late.after(rupees(t.lateFee), t.grace))
  if (weak.includes("monthly")) extra.push(L.monthlyIs(rupees(t.emi)))
  return [main, ...extra].join(" ")
}

/** Red: the other lender's extra, in her words, next to the late fee. Arithmetic only, never advice. */
export function otherLine(lateFee: number, other: number, lang: ScenarioLang) {
  return SCENARIO_LINES[lang].sarathi.other(rupees(lateFee), rupees(other), other > lateFee)
}
