/*
  The officer reads the Key Facts Statement aloud and the form fills itself:
  "तीस हज़ार का लोन, छह सौ फीस, बारह महीने, अट्ठाईस सौ साठ की किश्त, लेट फीस ढाई सौ,
  छह महीने से पहले दो प्रतिशत", or the digits Chrome writes for it, or the same in English.

  Like the borrower's answers, this is fixed rules, not a model. Words that name a field
  (लोन, फीस, महीने, किश्त, लेट, प्रतिशत, loan, fee, EMI…) split the sentence into pieces; each
  field word takes the number spoken just before it or just after it, and of all the ways
  to do that we keep the reading where the most fields make sense together.
*/
import { extractNumbers, normText, tokens, type Lang } from "./numbers"
import type { Loan } from "./kfs"

export type Field = "amount" | "fee" | "months" | "emi" | "lateFee" | "pct" | "within"
export type Dictated = Partial<Record<Field, number>>
export const FIELD_ORDER: Field[] = ["amount", "fee", "months", "emi", "lateFee", "pct", "within"]

/** Field words split the sentence; context words only shape what a field word means. */
type FieldCls = "amount" | "fee" | "months" | "within" | "years" | "emi" | "late" | "pct"
type Cls = FieldCls | "charge" | "early" | "per" | "neg" | "before" | "cent" | "particle"
const FIELD_CLASSES = new Set<Cls>(["amount", "fee", "months", "within", "years", "emi", "late", "pct"])

const EXACT = new Map<string, Cls>()
const PREFIX: Array<[string, Cls]> = []
function words(cls: Cls, exact: string[], prefix: string[] = []) {
  for (const w of exact) EXACT.set(normText(w), cls)
  for (const w of prefix) PREFIX.push([normText(w), cls])
}

words("amount", ["loan", "amount", "principal", "sanctioned", "लोन", "ऋण", "कर्ज", "कर्जा", "राशि", "रकम", "रक्कम", "கடன்", "கடன", "தொகை", "லோன்", "ಸಾಲ", "ಸಾಲದ", "ಸಾಲವು", "ಮೊತ್ತ", "ಲೋನ್", "লোন", "ঋণ", "টাকার লোন", "లోన్", "రుణం", "అప్పు", "લોન", "ધિરાણ", "ਲੋਨ", "ਕਰਜ਼ਾ", "ਕਰਜ਼", "ലോൺ", "വായ്പ", "ଲୋନ", "ଋଣ"])
words("fee", ["fee", "fees", "processing", "फीस", "फी", "प्रोसेसिंग", "प्रक्रिया", "பிராசஸிங்", "ப்ராசஸிங்", "ஃபீஸ்", "பீஸ்", "ಫೀ", "ಫೀಸ್", "ಪ್ರೊಸೆಸಿಂಗ್", "ফি", "প্রসেসিং", "ఫీజు", "ప్రాసెసింగ్", "ફી", "પ્રોસેસિંગ", "ਫੀਸ", "ਪ੍ਰੋਸੈਸਿੰਗ", "ഫീസ്", "പ്രോസസ്സിംഗ്", "ଫି", "ପ୍ରୋସେସିଂ"])
words("charge", ["charge", "charges", "चार्ज", "शुल्क", "கட்டணம்", "சார்ஜ்", "ಶುಲ್ಕ", "ಚಾರ್ಜ್", "চার্জ", "ছার্জ", "ఛార్జీ", "ఛార్జ్", "ચાર્જ", "ਚਾਰਜ", "ചാർജ്", "ଚାର୍ଜ"])
words("months", ["month", "months", "tenure", "महीने", "महीना", "महीनों", "माह", "मास", "महिने", "महिना", "মাস", "মাসের", "నెలలు", "నెల", "నెలల", "મહિના", "મહિનો", "ਮਹੀਨੇ", "ਮਹੀਨਾ", "ਮਹੀਨਿਆਂ", "മാസം", "മാസത്തെ", "ମାସ", "ମାସର"], ["महीन", "महिन", "மாத", "மாச", "ತಿಂಗಳ", "মাস", "నెల", "મહિન", "ਮਹੀਨ", "മാസ", "ମାସ"])
words("years", ["year", "years", "साल", "वर्ष", "वर्षे", "वर्षं", "ஆண்டு", "வருஷம்", "வருடம்", "ವರ್ಷ", "ವರ್ಷದ", "বছর", "సంవత్సరం", "సంవత్సరాలు", "વર્ષ", "ਸਾਲ", "വർഷം", "ବର୍ଷ"], ["വർഷ"])
words("emi", ["emi", "emis", "instalment", "instalments", "installment", "installments", "monthly", "ईएमआई", "हप्ता", "हप्ते", "నెలకు", "ತಿಂಗಳಿಗೆ"], ["किश्त", "किस्त", "हप्त", "मासिक", "தவணை", "இஎம்ஐ", "ಕಂತ", "ಇಎಂಐ", "কিস্তি", "వాయిదా", "ఈఎంఐ", "હપ્ત", "ਕਿਸ਼ਤ", "ਕਿਸ਼ਤਾਂ", "തവണ", "ഇഎംഐ", "മാസത്തവണ", "କିସ୍ତି", "ਈਐਮਆਈ", "ଇଏମଆଇ", "ইএমআই", "ઈએમઆઈ"])
words("late", ["late", "delay", "delayed", "penalty", "penal", "overdue", "लेट", "देर", "देरी", "विलंब", "पेनल्टी", "दंड", "उशिरा", "उशीर", "அபராதம்", "দেরি", "দেরিতে", "লেট", "జరిమానా", "લેટ", "મોડું", "મોડા", "દંડ", "ਲੇਟ", "ਦੇਰੀ", "ਜੁਰਮਾਨਾ", "പിഴ", "ବିଳମ୍ବ", "ଜୋରିମାନା", "லேட்", "లేట్", "ಲೇಟ್", "ലേറ്റ്", "ଲେଟ", "ଲେଟ୍"], ["जुर्मान", "தாமத", "ತಡ", "ದಂಡ", "দেরি", "ఆలస్య", "મોડ", "ਦੇਰ", "വൈകി", "വൈകിയ", "ବିଳମ୍ବ"])
words("pct", ["%", "percent", "percentage", "प्रतिशत", "परसेंट", "पर्सेंट", "फीसदी", "टक्के", "टक्का", "শতাংশ", "পার্সেন্ট", "శాతం", "ટકા", "ਪ੍ਰਤੀਸ਼ਤ", "ਫ਼ੀਸਦੀ", "ശതമാനം", "ପ୍ରତିଶତ", "பர்சென்ட்", "పర్సెంట్", "પર્સેન્ટ", "ਪਰਸੈਂਟ", "പെർസെന്റ്", "ପର୍ସେଣ୍ଟ"], ["சதவ", "ಶೇಕಡ", "ಪರ್ಸೆಂಟ್", "শতাংশ", "శాత", "ટક", "ਪ੍ਰਤੀਸ਼", "ശതമാന", "ପ୍ରତିଶତ"])
words("early", ["foreclosure", "foreclose", "preclosure", "prepayment", "prepay", "pre", "early", "payoff", "फोरक्लोजर", "प्रीपेमेंट", "प्री", "जल्दी", "लवकर", "முன்கூட்டியே", "முன்னாடியே", "ಮೊದಲೇ", "ಮುಂಚಿತವಾಗಿ", "ಮುಂಗಡ", "আগে শোধ", "ముందే", "વહેલા", "વહેલી", "ਜਲਦੀ", "ਅਗਾਊਂ", "നേരത്തെ", "മുൻകൂർ", "ଆଗୁଆ"], ["foreclos", "preclos", "prepay", "फोरक्लो", "प्रीपे", "मुदतपूर्व", "ਫੋਰਕਲੋ", "ഫോർക്ലോ", "ଫୋରକ୍ଲୋ"])
words("per", ["per", "every", "each", "a", "हर", "प्रति", "दर", "ஒவ்வொரு", "ಪ್ರತಿ", "প্রতি", "ప్రతి", "દર", "દરેક", "ਹਰ", "ഓരോ", "ପ୍ରତି"])
words("neg", ["no", "nil", "none", "not", "नहीं", "नही", "कोई", "नाही", "இல்லை", "இல்ல", "ಇಲ್ಲ", "না", "নেই", "లేదు", "નથી", "ਨਹੀਂ", "ഇല്ല", "ନାହିଁ"])
words("before", ["before", "within", "first", "पहले", "अंदर", "भीतर", "आधी", "आत", "पहिल्या", "முன்", "முதல்", "ಮೊದಲು", "ಒಳಗೆ", "ಮೊದಲ", "আগে", "মধ্যে", "ముందు", "లోపు", "લોપల", "પહેલાં", "અંદર", "ਪਹਿਲਾਂ", "ਅੰਦਰ", "മുൻപ്", "ഉള്ളിൽ", "ആദ്യ", "ପୂର୍ବରୁ", "ଭିତରେ", "ପ୍ରଥମ"], ["குள்"])
words("cent", ["cent"])
words("particle", ["की", "का", "के", "ची", "चा", "चे", "of", "the"])

function classify(tok: string): Cls | null {
  const hit = EXACT.get(tok)
  if (hit) return hit
  // the longest matching start wins: "മാസത്തവണ" (a monthly instalment) is not "മാസ" (months)
  let best: [string, Cls] | null = null
  for (const pc of PREFIX) if (tok.startsWith(pc[0]) && (!best || pc[0].length > best[0].length)) best = pc
  return best ? best[1] : null
}

type Hit = { cls: Cls; start: number; end: number }

/** "लेट फीस" is one late-fee word, "हर महीने" is the instalment, "per cent" is a percentage. */
function mergeHits(hits: Hit[]): Hit[] {
  const out: Hit[] = []
  for (const h of hits) {
    const prev = out[out.length - 1]
    const adjacent = prev && h.start === prev.end + 1
    if (prev && adjacent) {
      const pair = `${prev.cls}+${h.cls}`
      const into: Partial<Record<string, Cls>> = {
        "per+months": "emi",
        "per+cent": "pct",
        "late+fee": "late",
        "late+charge": "late",
        "early+fee": "early",
        "early+charge": "early",
        "fee+charge": "fee",
        "emi+amount": "emi",
        "fee+amount": "fee",
        "late+amount": "late",
      }
      const m = into[pair] ?? (prev.cls === h.cls ? prev.cls : undefined)
      if (m) {
        out[out.length - 1] = { cls: m, start: prev.start, end: h.end }
        continue
      }
    }
    out.push({ ...h })
  }
  return out.map((h) => (h.cls === "charge" ? { ...h, cls: "fee" } : h))
}

const dist = (a: Hit, b: Hit) => (a.end < b.start ? b.start - a.end : a.start > b.end ? a.start - b.end : 0)

/** Which month word is the early-payoff window ("6 महीने से पहले 2 प्रतिशत") and which is the tenure. */
function markWindow(hits: Hit[]) {
  const anchors = hits.filter((h) => h.cls === "pct" || h.cls === "early")
  const months = hits.filter((h) => h.cls === "months")
  if (!anchors.length || !months.length) return
  const near = (m: Hit) => Math.min(...anchors.map((a) => dist(a, m)))
  if (months.length === 1) {
    const m = months[0]
    const beforeWord = hits.some((h) => h.cls === "before" && dist(h, m) <= 2)
    if (near(m) <= 4 || beforeWord) m.cls = "within"
  } else {
    const m = months.reduce((a, b) => (near(b) < near(a) ? b : a))
    if (near(m) <= 8) m.cls = "within"
  }
}

const isInt = (v: number) => Number.isInteger(v)

/** What a field word means for a number, or null if the number makes no sense there. */
function reading(cls: FieldCls, v: number): { field: Field; value: number } | null {
  switch (cls) {
    case "amount":
      return v >= 500 && v <= 1e8 ? { field: "amount", value: v } : null
    case "fee":
      return v >= 0 && v <= 1e6 ? { field: "fee", value: v } : null
    case "months":
      return isInt(v) && v >= 2 && v <= 120 ? { field: "months", value: v } : null
    case "years":
      return v > 0 && v <= 10 && isInt(v * 12) ? { field: "months", value: v * 12 } : null
    case "within":
      return isInt(v) && v >= 1 && v <= 119 ? { field: "within", value: v } : null
    case "emi":
      // "बारह किश्तें" is twelve instalments, not a ₹12 instalment
      if (isInt(v) && v >= 2 && v <= 120) return { field: "months", value: v }
      return v > 120 && v <= 1e7 ? { field: "emi", value: v } : null
    case "late":
      return v >= 1 && v <= 1e5 ? { field: "lateFee", value: v } : null
    case "pct":
      return v >= 0 && v <= 10 ? { field: "pct", value: v } : null
  }
}

/** "छह सौ बारह महीने" reads as 612; when a month or percent word follows, split the small number off. */
function segmentNumbers(seg: string[], lang: Lang, next: Cls | undefined): number[] {
  const nums = extractNumbers(seg.join(" "), lang).map((n) => n.value)
  const max = next === "months" || next === "within" ? 120 : next === "pct" ? 10 : next === "years" ? 10 : 0
  if (!max || !nums.length || nums[nums.length - 1] <= max) return nums
  for (let p = seg.length - 1; p >= 1; p--) {
    const right = extractNumbers(seg.slice(p).join(" "), lang).map((n) => n.value)
    if (right.length !== 1 || right[0] > max || right[0] <= 0) continue
    const left = extractNumbers(seg.slice(0, p).join(" "), lang).map((n) => n.value)
    if (left.length) return [...left, right[0]]
  }
  return nums
}

type Option = { field: Field; value: number; claim: string; dir: "b" | "a" }

function score(chosen: Option[], lang: Lang) {
  const f: Dictated = {}
  let s = 0
  for (const o of chosen) {
    if (f[o.field] !== undefined) s -= 4
    else s += 10
    f[o.field] = o.value
  }
  const b = chosen.filter((o) => o.dir === "b").length
  const a = chosen.length - b
  s += 1.5 * Math.max(a, b) + (lang === "en" ? a : b) * 0.1
  if (f.amount !== undefined && f.fee !== undefined) s += f.fee < f.amount ? 3 : -6
  if (f.amount !== undefined && f.emi !== undefined) s += f.emi < f.amount ? 2 : -6
  if (f.amount !== undefined && f.emi !== undefined && f.months !== undefined) s += f.emi * f.months >= f.amount - (f.fee ?? 0) ? 3 : -6
  if (f.within !== undefined && f.months !== undefined) s += f.within < f.months ? 2 : -4
  return s
}

/** Every field the officer said, read from one transcript. */
export function parseDictation(text: string, lang: Lang = "hi"): Dictated {
  const tok = tokens(text)
  const raw: Hit[] = []
  tok.forEach((t, i) => {
    const cls = classify(t)
    if (cls) raw.push({ cls, start: i, end: i })
  })
  const hits = mergeHits(raw)
  markWindow(hits)
  const bounds = hits.filter((h) => FIELD_CLASSES.has(h.cls))

  // the pieces of the sentence between field words, and the numbers in each
  const segs: number[][] = []
  let from = 0
  bounds.forEach((h) => {
    segs.push(segmentNumbers(tok.slice(from, h.start), lang, h.cls))
    from = h.end + 1
  })
  segs.push(segmentNumbers(tok.slice(from), lang, undefined))

  let result: Dictated = {}

  if (!bounds.length) {
    // no field words at all: read the numbers in the order the form lists them
    const nums = segs[0]
    if (nums.length >= 3) {
      const order: FieldCls[] = ["amount", "fee", "months", "emi", "late", "pct", "within"]
      nums.slice(0, order.length).forEach((v, i) => {
        const r = reading(order[i], v)
        if (r) result[r.field] = r.value
      })
    }
  } else {
    // each field word: the number just before it, just after it, or none
    const options: Option[][] = bounds.map((h, i) => {
      const list: Option[] = []
      const before = segs[i]
      const after = segs[i + 1]
      if (before.length) {
        const r = reading(h.cls as FieldCls, before[before.length - 1])
        if (r) list.push({ ...r, claim: `${i}:${before.length - 1}`, dir: "b" })
      }
      if (after.length) {
        const r = reading(h.cls as FieldCls, after[0])
        if (r) list.push({ ...r, claim: `${i + 1}:0`, dir: "a" })
      }
      return list
    })

    let best: Option[] = []
    let bestScore = -Infinity
    const pick: Option[] = []
    const used = new Set<string>()
    const n = Math.min(options.length, 10)
    const walk = (i: number) => {
      if (i === n) {
        const s = score(pick, lang)
        if (s > bestScore) {
          bestScore = s
          best = [...pick]
        }
        return
      }
      walk(i + 1) // this field word takes nothing
      for (const o of options[i]) {
        if (used.has(o.claim)) continue
        used.add(o.claim)
        pick.push(o)
        walk(i + 1)
        pick.pop()
        used.delete(o.claim)
      }
    }
    walk(0)
    for (const o of best) result[o.field] = o.value
  }

  // "no foreclosure charge", "प्रीपेमेंट चार्ज नहीं": an early-payoff word with a no, and no percent.
  // Most Indian languages put the no at the end of the clause ("ଆଗୁଆ ପରିଶୋଧ ପାଇଁ କୌଣସି ଚାର୍ଜ ନାହିଁ"), so it may be five words on.
  if (result.pct === undefined) {
    const early = hits.find((h) => h.cls === "early")
    if (early) {
      const said0 = tok.slice(Math.max(0, early.start - 3), early.end + 4)
      if (hits.some((h) => h.cls === "neg" && dist(h, early) <= 5) || extractNumbers(said0.join(" "), lang).some((x) => x.value === 0)) result.pct = 0
    }
  }
  result = Object.fromEntries(Object.entries(result).filter(([, v]) => Number.isFinite(v))) as Dictated
  return result
}

/** Several recogniser guesses for the same sentence: keep the one that fills the most fields. */
export function bestDictation(alts: string[], lang: Lang): { text: string; fields: Dictated } | null {
  let best: { text: string; fields: Dictated } | null = null
  for (const text of alts) {
    const fields = parseDictation(text, lang)
    if (!best || Object.keys(fields).length > Object.keys(best.fields).length) best = { text, fields }
  }
  return best
}

export function applyDictated(loan: Loan, d: Dictated): Loan {
  return {
    ...loan,
    amount: d.amount ?? loan.amount,
    processingFee: d.fee ?? loan.processingFee,
    months: d.months ?? loan.months,
    emi: d.emi ?? loan.emi,
    lateFee: d.lateFee ?? loan.lateFee,
    foreclosure: { pct: d.pct ?? loan.foreclosure.pct, withinMonths: d.within ?? loan.foreclosure.withinMonths },
  }
}
