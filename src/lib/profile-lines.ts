/*
  What Sakhi says for Jeevan Chitra (profile.ts) and her units, in the five languages the profile
  and the scenarios are written for. The other six languages keep the two money questions
  (checks-lines.ts) until these lines exist for them.

  Hindi and English were written for this. Marathi, Tamil and Kannada are machine-drafted and need
  review by a native speaker before real use (NATIVE_REVIEW). They avoid case endings joined to
  names and amounts where they can ("भिशी: दर महिन्याला ₹500"), which are the easiest to get wrong.
*/
import type { Lang } from "./numbers"
import { rupees as r } from "./utils"
import { unitMath, SEASONS, SEASON_MONTHS, type Archetype, type Obligation, type Part, type Profile, type Rhythm, type Season } from "./profile"

export type ProfileLang = "hi" | "mr" | "ta" | "kn" | "en"
export const PROFILE_LANGS: ProfileLang[] = ["hi", "mr", "ta", "kn", "en"]
/** machine-drafted: a native speaker must read these before they are used with borrowers */
export const NATIVE_REVIEW: ProfileLang[] = ["mr", "ta", "kn"]
export const hasProfile = (l: Lang): l is ProfileLang => (PROFILE_LANGS as Lang[]).includes(l)

export type ProfileLines = {
  /** said inside the first question: what the profile is for, and what it is never used for */
  promise: string
  workAsk: string
  timingAsk: string
  amountsAsk: string
  badAsk: string
  otherAsk: string
  otherHowMuch: string
  fixAsk: string
  thanks: string
  /** what she said wasn't one of the words Samjha knows: say it again, or tap a picture */
  unclear: string
  // ---- the read-back, built from pieces ----
  heard: string
  right: string
  sep: string
  work: Record<Archetype, string>
  rhythm: Record<Rhythm, string>
  seasons: (s: Season[]) => string
  months: (m: number[]) => string
  someMonths: string
  lowAfter: (where: string) => string
  lowAlone: (where: string) => string
  amounts: { both: (g: number, b: number) => string; nothingBad: (g: number) => string; same: (g: number) => string; good: (g: number) => string; bad: (b: number) => string }
  names: Record<Obligation, string>
  unnamed: string
  and: string
  otherNone: string
  otherMonthly: (m: number, names: string) => string
  otherKinds: (names: string) => string
  // ---- her units ----
  /** the instalment as days of what a month leaves after her work's costs (hard: a hard month). Never what she earns, out loud */
  days: (d: number, a: Archetype, hard: boolean) => string
  overMonth: (hard: boolean, a: Archetype) => string
  /** the instalment as a week's share: a picture, never "keep this aside" */
  perWeek: (w: number) => string
  /** the instalments until the next harvest, saying the six months it assumes */
  perHarvest: (amount: number, kishts: number) => string
  /** said after every one of them: a rough picture, to explain, not a verdict on whether she can pay */
  guess: string
  ui: {
    title: string
    work: string
    timing: string
    good: string
    bad: string
    hardWhen: string
    other: string
    none: string
    skip: string
    /** skips all four: she'd rather not say */
    decline: string
    /** a hard month with nothing coming in */
    nothing: string
    same: string
    perMonth: string
    right: string
    change: string
    archetype: Record<Archetype, string>
    rhythm: Record<Rhythm, string>
    season: Record<Season, string>
    part: Record<Part, string>
    /** the card's sum behind her units; base says which month it is from */
    units: { title: string; aDay: string; days: string; base: (hard: boolean) => string; harvest: string; guess: string }
  }
}

const join = (xs: string[], and: string) => (xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " " + and + " " + xs[xs.length - 1])

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const HI_MONTHS = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"]
const MR_MONTHS = ["जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून", "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"]
const TA_MONTHS = ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"]
const KN_MONTHS = ["ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಮಾರ್ಚ್", "ಏಪ್ರಿಲ್", "ಮೇ", "ಜೂನ್", "ಜುಲೈ", "ಆಗಸ್ಟ್", "ಸೆಪ್ಟೆಂಬರ್", "ಅಕ್ಟೋಬರ್", "ನವೆಂಬರ್", "ಡಿಸೆಂಬರ್"]
const named = (names: string[], m: number[]) => m.map((x) => names[x - 1])

export const PROFILE_LINES: Record<ProfileLang, ProfileLines> = {
  en: {
    promise: "This is only for explaining, never for deciding your loan.",
    workAsk:
      "Before the loan, a little about your work, so I can explain it in your own money. This is only for explaining, never for deciding your loan. What work brings money home? For example milk, vegetables, tailoring, daily wages, farming or a shop.",
    timingAsk: "When does the money come? Every day, every week, every month, or at harvest? And in which months is it less?",
    amountsAsk: "After the costs of your work, roughly how much is left for your home in a good month? And in a hard month? A rough amount is fine.",
    badAsk: "And in a hard month, after costs, how much?",
    otherAsk: "Do you pay anything else every month: another loan's instalment, a chit fund, or your group? How much? If nothing, say none.",
    otherHowMuch: "How much every month?",
    fixAsk: "What should I change? Your work, when money comes, how much, or other payments?",
    thanks: "Thank you. Now your loan, in your own money.",
    unclear: "Sorry, I didn't catch that. Say it again, or tap a picture.",
    heard: "I heard: ",
    right: "Is that right?",
    sep: ". ",
    work: {
      dairy: "you work with milk and cattle",
      vendor: "you sell vegetables or goods",
      tailoring: "you do tailoring",
      dailyWage: "you work for daily wages",
      farming: "you farm",
      kirana: "you run a shop",
      salaried: "you get a monthly salary",
      other: "you do your own work",
    },
    rhythm: {
      daily: "Money comes every day",
      weekly: "Money comes every week or two",
      monthly: "Money comes every month",
      seasonal: "Money comes at harvest time",
      lump: "Money comes now and then, all at once",
    },
    seasons: (s) => "in " + join(s.map((x) => "the " + x), "and"),
    months: (m) => "in " + join(named(EN_MONTHS, m), "and"),
    someMonths: "in some months",
    lowAfter: (w) => `, less ${w}`,
    lowAlone: (w) => `Less money comes ${w}`,
    amounts: {
      both: (g, b) => `After costs, a good month leaves about ${r(g)}, a hard month about ${r(b)}`,
      nothingBad: (g) => `After costs, a good month leaves about ${r(g)}, a hard month nothing`,
      same: (g) => `After costs, about ${r(g)} every month`,
      good: (g) => `After costs, about ${r(g)} a month`,
      bad: (b) => `After costs, a hard month leaves about ${r(b)}`,
    },
    names: { loan: "another loan", chit: "a chit fund", shg: "your group" },
    unnamed: "other payments",
    and: "and",
    otherNone: "No other instalments",
    otherMonthly: (m, n) => `${r(m)} every month to ${n}`,
    otherKinds: (n) => `Other payments: ${n}`,
    days: (d, a, hard) => `Going by what a ${hard ? "hard " : ""}month leaves after costs, one instalment is about ${d} days of your ${EN_INCOME[a]}.`,
    overMonth: (hard, a) => `One instalment is more than everything a ${hard ? "hard " : ""}month of your ${EN_INCOME[a]} leaves after costs.`,
    perWeek: (w) => `Week by week, one instalment is about ${r(w)} a week.`,
    perHarvest: (x, k) => `If the next harvest is six months away, the ${k} instalments until then come to ${r(x)}.`,
    guess: "It is only a rough picture, to explain.",
    ui: {
      title: "Your work and money",
      work: "Your work",
      timing: "When money comes",
      good: "A good month",
      bad: "A hard month",
      hardWhen: "When is it hard?",
      other: "Other payments every month",
      none: "None",
      skip: "Skip",
      decline: "I'd rather not say",
      nothing: "Nothing",
      same: "Same all year",
      perMonth: "a month",
      right: "Is this right?",
      change: "Tap what to change",
      archetype: { dairy: "Milk, cattle", vendor: "Vegetables, cart", tailoring: "Tailoring", dailyWage: "Daily wages", farming: "Farming", kirana: "Shop", salaried: "Salary", other: "Something else" },
      rhythm: { daily: "Every day", weekly: "Every week", monthly: "Every month", seasonal: "At harvest", lump: "Now and then" },
      season: { summer: "Summer", monsoon: "Monsoon", winter: "Winter" },
      part: { work: "Work", timing: "When it comes", amounts: "How much", other: "Other payments" },
      units: { title: "In your own money", aDay: "a day", days: "days", base: (hard) => (hard ? "what a hard month leaves after costs, as you told me" : "what a month leaves after costs, as you told me"), harvest: "if the next harvest is six months away", guess: "A rough picture, only to explain. It does not decide how much you can pay." },
    },
  },
  hi: {
    promise: "यह सिर्फ़ समझाने के लिए है, लोन तय करने के लिए नहीं।",
    workAsk:
      "लोन से पहले, आपके काम के बारे में थोड़ा, ताकि मैं आपके अपने पैसों में समझा सकूँ। यह सिर्फ़ समझाने के लिए है, लोन तय करने के लिए नहीं। घर में पैसा किस काम से आता है? जैसे दूध, सब्ज़ी, सिलाई, मज़दूरी, खेती या दुकान।",
    timingAsk: "पैसा कब आता है? रोज़, हर हफ़्ते, हर महीने, या फसल पर? और किन महीनों में कम आता है?",
    amountsAsk: "काम का खर्च निकालकर, अच्छे महीने में घर के लिए लगभग कितना बचता है? और मुश्किल महीने में? अंदाज़ा बताइए, चलेगा।",
    badAsk: "और मुश्किल महीने में, खर्च निकालकर कितना?",
    otherAsk: "क्या आप हर महीने कुछ और भी भरती हैं: किसी और लोन की किश्त, चिट फंड, या समूह का पैसा? कितना? कुछ नहीं, तो कहिए कोई नहीं।",
    otherHowMuch: "हर महीने कितना?",
    fixAsk: "क्या बदलना है? आपका काम, पैसा कब आता है, कितना आता है, या दूसरी किश्तें?",
    thanks: "धन्यवाद। अब आपका लोन, आपके अपने पैसों में।",
    unclear: "माफ़ कीजिए, समझ नहीं पाई। फिर से बताइए, या तस्वीर दबाइए।",
    heard: "मैंने सुना: ",
    right: "सही है?",
    sep: "। ",
    work: {
      dairy: "आप दूध और पशु का काम करती हैं",
      vendor: "आप सब्ज़ी या सामान बेचती हैं",
      tailoring: "आप सिलाई करती हैं",
      dailyWage: "आप मज़दूरी करती हैं",
      farming: "आप खेती करती हैं",
      kirana: "आपकी दुकान है",
      salaried: "आपको हर महीने तनख्वाह मिलती है",
      other: "आप अपना काम करती हैं",
    },
    rhythm: {
      daily: "पैसा रोज़ आता है",
      weekly: "पैसा हर हफ़्ते-दो हफ़्ते में आता है",
      monthly: "पैसा हर महीने आता है",
      seasonal: "पैसा फसल पर आता है",
      lump: "पैसा कभी-कभी, एक साथ आता है",
    },
    seasons: (s) => join(s.map((x) => HI_SEASON[x]), "और") + " में",
    months: (m) => join(named(HI_MONTHS, m), "और") + " में",
    someMonths: "कुछ महीनों में",
    lowAfter: (w) => `, ${w} कम`,
    lowAlone: (w) => `${w} पैसा कम आता है`,
    amounts: {
      both: (g, b) => `खर्च निकालकर, अच्छे महीने में लगभग ${r(g)}, मुश्किल महीने में लगभग ${r(b)}`,
      nothingBad: (g) => `खर्च निकालकर, अच्छे महीने में लगभग ${r(g)}, मुश्किल महीने में कुछ नहीं`,
      same: (g) => `खर्च निकालकर, हर महीने लगभग ${r(g)}`,
      good: (g) => `खर्च निकालकर, महीने में लगभग ${r(g)}`,
      bad: (b) => `खर्च निकालकर, मुश्किल महीने में लगभग ${r(b)}`,
    },
    names: { loan: "दूसरी किश्त", chit: "चिट फंड", shg: "समूह" },
    unnamed: "दूसरी किश्तों",
    and: "और",
    otherNone: "कोई और किश्त नहीं",
    otherMonthly: (m, n) => `हर महीने ${r(m)} ${n} में`,
    otherKinds: (n) => `आप ${n} में भी पैसा भरती हैं`,
    days: (d, a, hard) => `खर्च निकालकर, आपके ${hard ? "मुश्किल महीने" : "महीने"} के हिसाब से, एक किश्त यानी लगभग ${d} दिन की ${HI_INCOME[a]}।`,
    overMonth: (hard, a) => (hard ? `खर्च निकालकर, एक किश्त आपके मुश्किल महीने की पूरी ${HI_INCOME[a]} से भी ज़्यादा है।` : `खर्च निकालकर, एक किश्त आपकी पूरे महीने की ${HI_INCOME[a]} से भी ज़्यादा है।`),
    perWeek: (w) => `हफ़्ते के हिसाब से, एक किश्त यानी हर हफ़्ते लगभग ${r(w)}।`,
    perHarvest: (x, k) => `अगर अगली फसल छह महीने बाद है, तो तब तक की ${k} किश्तें मिलाकर ${r(x)} होती हैं।`,
    guess: "यह बस एक अंदाज़ा है, समझाने के लिए।",
    ui: {
      title: "आपका काम और पैसा",
      work: "आपका काम",
      timing: "पैसा कब आता है",
      good: "अच्छा महीना",
      bad: "मुश्किल महीना",
      hardWhen: "मुश्किल कब?",
      other: "हर महीने दूसरी किश्तें",
      none: "कोई नहीं",
      skip: "छोड़ें",
      decline: "नहीं बताना",
      nothing: "कुछ नहीं",
      same: "पूरे साल एक जैसा",
      perMonth: "महीना",
      right: "सही है?",
      change: "जो बदलना है, उसे दबाइए",
      archetype: { dairy: "दूध, पशु", vendor: "सब्ज़ी, ठेला", tailoring: "सिलाई", dailyWage: "मज़दूरी", farming: "खेती", kirana: "दुकान", salaried: "नौकरी", other: "कुछ और" },
      rhythm: { daily: "रोज़", weekly: "हर हफ़्ते", monthly: "हर महीने", seasonal: "फसल पर", lump: "कभी-कभी" },
      season: { summer: "गर्मी", monsoon: "बरसात", winter: "सर्दी" },
      part: { work: "काम", timing: "कब आता है", amounts: "कितना", other: "दूसरी किश्तें" },
      units: { title: "आपके पैसों में", aDay: "एक दिन", days: "दिन", base: (hard) => (hard ? "मुश्किल महीने में, खर्च निकालकर, जो आपने बताया" : "महीने में, खर्च निकालकर, जो आपने बताया"), harvest: "अगर अगली फसल छह महीने बाद हो", guess: "अंदाज़ा, सिर्फ़ समझाने के लिए। इससे यह तय नहीं होता कि आप कितना दे सकती हैं।" },
    },
  },
  mr: {
    promise: "हे फक्त समजावण्यासाठी आहे, कर्ज ठरवण्यासाठी नाही.",
    workAsk:
      "कर्जाआधी, तुमच्या कामाबद्दल थोडं, म्हणजे मी तुमच्याच पैशांत समजावू शकेन. हे फक्त समजावण्यासाठी आहे, कर्ज ठरवण्यासाठी नाही. घरात पैसे कोणत्या कामातून येतात? जसं दूध, भाजी, शिवणकाम, मजुरी, शेती किंवा दुकान.",
    timingAsk: "पैसे कधी येतात? रोज, दर आठवड्याला, दर महिन्याला, की पिकावर? आणि कोणत्या महिन्यांत कमी येतात?",
    amountsAsk: "कामाचा खर्च वजा करून, चांगल्या महिन्यात घरासाठी साधारण किती उरतात? आणि कठीण महिन्यात? अंदाज सांगा, चालेल.",
    badAsk: "आणि कठीण महिन्यात, खर्च वजा करून किती?",
    otherAsk: "तुम्ही दर महिन्याला आणखी काही भरता का: दुसऱ्या कर्जाचा हप्ता, भिशी, किंवा बचत गट? किती? काही नसेल तर म्हणा, काही नाही.",
    otherHowMuch: "दर महिन्याला किती?",
    fixAsk: "काय बदलायचं? तुमचं काम, पैसे कधी येतात, किती येतात, की दुसरे हप्ते?",
    thanks: "धन्यवाद. आता तुमचं कर्ज, तुमच्याच पैशांत.",
    unclear: "माफ करा, समजलं नाही. पुन्हा सांगा, किंवा चित्र दाबा.",
    heard: "मी ऐकलं: ",
    right: "बरोबर?",
    sep: ". ",
    work: {
      dairy: "तुमचा दुधाचा आणि जनावरांचा व्यवसाय आहे",
      vendor: "तुम्ही भाजी किंवा माल विकता",
      tailoring: "तुम्ही शिवणकाम करता",
      dailyWage: "तुम्ही मजुरी करता",
      farming: "तुम्ही शेती करता",
      kirana: "तुमचं दुकान आहे",
      salaried: "तुम्हाला दर महिन्याला पगार मिळतो",
      other: "तुम्ही तुमचं स्वतःचं काम करता",
    },
    rhythm: {
      daily: "पैसे रोज येतात",
      weekly: "पैसे दर आठवड्याला-पंधरवड्याला येतात",
      monthly: "पैसे दर महिन्याला येतात",
      seasonal: "पैसे पिकावर येतात",
      lump: "पैसे कधी कधी, एकदम येतात",
    },
    seasons: (s) => join(s.map((x) => MR_SEASON[x]), "आणि"),
    months: (m) => join(named(MR_MONTHS, m), "आणि") + "मध्ये",
    someMonths: "काही महिन्यांत",
    lowAfter: (w) => `, ${w} कमी`,
    lowAlone: (w) => `${w} पैसे कमी येतात`,
    amounts: {
      both: (g, b) => `खर्च वजा करून, चांगल्या महिन्यात साधारण ${r(g)}, कठीण महिन्यात साधारण ${r(b)}`,
      nothingBad: (g) => `खर्च वजा करून, चांगल्या महिन्यात साधारण ${r(g)}, कठीण महिन्यात काहीच नाही`,
      same: (g) => `खर्च वजा करून, दर महिन्याला साधारण ${r(g)}`,
      good: (g) => `खर्च वजा करून, महिन्याला साधारण ${r(g)}`,
      bad: (b) => `खर्च वजा करून, कठीण महिन्यात साधारण ${r(b)}`,
    },
    names: { loan: "दुसरा हप्ता", chit: "भिशी", shg: "बचत गट" },
    unnamed: "इतर हप्ते",
    and: "आणि",
    otherNone: "दुसरा कोणताही हप्ता नाही",
    otherMonthly: (m, n) => `${n}: दर महिन्याला ${r(m)}`,
    otherKinds: (n) => `इतर भरणा: ${n}`,
    days: (d, a, hard) => `खर्च वजा करून, ${hard ? "कठीण महिन्याच्या" : "महिन्याच्या"} हिशोबाने, एक हप्ता म्हणजे साधारण ${d} ${MR_INCOME[a]}.`,
    overMonth: (hard) => (hard ? "खर्च वजा करून, एक हप्ता तुमच्या कठीण महिन्याच्या पूर्ण कमाईपेक्षाही जास्त आहे." : "खर्च वजा करून, एक हप्ता तुमच्या एका महिन्याच्या पूर्ण कमाईपेक्षाही जास्त आहे."),
    perWeek: (w) => `आठवड्याच्या हिशोबाने, एक हप्ता म्हणजे दर आठवड्याला साधारण ${r(w)}.`,
    perHarvest: (x, k) => `पुढचं पीक सहा महिन्यांनी असेल, तर तोपर्यंतचे ${k} हप्ते मिळून ${r(x)} होतात.`,
    guess: "हा फक्त समजावण्यासाठी अंदाज आहे.",
    ui: {
      title: "तुमचं काम आणि पैसे",
      work: "तुमचं काम",
      timing: "पैसे कधी येतात",
      good: "चांगला महिना",
      bad: "कठीण महिना",
      hardWhen: "कठीण कधी?",
      other: "दर महिन्याचे इतर हप्ते",
      none: "काही नाही",
      skip: "सोडा",
      decline: "सांगायचं नाही",
      nothing: "काहीच नाही",
      same: "वर्षभर सारखं",
      perMonth: "महिना",
      right: "बरोबर आहे?",
      change: "जे बदलायचं ते दाबा",
      archetype: { dairy: "दूध, जनावरं", vendor: "भाजी, गाडी", tailoring: "शिवणकाम", dailyWage: "मजुरी", farming: "शेती", kirana: "दुकान", salaried: "नोकरी", other: "दुसरं काही" },
      rhythm: { daily: "रोज", weekly: "दर आठवड्याला", monthly: "दर महिन्याला", seasonal: "पिकावर", lump: "कधी कधी" },
      season: { summer: "उन्हाळा", monsoon: "पावसाळा", winter: "हिवाळा" },
      part: { work: "काम", timing: "कधी येतात", amounts: "किती", other: "इतर हप्ते" },
      units: { title: "तुमच्या पैशांत", aDay: "एक दिवस", days: "दिवस", base: (hard) => (hard ? "कठीण महिना, खर्च वजा करून, तुम्ही सांगितलेला" : "महिना, खर्च वजा करून, तुम्ही सांगितलेला"), harvest: "पुढचं पीक सहा महिन्यांनी असेल तर", guess: "फक्त समजावण्यासाठी अंदाज. तुम्ही किती भरू शकता, हे यावरून ठरत नाही." },
    },
  },
  ta: {
    promise: "இது விளக்குவதற்கு மட்டும், உங்கள் கடனை முடிவு செய்ய அல்ல.",
    workAsk:
      "கடனுக்கு முன், உங்கள் வேலை பற்றி கொஞ்சம், அப்போதுதான் உங்கள் சொந்த பணத்தில் விளக்க முடியும். இது விளக்குவதற்கு மட்டும், உங்கள் கடனை முடிவு செய்ய அல்ல. வீட்டுக்கு எந்த வேலையில் பணம் வருகிறது? உதாரணமாக பால், காய்கறி, தையல், கூலி, விவசாயம் அல்லது கடை.",
    timingAsk: "பணம் எப்போது வருகிறது? தினமும், வாரா வாரம், மாதா மாதம், அல்லது அறுவடையில்? எந்த மாதங்களில் குறைவாக வருகிறது?",
    amountsAsk: "வேலைச் செலவு போக, நல்ல மாதத்தில் வீட்டுக்கு சுமார் எவ்வளவு மிஞ்சுகிறது? கஷ்டமான மாதத்தில்? தோராயமாக சொன்னால் போதும்.",
    badAsk: "கஷ்டமான மாதத்தில், செலவு போக எவ்வளவு?",
    otherAsk: "மாதா மாதம் வேறு ஏதாவது கட்டுகிறீர்களா: வேறு கடன் தவணை, சீட்டு, அல்லது மகளிர் குழு? எவ்வளவு? எதுவும் இல்லை என்றால், இல்லை என்று சொல்லுங்கள்.",
    otherHowMuch: "மாதம் எவ்வளவு?",
    fixAsk: "எதை மாற்ற வேண்டும்? உங்கள் வேலை, பணம் எப்போது வருகிறது, எவ்வளவு வருகிறது, அல்லது வேறு தவணைகள்?",
    thanks: "நன்றி. இப்போது உங்கள் கடன், உங்கள் சொந்த பணத்தில்.",
    unclear: "மன்னிக்கவும், புரியவில்லை. மீண்டும் சொல்லுங்கள், அல்லது படத்தைத் தொடுங்கள்.",
    heard: "நான் கேட்டது: ",
    right: "சரியா?",
    sep: ". ",
    work: {
      dairy: "நீங்கள் பால், மாடு வேலை செய்கிறீர்கள்",
      vendor: "நீங்கள் காய்கறி அல்லது பொருட்கள் விற்கிறீர்கள்",
      tailoring: "நீங்கள் தையல் வேலை செய்கிறீர்கள்",
      dailyWage: "நீங்கள் கூலி வேலை செய்கிறீர்கள்",
      farming: "நீங்கள் விவசாயம் செய்கிறீர்கள்",
      kirana: "உங்களுக்கு கடை இருக்கிறது",
      salaried: "உங்களுக்கு மாதச் சம்பளம் வருகிறது",
      other: "நீங்கள் உங்கள் சொந்த வேலை செய்கிறீர்கள்",
    },
    rhythm: {
      daily: "பணம் தினமும் வருகிறது",
      weekly: "பணம் வாரா வாரம் வருகிறது",
      monthly: "பணம் மாதா மாதம் வருகிறது",
      seasonal: "பணம் அறுவடையில் வருகிறது",
      lump: "பணம் எப்போதாவது, மொத்தமாக வருகிறது",
    },
    seasons: (s) => join(s.map((x) => TA_SEASON[x]), "மற்றும்"),
    months: (m) => named(TA_MONTHS, m).join(", ") + (m.length > 1 ? " மாதங்களில்" : " மாதத்தில்"),
    someMonths: "சில மாதங்களில்",
    lowAfter: (w) => `, ${w} குறைவு`,
    lowAlone: (w) => `${w} பணம் குறைவாக வரும்`,
    amounts: {
      both: (g, b) => `செலவு போக, நல்ல மாதம் சுமார் ${r(g)}, கஷ்டமான மாதம் சுமார் ${r(b)}`,
      nothingBad: (g) => `செலவு போக, நல்ல மாதம் சுமார் ${r(g)}, கஷ்டமான மாதம் எதுவும் இல்லை`,
      same: (g) => `செலவு போக, ஒவ்வொரு மாதமும் சுமார் ${r(g)}`,
      good: (g) => `செலவு போக, மாதம் சுமார் ${r(g)}`,
      bad: (b) => `செலவு போக, கஷ்டமான மாதம் சுமார் ${r(b)}`,
    },
    names: { loan: "வேறு கடன் தவணை", chit: "சீட்டு", shg: "மகளிர் குழு" },
    unnamed: "வேறு தவணைகள்",
    and: "மற்றும்",
    otherNone: "வேறு தவணை இல்லை",
    otherMonthly: (m, n) => `${n}: மாதம் ${r(m)}`,
    otherKinds: (n) => `வேறு செலுத்துதல்: ${n}`,
    days: (d, a, hard) => `செலவு போக, ${hard ? "கஷ்டமான மாதக்" : "மாதக்"} கணக்கில், ஒரு தவணை என்பது உங்கள் ${TA_INCOME[a]} சுமார் ${d} நாட்கள்.`,
    overMonth: (hard) => (hard ? "செலவு போக, ஒரு தவணை உங்கள் கஷ்டமான மாதத்தின் முழு வருமானத்தை விட அதிகம்." : "செலவு போக, ஒரு தவணை உங்கள் ஒரு மாதத்தின் முழு வருமானத்தை விட அதிகம்."),
    perWeek: (w) => `வாரக் கணக்கில், ஒரு தவணை என்பது வாரத்துக்கு சுமார் ${r(w)}.`,
    perHarvest: (x, k) => `அடுத்த அறுவடை ஆறு மாதம் கழித்து என்றால், அதுவரை உள்ள ${k} தவணைகள் சேர்த்து ${r(x)}.`,
    guess: "இது புரிய வைக்க மட்டுமே ஒரு தோராயம்.",
    ui: {
      title: "உங்கள் வேலை, பணம்",
      work: "உங்கள் வேலை",
      timing: "பணம் எப்போது வருகிறது",
      good: "நல்ல மாதம்",
      bad: "கஷ்டமான மாதம்",
      hardWhen: "கஷ்டம் எப்போது?",
      other: "மாதா மாதம் வேறு தவணைகள்",
      none: "இல்லை",
      skip: "விடுங்கள்",
      decline: "சொல்ல விருப்பம் இல்லை",
      nothing: "எதுவும் இல்லை",
      same: "வருடம் முழுவதும் ஒரே மாதிரி",
      perMonth: "மாதம்",
      right: "சரியா?",
      change: "மாற்ற வேண்டியதைத் தொடுங்கள்",
      archetype: { dairy: "பால், மாடு", vendor: "காய்கறி, வண்டி", tailoring: "தையல்", dailyWage: "கூலி", farming: "விவசாயம்", kirana: "கடை", salaried: "சம்பளம்", other: "வேறு" },
      rhythm: { daily: "தினமும்", weekly: "வாரா வாரம்", monthly: "மாதா மாதம்", seasonal: "அறுவடையில்", lump: "எப்போதாவது" },
      season: { summer: "கோடை", monsoon: "மழைக்காலம்", winter: "குளிர்காலம்" },
      part: { work: "வேலை", timing: "எப்போது", amounts: "எவ்வளவு", other: "வேறு தவணைகள்" },
      units: { title: "உங்கள் பணத்தில்", aDay: "ஒரு நாள்", days: "நாட்கள்", base: (hard) => (hard ? "கஷ்டமான மாதம், செலவு போக, நீங்கள் சொன்னது" : "ஒரு மாதம், செலவு போக, நீங்கள் சொன்னது"), harvest: "அடுத்த அறுவடை ஆறு மாதம் கழித்து என்றால்", guess: "புரிய வைக்க மட்டுமே தோராயம். நீங்கள் எவ்வளவு கட்ட முடியும் என்பதை இது முடிவு செய்யாது." },
    },
  },
  kn: {
    promise: "ಇದು ವಿವರಿಸಲು ಮಾತ್ರ, ನಿಮ್ಮ ಸಾಲವನ್ನು ತೀರ್ಮಾನಿಸಲು ಅಲ್ಲ.",
    workAsk:
      "ಸಾಲದ ಮೊದಲು, ನಿಮ್ಮ ಕೆಲಸದ ಬಗ್ಗೆ ಸ್ವಲ್ಪ, ಆಗ ನಿಮ್ಮದೇ ಹಣದಲ್ಲಿ ವಿವರಿಸಬಹುದು. ಇದು ವಿವರಿಸಲು ಮಾತ್ರ, ನಿಮ್ಮ ಸಾಲವನ್ನು ತೀರ್ಮಾನಿಸಲು ಅಲ್ಲ. ಮನೆಗೆ ಯಾವ ಕೆಲಸದಿಂದ ಹಣ ಬರುತ್ತದೆ? ಉದಾಹರಣೆಗೆ ಹಾಲು, ತರಕಾರಿ, ಹೊಲಿಗೆ, ಕೂಲಿ, ವ್ಯವಸಾಯ ಅಥವಾ ಅಂಗಡಿ.",
    timingAsk: "ಹಣ ಯಾವಾಗ ಬರುತ್ತದೆ? ಪ್ರತಿದಿನ, ಪ್ರತಿ ವಾರ, ಪ್ರತಿ ತಿಂಗಳು, ಅಥವಾ ಸುಗ್ಗಿಯಲ್ಲಿ? ಯಾವ ತಿಂಗಳುಗಳಲ್ಲಿ ಕಡಿಮೆ ಬರುತ್ತದೆ?",
    amountsAsk: "ಕೆಲಸದ ಖರ್ಚು ಕಳೆದು, ಒಳ್ಳೆಯ ತಿಂಗಳಲ್ಲಿ ಮನೆಗೆ ಸುಮಾರು ಎಷ್ಟು ಉಳಿಯುತ್ತದೆ? ಕಷ್ಟದ ತಿಂಗಳಲ್ಲಿ? ಅಂದಾಜು ಸಾಕು.",
    badAsk: "ಕಷ್ಟದ ತಿಂಗಳಲ್ಲಿ, ಖರ್ಚು ಕಳೆದು ಎಷ್ಟು?",
    otherAsk: "ಪ್ರತಿ ತಿಂಗಳು ಬೇರೆ ಏನಾದರೂ ಕಟ್ಟುತ್ತೀರಾ: ಬೇರೆ ಸಾಲದ ಕಂತು, ಚೀಟಿ, ಅಥವಾ ಸ್ವಸಹಾಯ ಸಂಘ? ಎಷ್ಟು? ಏನೂ ಇಲ್ಲದಿದ್ದರೆ, ಇಲ್ಲ ಎಂದು ಹೇಳಿ.",
    otherHowMuch: "ತಿಂಗಳಿಗೆ ಎಷ್ಟು?",
    fixAsk: "ಏನು ಬದಲಾಯಿಸಬೇಕು? ನಿಮ್ಮ ಕೆಲಸ, ಹಣ ಯಾವಾಗ ಬರುತ್ತದೆ, ಎಷ್ಟು ಬರುತ್ತದೆ, ಅಥವಾ ಬೇರೆ ಕಂತುಗಳು?",
    thanks: "ಧನ್ಯವಾದ. ಈಗ ನಿಮ್ಮ ಸಾಲ, ನಿಮ್ಮದೇ ಹಣದಲ್ಲಿ.",
    unclear: "ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ, ಅಥವಾ ಚಿತ್ರವನ್ನು ಒತ್ತಿ.",
    heard: "ನಾನು ಕೇಳಿದ್ದು: ",
    right: "ಸರಿಯೇ?",
    sep: ". ",
    work: {
      dairy: "ನೀವು ಹಾಲು ಮತ್ತು ಹಸುವಿನ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ",
      vendor: "ನೀವು ತರಕಾರಿ ಅಥವಾ ಸಾಮಾನು ಮಾರುತ್ತೀರಿ",
      tailoring: "ನೀವು ಹೊಲಿಗೆ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ",
      dailyWage: "ನೀವು ಕೂಲಿ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ",
      farming: "ನೀವು ವ್ಯವಸಾಯ ಮಾಡುತ್ತೀರಿ",
      kirana: "ನಿಮಗೆ ಅಂಗಡಿ ಇದೆ",
      salaried: "ನಿಮಗೆ ತಿಂಗಳ ಸಂಬಳ ಬರುತ್ತದೆ",
      other: "ನೀವು ನಿಮ್ಮದೇ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ",
    },
    rhythm: {
      daily: "ಹಣ ಪ್ರತಿದಿನ ಬರುತ್ತದೆ",
      weekly: "ಹಣ ಪ್ರತಿ ವಾರ ಬರುತ್ತದೆ",
      monthly: "ಹಣ ಪ್ರತಿ ತಿಂಗಳು ಬರುತ್ತದೆ",
      seasonal: "ಹಣ ಸುಗ್ಗಿಯಲ್ಲಿ ಬರುತ್ತದೆ",
      lump: "ಹಣ ಕೆಲವೊಮ್ಮೆ, ಒಟ್ಟಿಗೆ ಬರುತ್ತದೆ",
    },
    seasons: (s) => join(s.map((x) => KN_SEASON[x]), "ಮತ್ತು"),
    months: (m) => named(KN_MONTHS, m).join(", ") + " ತಿಂಗಳಲ್ಲಿ",
    someMonths: "ಕೆಲವು ತಿಂಗಳಲ್ಲಿ",
    lowAfter: (w) => `, ${w} ಕಡಿಮೆ`,
    lowAlone: (w) => `${w} ಹಣ ಕಡಿಮೆ ಬರುತ್ತದೆ`,
    amounts: {
      both: (g, b) => `ಖರ್ಚು ಕಳೆದು, ಒಳ್ಳೆಯ ತಿಂಗಳು ಸುಮಾರು ${r(g)}, ಕಷ್ಟದ ತಿಂಗಳು ಸುಮಾರು ${r(b)}`,
      nothingBad: (g) => `ಖರ್ಚು ಕಳೆದು, ಒಳ್ಳೆಯ ತಿಂಗಳು ಸುಮಾರು ${r(g)}, ಕಷ್ಟದ ತಿಂಗಳು ಏನೂ ಇಲ್ಲ`,
      same: (g) => `ಖರ್ಚು ಕಳೆದು, ಪ್ರತಿ ತಿಂಗಳು ಸುಮಾರು ${r(g)}`,
      good: (g) => `ಖರ್ಚು ಕಳೆದು, ತಿಂಗಳಿಗೆ ಸುಮಾರು ${r(g)}`,
      bad: (b) => `ಖರ್ಚು ಕಳೆದು, ಕಷ್ಟದ ತಿಂಗಳು ಸುಮಾರು ${r(b)}`,
    },
    names: { loan: "ಬೇರೆ ಸಾಲದ ಕಂತು", chit: "ಚೀಟಿ", shg: "ಸ್ವಸಹಾಯ ಸಂಘ" },
    unnamed: "ಬೇರೆ ಕಂತುಗಳು",
    and: "ಮತ್ತು",
    otherNone: "ಬೇರೆ ಕಂತು ಇಲ್ಲ",
    otherMonthly: (m, n) => `${n}: ತಿಂಗಳಿಗೆ ${r(m)}`,
    otherKinds: (n) => `ಬೇರೆ ಪಾವತಿ: ${n}`,
    days: (d, a, hard) => `ಖರ್ಚು ಕಳೆದು, ${hard ? "ಕಷ್ಟದ ತಿಂಗಳ" : "ತಿಂಗಳ"} ಲೆಕ್ಕದಲ್ಲಿ, ಒಂದು ಕಂತು ಅಂದರೆ ನಿಮ್ಮ ${KN_INCOME[a]} ಸುಮಾರು ${d} ದಿನಗಳು.`,
    overMonth: (hard) => (hard ? "ಖರ್ಚು ಕಳೆದು, ಒಂದು ಕಂತು ನಿಮ್ಮ ಕಷ್ಟದ ತಿಂಗಳ ಪೂರ್ತಿ ಆದಾಯಕ್ಕಿಂತ ಹೆಚ್ಚು." : "ಖರ್ಚು ಕಳೆದು, ಒಂದು ಕಂತು ನಿಮ್ಮ ಒಂದು ತಿಂಗಳ ಪೂರ್ತಿ ಆದಾಯಕ್ಕಿಂತ ಹೆಚ್ಚು."),
    perWeek: (w) => `ವಾರದ ಲೆಕ್ಕದಲ್ಲಿ, ಒಂದು ಕಂತು ಅಂದರೆ ವಾರಕ್ಕೆ ಸುಮಾರು ${r(w)}.`,
    perHarvest: (x, k) => `ಮುಂದಿನ ಸುಗ್ಗಿ ಆರು ತಿಂಗಳ ನಂತರ ಇದ್ದರೆ, ಅಲ್ಲಿಯವರೆಗಿನ ${k} ಕಂತುಗಳು ಸೇರಿ ${r(x)}.`,
    guess: "ಇದು ತಿಳಿಸಲು ಮಾತ್ರ ಒಂದು ಅಂದಾಜು.",
    ui: {
      title: "ನಿಮ್ಮ ಕೆಲಸ, ಹಣ",
      work: "ನಿಮ್ಮ ಕೆಲಸ",
      timing: "ಹಣ ಯಾವಾಗ ಬರುತ್ತದೆ",
      good: "ಒಳ್ಳೆಯ ತಿಂಗಳು",
      bad: "ಕಷ್ಟದ ತಿಂಗಳು",
      hardWhen: "ಕಷ್ಟ ಯಾವಾಗ?",
      other: "ಪ್ರತಿ ತಿಂಗಳ ಬೇರೆ ಕಂತುಗಳು",
      none: "ಇಲ್ಲ",
      skip: "ಬಿಡಿ",
      decline: "ಹೇಳಲು ಇಷ್ಟವಿಲ್ಲ",
      nothing: "ಏನೂ ಇಲ್ಲ",
      same: "ವರ್ಷವಿಡೀ ಒಂದೇ",
      perMonth: "ತಿಂಗಳು",
      right: "ಸರಿಯೇ?",
      change: "ಬದಲಾಯಿಸಬೇಕಾದದ್ದನ್ನು ಒತ್ತಿ",
      archetype: { dairy: "ಹಾಲು, ಹಸು", vendor: "ತರಕಾರಿ, ಗಾಡಿ", tailoring: "ಹೊಲಿಗೆ", dailyWage: "ಕೂಲಿ", farming: "ವ್ಯವಸಾಯ", kirana: "ಅಂಗಡಿ", salaried: "ಸಂಬಳ", other: "ಬೇರೆ" },
      rhythm: { daily: "ಪ್ರತಿದಿನ", weekly: "ಪ್ರತಿ ವಾರ", monthly: "ಪ್ರತಿ ತಿಂಗಳು", seasonal: "ಸುಗ್ಗಿಯಲ್ಲಿ", lump: "ಕೆಲವೊಮ್ಮೆ" },
      season: { summer: "ಬೇಸಿಗೆ", monsoon: "ಮಳೆಗಾಲ", winter: "ಚಳಿಗಾಲ" },
      part: { work: "ಕೆಲಸ", timing: "ಯಾವಾಗ", amounts: "ಎಷ್ಟು", other: "ಬೇರೆ ಕಂತು" },
      units: { title: "ನಿಮ್ಮ ಹಣದಲ್ಲಿ", aDay: "ಒಂದು ದಿನ", days: "ದಿನಗಳು", base: (hard) => (hard ? "ಕಷ್ಟದ ತಿಂಗಳು, ಖರ್ಚು ಕಳೆದು, ನೀವು ಹೇಳಿದ್ದು" : "ಒಂದು ತಿಂಗಳು, ಖರ್ಚು ಕಳೆದು, ನೀವು ಹೇಳಿದ್ದು"), harvest: "ಮುಂದಿನ ಸುಗ್ಗಿ ಆರು ತಿಂಗಳ ನಂತರ ಇದ್ದರೆ", guess: "ತಿಳಿಸಲು ಮಾತ್ರ ಅಂದಾಜು. ನೀವು ಎಷ್ಟು ಕಟ್ಟಬಹುದು ಎಂದು ಇದು ತೀರ್ಮಾನಿಸುವುದಿಲ್ಲ." },
    },
  },
}

/** her work's money, as "one instalment is N days of your ___" */
const EN_INCOME: Record<Archetype, string> = { dairy: "milk money", vendor: "sales money", tailoring: "tailoring money", dailyWage: "wages", farming: "farm money", kirana: "shop money", salaried: "salary", other: "earnings" }
const HI_INCOME: Record<Archetype, string> = { dairy: "दूध की कमाई", vendor: "बिक्री की कमाई", tailoring: "सिलाई की कमाई", dailyWage: "मज़दूरी", farming: "खेती की कमाई", kirana: "दुकान की कमाई", salaried: "तनख्वाह", other: "कमाई" }
/** Marathi agrees with the noun: "10 दिवसांची दुधाची कमाई", "10 दिवसांचा पगार" */
const MR_INCOME: Record<Archetype, string> = {
  dairy: "दिवसांची दुधाची कमाई",
  vendor: "दिवसांची विक्रीची कमाई",
  tailoring: "दिवसांची शिवणकामाची कमाई",
  dailyWage: "दिवसांची मजुरी",
  farming: "दिवसांची शेतीची कमाई",
  kirana: "दिवसांची दुकानाची कमाई",
  salaried: "दिवसांचा पगार",
  other: "दिवसांची कमाई",
}
const TA_INCOME: Record<Archetype, string> = { dairy: "பால் வருமானத்தில்", vendor: "விற்பனை வருமானத்தில்", tailoring: "தையல் வருமானத்தில்", dailyWage: "கூலியில்", farming: "விவசாய வருமானத்தில்", kirana: "கடை வருமானத்தில்", salaried: "சம்பளத்தில்", other: "வருமானத்தில்" }
const KN_INCOME: Record<Archetype, string> = { dairy: "ಹಾಲಿನ ಆದಾಯದ", vendor: "ವ್ಯಾಪಾರದ ಆದಾಯದ", tailoring: "ಹೊಲಿಗೆ ಆದಾಯದ", dailyWage: "ಕೂಲಿಯ", farming: "ಕೃಷಿ ಆದಾಯದ", kirana: "ಅಂಗಡಿ ಆದಾಯದ", salaried: "ಸಂಬಳದ", other: "ಆದಾಯದ" }
const HI_SEASON: Record<Season, string> = { summer: "गर्मी", monsoon: "बरसात", winter: "सर्दी" }
const MR_SEASON: Record<Season, string> = { summer: "उन्हाळ्यात", monsoon: "पावसाळ्यात", winter: "हिवाळ्यात" }
const TA_SEASON: Record<Season, string> = { summer: "கோடையில்", monsoon: "மழைக்காலத்தில்", winter: "குளிர்காலத்தில்" }
const KN_SEASON: Record<Season, string> = { summer: "ಬೇಸಿಗೆಯಲ್ಲಿ", monsoon: "ಮಳೆಗಾಲದಲ್ಲಿ", winter: "ಚಳಿಗಾಲದಲ್ಲಿ" }

/** Where the hard months are, said the way she said them: whole seasons by name, else up to four months, else "some months". */
function whereLow(m: number[], L: ProfileLines): string | null {
  if (!m.length) return null
  const whole = SEASONS.filter((s) => SEASON_MONTHS[s].every((x) => m.includes(x)))
  const covered = new Set(whole.flatMap((s) => SEASON_MONTHS[s]))
  if (whole.length && m.every((x) => covered.has(x))) return L.seasons(whole)
  return m.length <= 4 ? L.months(m) : L.someMonths
}

/**
  Everything she said, read back to her, ending in "is that right?". Nothing is kept until she says
  yes. With someone else listening (amounts: false), not one amount is said out loud.
*/
export function readBack(p: Profile, lang: ProfileLang, o: { amounts?: boolean } = {}): string {
  const L = PROFILE_LINES[lang]
  const loud = o.amounts !== false
  const where = whereLow(p.lowMonths, L)
  const timing = p.rhythm ? L.rhythm[p.rhythm] + (where ? L.lowAfter(where) : "") : where ? L.lowAlone(where) : ""
  const g = p.good !== null && p.good > 0 ? p.good : null
  const b = p.bad
  const amounts = !loud
    ? ""
    : g !== null && b === 0
      ? L.amounts.nothingBad(g)
      : g !== null && b !== null && b > 0
        ? b === g
          ? L.amounts.same(g)
          : L.amounts.both(Math.max(g, b), Math.min(g, b))
        : g !== null
          ? L.amounts.good(g)
          : b !== null && b > 0
            ? L.amounts.bad(b)
            : ""
  const names = join(
    p.other.kinds.map((k) => L.names[k]),
    L.and,
  )
  const m = p.other.monthly
  const other = m === 0 ? L.otherNone : m !== null && loud ? L.otherMonthly(m, names || L.unnamed) : p.other.kinds.length || m !== null ? L.otherKinds(names || L.unnamed) : ""
  return [L.heard + L.work[p.archetype], timing, amounts, other].filter(Boolean).join(L.sep) + L.sep + L.right
}

/**
  The instalment in her own money, for the monthly card: the instalments until the next harvest for
  a seasonal earner (saying the six months it assumes), else days of what a month of her work
  leaves after its costs, and for a weekly earner the instalment as a week's share. It never says
  what she earns out loud (the card shows the sum, unitMath), and always ends by saying it is a
  rough picture: an illustration of the instalment's size, never a verdict on whether she can pay.
  Empty when she gave no amount to work from: nothing is made up.
*/
export function unitLine(t: { emi: number; months: number }, p: Profile, lang: ProfileLang): string {
  const L = PROFILE_LINES[lang]
  const m = unitMath(t, p)
  if (!m) return ""
  if (m.kind === "harvest") return `${L.perHarvest(m.amount, m.kishts)} ${L.guess}`
  const first = t.emi > m.base ? L.overMonth(m.on === "hard", p.archetype) : L.days(m.days, p.archetype, m.on === "hard")
  return [first, m.perWeek !== null ? L.perWeek(m.perWeek) : "", L.guess].filter(Boolean).join(" ")
}
