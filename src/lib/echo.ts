/*
  The end of her check, before the stamp: what she showed she knows, said back to her in her own
  loan's numbers, so she hears "I understood" and not "I passed a test". Only the facts she
  answered right herself: a fact she missed, or that was explained and never asked, is never said
  as hers. Money is said as money she can picture, never a percentage.

  Five languages; the other six keep the usual well done. Hindi and English are ours; Marathi,
  Tamil and Kannada are machine-drafted and need a native speaker's review (NATIVE_REVIEW_ECHO).
*/
import { chargePer, FACTS, type FactId, type Terms } from "./kfs"
import type { Lang } from "./numbers"
import { rupees as r } from "./utils"

export type EchoLang = "hi" | "mr" | "ta" | "kn" | "en"
export const ECHO_LANGS: EchoLang[] = ["hi", "mr", "ta", "kn", "en"]
export const NATIVE_REVIEW_ECHO: readonly EchoLang[] = ["mr", "ta", "kn"]

type Lines = { facts: (t: Terms) => Record<FactId, string>; wrap: (name: string, parts: string[]) => string }

/** the payoff charge as money: "₹2 on every ₹100", or nothing to pay */
const payoff = (t: Terms) => (t.foreclosure.pct > 0 ? chargePer(t.foreclosure.pct) : null)

const LINES: Record<EchoLang, Lines> = {
  hi: {
    facts: (t) => {
      const c = payoff(t)
      return {
        inHand: `हाथ में ${r(t.inHand)} आएँगे`,
        monthly: `हर महीने ${r(t.emi)} की किश्त`,
        total: `कुल ${r(t.total)} लौटाने हैं`,
        lateFee: `किश्त देर से गई तो हर बार ${r(t.lateFee)} ज़्यादा`,
        earlyPayoff: c ? `पहले ${t.foreclosure.withinMonths} महीने में पूरा चुकाया तो हर ${r(c.per)} पर ${r(c.amount)}` : `जल्दी चुकाने पर कुछ नहीं लगता`,
      }
    },
    wrap: (n, parts) => `बहुत बढ़िया, ${n}! आपने खुद बताया: ${parts.join("। ")}। अब यह बात सिर्फ़ कागज़ पर नहीं, आपको याद है। आपकी कॉपी आपके फ़ोन पर रहेगी।`,
  },
  mr: {
    facts: (t) => {
      const c = payoff(t)
      return {
        inHand: `हातात ${r(t.inHand)} येतील`,
        monthly: `दर महिन्याला ${r(t.emi)} चा हप्ता`,
        total: `एकूण ${r(t.total)} परत करायचे`,
        lateFee: `हप्ता उशिरा गेला तर प्रत्येक वेळी ${r(t.lateFee)} जास्त`,
        earlyPayoff: c ? `पहिल्या ${t.foreclosure.withinMonths} महिन्यांत पूर्ण फेडलं तर प्रत्येक ${r(c.per)} वर ${r(c.amount)}` : `लवकर फेडल्यास काही लागत नाही`,
      }
    },
    wrap: (n, parts) => `खूप छान, ${n}! तुम्ही स्वतः सांगितलंत: ${parts.join(". ")}. आता ही गोष्ट फक्त कागदावर नाही, तुमच्या लक्षात आहे. तुमची प्रत तुमच्या फोनवर राहील.`,
  },
  ta: {
    facts: (t) => {
      const c = payoff(t)
      return {
        inHand: `கையில ${r(t.inHand)} கிடைக்கும்`,
        monthly: `ஒவ்வொரு மாசமும் ${r(t.emi)} தவணை`,
        total: `மொத்தம் ${r(t.total)} திருப்பி கட்டணும்`,
        lateFee: `தவணை தாமதமானா ஒவ்வொரு தடவையும் ${r(t.lateFee)} கூடுதல்`,
        earlyPayoff: c ? `முதல் ${t.foreclosure.withinMonths} மாசத்துக்குள்ள முழுசா அடைச்சா ஒவ்வொரு ${r(c.per)}க்கும் ${r(c.amount)}` : `முன்னாடியே அடைச்சா கட்டணம் இல்ல`,
      }
    },
    wrap: (n, parts) => `ரொம்ப நல்லது, ${n}! நீங்களே சொன்னீங்க: ${parts.join(". ")}. இப்போ இது காகிதத்துல மட்டும் இல்ல, உங்க நினைவுலயும் இருக்கு. உங்க நகல் உங்க போன்ல இருக்கும்.`,
  },
  kn: {
    facts: (t) => {
      const c = payoff(t)
      return {
        inHand: `ಕೈಗೆ ${r(t.inHand)} ಬರುತ್ತೆ`,
        monthly: `ಪ್ರತಿ ತಿಂಗಳು ${r(t.emi)} ಕಂತು`,
        total: `ಒಟ್ಟು ${r(t.total)} ವಾಪಸ್ ಕಟ್ಟಬೇಕು`,
        lateFee: `ಕಂತು ತಡವಾದ್ರೆ ಪ್ರತಿ ಸಲ ${r(t.lateFee)} ಜಾಸ್ತಿ`,
        earlyPayoff: c ? `ಮೊದಲ ${t.foreclosure.withinMonths} ತಿಂಗಳಲ್ಲಿ ಪೂರ್ತಿ ತೀರಿಸಿದ್ರೆ ಪ್ರತಿ ${r(c.per)}ಗೆ ${r(c.amount)}` : `ಬೇಗ ತೀರಿಸಿದ್ರೆ ಏನೂ ಇಲ್ಲ`,
      }
    },
    wrap: (n, parts) => `ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ, ${n}! ನೀವೇ ಹೇಳಿದ್ರಿ: ${parts.join(". ")}. ಈಗ ಇದು ಕಾಗದದಲ್ಲಿ ಮಾತ್ರ ಅಲ್ಲ, ನಿಮಗೆ ನೆನಪಿದೆ. ನಿಮ್ಮ ಪ್ರತಿ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲಿ ಇರುತ್ತೆ.`,
  },
  en: {
    facts: (t) => {
      const c = payoff(t)
      return {
        inHand: `${r(t.inHand)} comes to your hand`,
        monthly: `${r(t.emi)} every month`,
        total: `${r(t.total)} to pay back in all`,
        lateFee: `${r(t.lateFee)} more each time an instalment is late`,
        earlyPayoff: c ? `paying it all off in the first ${t.foreclosure.withinMonths} months costs ${r(c.amount)} on every ${r(c.per)}` : `paying early costs nothing`,
      }
    },
    wrap: (n, parts) => `Well done, ${n}! You told me yourself: ${parts.join(". ")}. This isn't only on paper now: you remember it. Your copy stays on your phone.`,
  },
}

const isEcho = (l: Lang): l is EchoLang => (ECHO_LANGS as string[]).includes(l)

/** Her own facts said back, or null: a language without these lines, or nothing she answered herself. */
export function echoLine(lang: Lang, name: string, t: Terms, answered: ReadonlySet<FactId>): string | null {
  if (!isEcho(lang)) return null
  const L = LINES[lang]
  const all = L.facts(t)
  const parts = FACTS.filter((f) => answered.has(f)).map((f) => all[f])
  return parts.length ? L.wrap(name, parts) : null
}
