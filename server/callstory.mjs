/*
  The phone call tells the same story as the app: Sakhi explains the loan's five facts in rupees,
  then asks each one back. Fixed rules grade every answer (the same number always gets the same
  verdict); a wrong answer is explained once more; her own questions go to the agent. Then a
  summary, then she can ask anything.
*/

const say = (n) => Math.round(Number(n) || 0).toLocaleString("en-IN")

/** the five facts, each with how Sakhi explains it, how she asks it, and the right answer */
export function facts(L, lang) {
  const hi = lang !== "en"
  return [
    {
      key: "inHand",
      expected: L.inHand,
      explain: hi
        ? `पहली बात: लोन ${say(L.amount)} रुपये का है, पर ${say(L.fee)} रुपये फ़ीस कटकर आपके हाथ में ${say(L.inHand)} रुपये आएँगे।`
        : `First: the loan is ${say(L.amount)} rupees, but a fee of ${say(L.fee)} rupees is cut, so ${say(L.inHand)} rupees come into your hand.`,
      ask: hi ? "साइन करने पर आपके हाथ में कितने रुपये आएँगे?" : "When you sign, how many rupees come into your hand?",
    },
    {
      key: "emi",
      expected: L.emi,
      explain: hi ? `दूसरी बात: हर महीने ${say(L.emi)} रुपये की किश्त देनी है।` : `Second: every month you pay an instalment of ${say(L.emi)} rupees.`,
      ask: hi ? "हर महीने कितने रुपये की किश्त देनी है?" : "How many rupees is the instalment every month?",
    },
    {
      key: "months",
      expected: L.months,
      explain: hi ? `तीसरी बात: यह किश्त ${L.months} महीने तक देनी है।` : `Third: you pay this instalment for ${L.months} months.`,
      ask: hi ? "कितने महीने तक किश्त देनी है?" : "For how many months do you pay the instalment?",
    },
    {
      key: "total",
      expected: L.total,
      explain: hi
        ? `चौथी बात: कुल मिलाकर आप ${say(L.total)} रुपये वापस देंगी, यानी हाथ में आए पैसों से ${say(L.total - L.inHand)} रुपये ज़्यादा।`
        : `Fourth: in all you pay back ${say(L.total)} rupees, that is ${say(L.total - L.inHand)} rupees more than came into your hand.`,
      ask: hi ? "कुल मिलाकर आप कितने रुपये वापस देंगी?" : "In all, how many rupees will you pay back?",
    },
    {
      key: "lateFee",
      expected: L.lateFee,
      explain: hi ? `पाँचवीं बात: किश्त देर से दी, तो हर बार ${say(L.lateFee)} रुपये जुर्माना लगेगा।` : `Fifth: if an instalment is late, there is a fine of ${say(L.lateFee)} rupees each time.`,
      ask: hi ? "अगर किश्त देर से दी, तो कितना जुर्माना लगेगा?" : "If an instalment is late, how much is the fine?",
    },
  ]
}

export const LINES = {
  hi: {
    hello: (L) => `नमस्ते, मैं सखी हूँ, समझा से। आप ${say(L.amount)} रुपये का लोन लेने जा रही हैं। साइन करने से पहले मैं आपको पाँच ज़रूरी बातें आसान भाषा में बताऊँगी, फिर आपसे पूछूँगी, ताकि पक्का हो जाए कि सब समझ आया। यह कोई परीक्षा नहीं है। ध्यान से सुनिए।`,
    nowAsk: "अब मैं आपसे पूछती हूँ। अपने शब्दों में बताइए।",
    right: ["बिल्कुल सही।", "सही।", "बहुत अच्छे।", "हाँ, सही।"],
    again: "थोड़ा अलग है। कोई बात नहीं, फिर से सुनिए।",
    officer: "कोई बात नहीं, यह बात साइन से पहले आपके लोन अधिकारी फिर से समझाएँगे।",
    rupees: "माफ़ कीजिए, ठीक से सुनाई नहीं दिया। गिनती में बताइए।",
    back: "अब मेरे सवाल पर आते हैं।",
    allRight: "बहुत बढ़िया! आपने पाँचों बातें सही बताईं। अब आप समझकर साइन कर सकती हैं। आपकी समझ का रिकॉर्ड सील होकर आपके और लेंडर के पास रहेगा।",
    some: (k) => `आपने पाँच में से ${k} बातें सही बताईं। बाकी बातें साइन से पहले आपके लोन अधिकारी फिर से समझाएँगे।`,
    free: "अब अपने लोन के बारे में कुछ भी पूछना हो, तो पूछिए। नहीं तो बस कहिए।",
  },
  en: {
    hello: (L) => `Hello, I'm Sakhi from Samjha. You are about to take a loan of ${say(L.amount)} rupees. Before you sign, I will explain five important things simply, then ask you, to make sure it is all clear. This is not a test. Please listen.`,
    nowAsk: "Now let me ask you. Tell me in your own words.",
    right: ["Exactly right.", "Right.", "Very good.", "Yes, correct."],
    again: "That's a little different. No problem, listen again.",
    officer: "No problem, your loan officer will explain this again before you sign.",
    rupees: "Sorry, I didn't catch the number. Please say it again.",
    back: "Now, back to my question.",
    allRight: "Wonderful! You told me all five things correctly. You can sign knowing what you are signing. The record of what you understood is sealed, for you and the lender.",
    some: (k) => `You got ${k} of the five right. Your loan officer will explain the rest again before you sign.`,
    free: "Now ask me anything about your loan. Or just say bye.",
  },
}

/** is she asking something rather than answering? */
const QUESTION_WORDS = ["क्या", "कितना", "कितनी", "कितने", "कैसे", "क्यों", "कब", "कौन", "kya", "kitna", "kaise", "kyun", "what", "how", "why", "when", "can i", "should i", "what if"]
export function isQuestion(t) {
  const s = " " + String(t).toLowerCase().replace(/[.,!।]/g, " ") + " "
  if (s.includes("?")) return true
  return QUESTION_WORDS.some((w) => (/^[a-z ]+$/.test(w) ? s.includes(" " + w + " ") : s.includes(w)))
}
/** a question back is only her question if it isn't also a number answer ("kitna? 250") */
export const asksBack = (t) => isQuestion(t) && localNumber(t) === null

export const saysDontKnow = (t) => /(पता नहीं|नहीं पता|मालूम नहीं|नहीं मालूम|याद नहीं|don'?t know|not sure|pata nahi)/i.test(String(t))

const WORD = {
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, सोलह: 16, अठारह: 18, बीस: 20, चौबीस: 24, पच्चीस: 25, तीस: 30, पचास: 50, सौ: 100, ढाई: 2.5, डेढ़: 1.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, fifty: 50,
}
const SCALE = { सौ: 100, हज़ार: 1000, हजार: 1000, लाख: 100000, hundred: 100, thousand: 1000, lakh: 100000 }

/** numbers the phone's speech-to-text writes: "29400", "29,400", "₹29,400", "29 हज़ार 400", "ढाई सौ" */
export function localNumber(text) {
  // only when the speech-to-text wrote digits: number words ("उनतीस हज़ार") go to the model, so a word we don't know can't make a wrong number
  if (!/\d/.test(String(text))) return null
  const t = String(text).replace(/(\d),(?=\d)/g, "$1").replace(/[₹]/g, " ").toLowerCase()
  const toks = t.split(/[\s\-]+/).filter(Boolean)
  let total = 0, cur = 0, seen = false
  for (const raw of toks) {
    const w = raw.replace(/[^\p{L}\p{N}.]/gu, "")
    if (!w) continue
    if (/^\d+(\.\d+)?$/.test(w)) { cur += Number(w); seen = true; continue }
    if (SCALE[w]) { cur = (cur || 1) * SCALE[w]; if (SCALE[w] >= 1000) { total += cur; cur = 0 } seen = true; continue }
    if (WORD[w] !== undefined) { cur += WORD[w]; seen = true; continue }
  }
  if (!seen) return null
  const n = total + cur
  return n > 0 ? n : null
}

/** the same number always gets the same verdict: months exact, rupees within 2% */
export function grade(expected, said, key) {
  if (said === null || said === undefined) return false
  if (key === "months") return Math.round(said) === expected
  return Math.abs(said - expected) <= Math.max(expected * 0.02, 10)
}
