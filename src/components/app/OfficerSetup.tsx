/*
  The loan agent's screens. Samjha greets the agent, then three short steps: who the loan is for,
  the loan paper (read aloud: the numbers fill in as the agent speaks, by the same kind of fixed
  rules that check her answers; or typed), and the five facts she will be taught. Settings sit
  behind "More". Everything she hears is generated from these numbers.
*/
import * as React from "react"
import { aprGap } from "@/lib/checks"
import { AnimatePresence, motion } from "motion/react"
import { ArrowRight, ChevronDown, ChevronLeft, Keyboard, Mic, Phone, RotateCcw } from "lucide-react"
import { OrbBuddy } from "@/components/buddy/OrbBuddy"
import { flow, useFlow } from "@/app/flow"
import { useVoice } from "@/voice/speech"
import { ISSUE_TEXT } from "@/voice/support"
import { applyDictated, parseDictation, type Field } from "@/lib/dictation"
import { firstNameOf, loanProblems, terms, type Loan } from "@/lib/kfs"
import { LANGS, PACKS } from "@/lib/i18n"
import type { Lang } from "@/lib/numbers"
import { cn, rupees } from "@/lib/utils"
import { Link, useNavigate } from "react-router-dom"
import { BarChart3, MonitorSmartphone, Volume2 } from "lucide-react"
import { isNativeApp, serverAddress, setServer, useCloud } from "@/voice/cloud"
import { voiceStatus } from "@/components/app/voice-status"

const EXAMPLE: Partial<Record<Lang, string>> = {
  hi: "“तीस हज़ार का लोन, छह सौ फीस, बारह महीने, अट्ठाईस सौ साठ की किश्त, लेट फीस ढाई सौ, छह महीने से पहले दो प्रतिशत”",
  mr: "“तीस हजार कर्ज, सहाशे फी, बारा महिने, अठ्ठावीसशे साठ हप्ता, उशिरा भरल्यास अडीचशे, सहा महिन्यांच्या आधी दोन टक्के”",
  ta: "“முப்பதாயிரம் கடன், அறுநூறு கட்டணம், பன்னிரண்டு மாசம், இரண்டாயிரத்து எண்ணூற்று அறுபது தவணை, தாமதக் கட்டணம் இருநூற்று ஐம்பது, ஆறு மாசத்துக்குள்ள இரண்டு சதவீதம்”",
  kn: "“ಮೂವತ್ತು ಸಾವಿರ ಸಾಲ, ಆರುನೂರು ಶುಲ್ಕ, ಹನ್ನೆರಡು ತಿಂಗಳು, ಎರಡು ಸಾವಿರದ ಎಂಟುನೂರ ಅರವತ್ತು ಕಂತು, ತಡವಾದರೆ ಇನ್ನೂರ ಐವತ್ತು, ಆರು ತಿಂಗಳೊಳಗೆ ಎರಡು ಶೇಕಡಾ”",
  bn: "“ত্রিশ হাজার লোন, ছশো ফি, বারো মাস, দুই হাজার আটশো ষাট কিস্তি, দেরিতে আড়াইশো, ছয় মাসের আগে দুই শতাংশ”",
  te: "“ముప్పై వేలు లోన్, ఆరు వందలు ఫీజు, పన్నెండు నెలలు, రెండు వేల ఎనిమిది వందల అరవై వాయిదా, ఆలస్యమైతే రెండు వందల యాభై, ఆరు నెలల ముందు రెండు శాతం”",
  gu: "“ત્રીસ હજાર લોન, છસો ફી, બાર મહિના, બે હજાર આઠસો સાઠ હપ્તો, મોડું થાય તો અઢીસો, છ મહિના પહેલાં બે ટકા”",
  pa: "“ਤੀਹ ਹਜ਼ਾਰ ਲੋਨ, ਛੇ ਸੌ ਫੀਸ, ਬਾਰਾਂ ਮਹੀਨੇ, ਦੋ ਹਜ਼ਾਰ ਅੱਠ ਸੌ ਸੱਠ ਕਿਸ਼ਤ, ਲੇਟ ਫੀਸ ਢਾਈ ਸੌ, ਛੇ ਮਹੀਨੇ ਤੋਂ ਪਹਿਲਾਂ ਦੋ ਪ੍ਰਤੀਸ਼ਤ”",
  ml: "“മുപ്പതിനായിരം ലോൺ, അറുനൂറ് ഫീസ്, പന്ത്രണ്ട് മാസം, രണ്ടായിരത്തി എണ്ണൂറ്റി അറുപത് തവണ, വൈകിയാൽ ഇരുന്നൂറ്റമ്പത്, ആറ് മാസത്തിന് മുൻപ് രണ്ട് ശതമാനം”",
  or: "“ତିରିଶ ହଜାର ଲୋନ, ଛଅଶହ ଫି, ବାର ମାସ, ଦୁଇ ହଜାର ଆଠଶହ ଷାଠିଏ କିସ୍ତି, ବିଳମ୍ବ ହେଲେ ଦୁଇଶହ ପଚାଶ, ଛଅ ମାସ ପୂର୍ବରୁ ଦୁଇ ପ୍ରତିଶତ”",
  en: "“Loan 30,000, fee 600, 12 months, EMI 2,860, late fee 250, 2% foreclosure within 6 months”",
}
const DICTATE_LANGS: Array<[Lang, string]> = [
  ["hi", "हिंदी"],
  ["mr", "मराठी"],
  ["ta", "தமிழ்"],
  ["kn", "ಕನ್ನಡ"],
  ["bn", "বাংলা"],
  ["te", "తెలుగు"],
  ["gu", "ગુજરાતી"],
  ["pa", "ਪੰਜਾਬੀ"],
  ["ml", "മലയാളം"],
  ["or", "ଓଡ଼ିଆ"],
  ["en", "English"],
]
/** The first screen's own words, in the agent's language. */
const HELLO: Record<Lang, { title: string; talk: string; start: string }> = {
  hi: { title: "नमस्ते, मैं सखी हूँ", talk: "मैं आपसे बात करूँगी", start: "शुरू करें" },
  mr: { title: "नमस्कार, मी सखी", talk: "मी तुमच्याशी बोलेन", start: "सुरू करूया" },
  ta: { title: "வணக்கம், நான் சகி", talk: "நான் உங்ககிட்ட பேசுற மொழி", start: "தொடங்கலாம்" },
  kn: { title: "ನಮಸ್ಕಾರ, ನಾನು ಸಖಿ", talk: "ನಾನು ನಿಮ್ಮ ಜೊತೆ ಮಾತಾಡುವ ಭಾಷೆ", start: "ಶುರು ಮಾಡೋಣ" },
  bn: { title: "নমস্কার, আমি সখী", talk: "আমি আপনার সঙ্গে যে ভাষায় কথা বলব", start: "শুরু করি" },
  te: { title: "నమస్కారం, నేను సఖి", talk: "నేను మీతో మాట్లాడే భాష", start: "మొదలుపెడదాం" },
  gu: { title: "નમસ્તે, હું સખી છું", talk: "હું તમારી સાથે આ ભાષામાં વાત કરીશ", start: "શરૂ કરીએ" },
  pa: { title: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਸਖੀ ਹਾਂ", talk: "ਮੈਂ ਤੁਹਾਡੇ ਨਾਲ ਇਸ ਭਾਸ਼ਾ ਵਿੱਚ ਗੱਲ ਕਰਾਂਗੀ", start: "ਸ਼ੁਰੂ ਕਰੀਏ" },
  ml: { title: "നമസ്കാരം, ഞാൻ സഖി", talk: "ഞാൻ നിങ്ങളോട് സംസാരിക്കുന്ന ഭാഷ", start: "തുടങ്ങാം" },
  or: { title: "ନମସ୍କାର, ମୁଁ ସଖୀ", talk: "ମୁଁ ଆପଣଙ୍କ ସହ କହିବା ଭାଷା", start: "ଆରମ୍ଭ କରିବା" },
  en: { title: "Hi, I'm Sakhi", talk: "I'll talk to you in", start: "Let's start" },
}

const fmt = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-IN") : "")

function NumberField({ value, onChange, lit, prefix, suffix, label, className }: { value: number; onChange: (n: number) => void; lit?: boolean; prefix?: string; suffix?: string; label: string; className?: string }) {
  const [text, setText] = React.useState<string | null>(null)
  return (
    <label className={cn("flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors duration-500", lit ? "bg-moss/30" : "bg-forest/[0.05]", className)}>
      {prefix ? <span className="text-[14px] text-forest/60">{prefix}</span> : null}
      <input
        aria-label={label}
        value={text ?? fmt(value)}
        inputMode="decimal"
        onFocus={() => setText(Number.isFinite(value) ? String(value) : "")}
        onBlur={() => setText(null)}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.]/g, "")
          setText(raw)
          onChange(raw === "" ? NaN : Number(raw))
        }}
        className="tabular w-full min-w-0 bg-transparent text-right text-[15px] font-semibold text-forest outline-none"
      />
      {suffix ? <span className="whitespace-nowrap text-[13px] text-forest/60">{suffix}</span> : null}
    </label>
  )
}

function Toggle({ label, sub, checked, onChange }: { label: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
      <div>
        <div className="text-[14px] font-semibold">{label}</div>
        <div className="text-[13px] leading-snug text-forest/65">{sub}</div>
      </div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-10 shrink-0 rounded-full bg-forest/15 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-cream after:shadow after:transition-transform peer-checked:bg-teal peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-forest/40" />
    </label>
  )
}

function DictateButton({ big = false }: { big?: boolean }) {
  const v = useVoice()
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    void flow.micDown()
  }
  return (
    <div className={cn("relative grid shrink-0 place-items-center", big ? "size-28" : "size-14")}>
      <AnimatePresence>
        {v.listening ? (
          <motion.span
            key="ring"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1.12 + v.level * 0.35 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="absolute inset-0 rounded-full border-2 border-rose"
          />
        ) : null}
      </AnimatePresence>
      <button
        type="button"
        aria-label="Hold and read the Key Facts Statement aloud"
        onPointerDown={down}
        onPointerUp={() => flow.micUp()}
        onPointerCancel={() => flow.micUp()}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault()
            void flow.micDown()
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") flow.micUp()
        }}
        className={cn(
          big ? "clay-tone clay-press grid size-24 touch-none" : "clay-tone clay-press grid size-12 touch-none",
          "select-none place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-forest/40",
          v.listening ? "bg-rose text-forest" : "bg-teal text-cream",
        )}
        style={{ "--clay": v.listening ? "#d3968c" : "#105666" } as React.CSSProperties}
      >
        <Mic className={big ? "size-10" : "size-5"} strokeWidth={2.3} />
      </button>
    </div>
  )
}

type Step = "hello" | "who" | "loan" | "check"
const STEPS: Step[] = ["hello", "who", "loan", "check"]

/** What Samjha says to the loan agent at each step, in the agent's language. */
const GUIDE: Record<Step, Partial<Record<Lang, string>> & { en: string }> = {
  hello: {
    hi: "नमस्ते, मैं सखी हूँ। लोन पर साइन होने से पहले मैं पक्का करूँगी कि उन्होंने लोन समझ लिया है।",
    mr: "नमस्कार, मी सखी. कर्जावर सही होण्याआधी, त्यांना कर्ज समजलं आहे हे मी पक्कं करेन.",
    ta: "வணக்கம், நான் சகி. கடனுக்கு கையெழுத்து போடுறதுக்கு முன்னாடி, அவங்க கடனை புரிஞ்சுக்கிட்டாங்களான்னு நான் உறுதி பண்ணுவேன்.",
    kn: "ನಮಸ್ಕಾರ, ನಾನು ಸಖಿ. ಸಾಲಕ್ಕೆ ಸಹಿ ಹಾಕುವ ಮೊದಲು, ಅವರಿಗೆ ಸಾಲ ಅರ್ಥವಾಗಿದೆಯಾ ಅಂತ ನಾನು ಖಚಿತ ಮಾಡುತ್ತೇನೆ.",
    bn: "নমস্কার, আমি সখী। লোনে সই করার আগে আমি নিশ্চিত করব যে উনি লোনটা বুঝেছেন।",
    te: "నమస్కారం, నేను సఖి. లోన్‌పై సంతకం చేసే ముందు, ఆమెకు లోన్ అర్థమైందని నేను నిర్ధారిస్తాను.",
    gu: "નમસ્તે, હું સખી છું. લોન પર સહી થાય એ પહેલાં હું ખાતરી કરીશ કે એમને લોન સમજાઈ છે.",
    pa: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਸਖੀ ਹਾਂ। ਲੋਨ ਤੇ ਦਸਤਖ਼ਤ ਤੋਂ ਪਹਿਲਾਂ ਮੈਂ ਪੱਕਾ ਕਰਾਂਗੀ ਕਿ ਉਨ੍ਹਾਂ ਨੇ ਲੋਨ ਸਮਝ ਲਿਆ ਹੈ।",
    ml: "നമസ്കാരം, ഞാൻ സഖി. ലോണിൽ ഒപ്പിടുന്നതിന് മുൻപ്, അവർക്ക് ലോൺ മനസ്സിലായെന്ന് ഞാൻ ഉറപ്പാക്കും.",
    or: "ନମସ୍କାର, ମୁଁ ସଖୀ। ଲୋନରେ ଦସ୍ତଖତ ପୂର୍ବରୁ ମୁଁ ନିଶ୍ଚିତ କରିବି ଯେ ସେ ଲୋନ ବୁଝିଛନ୍ତି।",
    en: "Hi, I'm Sakhi. Before she signs, I'll make sure she has understood her loan.",
  },
  who: {
    hi: "लोन किसके लिए है? उनका नाम और भाषा चुनिए।",
    mr: "कर्ज कोणासाठी आहे? त्यांचं नाव आणि भाषा निवडा.",
    ta: "கடன் யாருக்கு? அவங்க பேரையும் மொழியையும் தேர்ந்தெடுங்க.",
    kn: "ಸಾಲ ಯಾರಿಗೆ? ಅವರ ಹೆಸರು ಮತ್ತು ಭಾಷೆ ಆರಿಸಿ.",
    bn: "লোনটা কার জন্য? ওঁর নাম আর ভাষা বেছে নিন।",
    te: "లోన్ ఎవరి కోసం? ఆమె పేరు, భాష ఎంచుకోండి.",
    gu: "લોન કોના માટે છે? એમનું નામ અને ભાષા પસંદ કરો.",
    pa: "ਲੋਨ ਕਿਸ ਲਈ ਹੈ? ਉਨ੍ਹਾਂ ਦਾ ਨਾਮ ਅਤੇ ਭਾਸ਼ਾ ਚੁਣੋ।",
    ml: "ലോൺ ആർക്കാണ്? അവരുടെ പേരും ഭാഷയും തിരഞ്ഞെടുക്കൂ.",
    or: "ଲୋନ କାହା ପାଇଁ? ତାଙ୍କ ନାମ ଓ ଭାଷା ବାଛନ୍ତୁ।",
    en: "Who is the loan for? Her name, and her language.",
  },
  loan: {
    hi: "बटन दबाकर रखिए और लोन का कागज़ पढ़कर सुनाइए।",
    mr: "बटण दाबून ठेवा आणि कर्जाचा कागद वाचून दाखवा.",
    ta: "பொத்தான அழுத்தி பிடிச்சு, கடன் காகிதத்த படிச்சு சொல்லுங்க.",
    kn: "ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು, ಸಾಲದ ಕಾಗದವನ್ನು ಓದಿ ಹೇಳಿ.",
    bn: "বোতাম চেপে ধরে লোনের কাগজটা পড়ে শোনান।",
    te: "బటన్ నొక్కి పట్టుకుని, లోన్ కాగితం చదివి వినిపించండి.",
    gu: "બટન દબાવી રાખો અને લોનનો કાગળ વાંચી સંભળાવો.",
    pa: "ਬਟਨ ਦਬਾ ਕੇ ਰੱਖੋ ਅਤੇ ਲੋਨ ਦਾ ਕਾਗਜ਼ ਪੜ੍ਹ ਕੇ ਸੁਣਾਓ।",
    ml: "ബട്ടൺ അമർത്തിപ്പിടിച്ച് ലോൺ കടലാസ് വായിച്ചു കേൾപ്പിക്കൂ.",
    or: "ବଟନ ଦବାଇ ଧରି ଲୋନ କାଗଜ ପଢ଼ି ଶୁଣାନ୍ତୁ।",
    en: "Hold the button and read me her loan paper.",
  },
  check: {
    hi: "ये पाँच बातें मैं उन्हें समझाऊँगी। सब ठीक है तो फ़ोन उन्हें दीजिए।",
    mr: "या पाच गोष्टी मी त्यांना समजावेन. सगळं बरोबर असेल तर फोन त्यांना द्या.",
    ta: "இந்த அஞ்சு விஷயங்களை நான் அவங்களுக்கு விளக்குவேன். எல்லாம் சரின்னா போனை அவங்ககிட்ட கொடுங்க.",
    kn: "ಈ ಐದು ವಿಷಯಗಳನ್ನು ನಾನು ಅವರಿಗೆ ವಿವರಿಸುತ್ತೇನೆ. ಎಲ್ಲಾ ಸರಿ ಇದ್ದರೆ ಫೋನ್ ಅವರಿಗೆ ಕೊಡಿ.",
    bn: "এই পাঁচটা কথা আমি ওঁকে বোঝাব। সব ঠিক থাকলে ফোনটা ওঁকে দিন।",
    te: "ఈ ఐదు విషయాలు నేను ఆమెకు వివరిస్తాను. అన్నీ సరిగ్గా ఉంటే ఫోన్ ఆమెకు ఇవ్వండి.",
    gu: "આ પાંચ વાતો હું એમને સમજાવીશ. બધું બરાબર હોય તો ફોન એમને આપો.",
    pa: "ਇਹ ਪੰਜ ਗੱਲਾਂ ਮੈਂ ਉਨ੍ਹਾਂ ਨੂੰ ਸਮਝਾਵਾਂਗੀ। ਸਭ ਠੀਕ ਹੈ ਤਾਂ ਫ਼ੋਨ ਉਨ੍ਹਾਂ ਨੂੰ ਦਿਓ।",
    ml: "ഈ അഞ്ച് കാര്യങ്ങൾ ഞാൻ അവർക്ക് വിശദീകരിക്കും. എല്ലാം ശരിയാണെങ്കിൽ ഫോൺ അവർക്ക് കൊടുക്കൂ.",
    or: "ଏହି ପାଞ୍ଚଟି କଥା ମୁଁ ତାଙ୍କୁ ବୁଝାଇବି। ସବୁ ଠିକ ଥିଲେ ଫୋନ ତାଙ୍କୁ ଦିଅନ୍ତୁ।",
    en: "These are the five things I'll teach her. If they're right, hand her the phone.",
  },
}
const guide = (step: Step, lang: Lang) => GUIDE[step][lang] ?? GUIDE[step].en

/** The loan agent's setup: Samjha greets them, then three short steps. Everything else sits behind More. */
// where the agent was, so coming back from the handover screen lands on the same step
let lastStep: Step = "hello"

/** The officer's console (/#/officer): "start" sends the loan to her kiosk instead of handing over this phone. */
export const ConsoleStart = React.createContext<(() => void) | null>(null)

export function OfficerSetup() {
  const s = useFlow()
  const v = useVoice()
  const [step, setStepState] = React.useState<Step>(lastStep)
  const setStep = (next: Step) => {
    lastStep = next
    setStepState(next)
  }
  const lang = DICTATE_LANGS.some(([l]) => l === s.officerLang) ? s.officerLang : "hi"
  const go = (next: Step) => {
    setStep(next)
    flow.sayToOfficer(guide(next, lang))
  }
  const i = STEPS.indexOf(step)
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pt-3">
        {step === "hello" ? (
          <span />
        ) : (
          <button type="button" onClick={() => setStep(STEPS[i - 1])} className="flex items-center gap-1 text-[14px] font-semibold text-forest/80">
            <ChevronLeft className="size-5" /> Back
          </button>
        )}
        {step === "hello" ? null : (
          <div className="flex gap-1.5" aria-label={`Step ${i} of 3`}>
            {[1, 2, 3].map((n) => (
              <span key={n} className={cn("h-1.5 rounded-full transition-all", n === i ? "w-6 bg-forest" : n < i ? "w-1.5 bg-forest/60" : "w-1.5 bg-forest/15")} />
            ))}
          </div>
        )}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          className="noscroll min-h-0 flex-1 overflow-y-auto px-5 pb-8"
        >
          {step === "hello" ? <Hello lang={lang} onStart={() => go("who")} speaking={v.speaking} level={v.level} /> : null}
          {step === "who" ? <Who lang={lang} onNext={() => go("loan")} /> : null}
          {step === "loan" ? <LoanStep lang={lang} onNext={() => go("check")} /> : null}
          {step === "check" ? <Check lang={lang} /> : null}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/** Samjha's line at the top of a step: a small orb and what it says. */
function Guide({ step, lang }: { step: Step; lang: Lang }) {
  const v = useVoice()
  return (
    <div className="mt-4 flex items-start gap-3">
      <div className="relative -ml-2 -mt-2 size-[72px] shrink-0">
        <OrbBuddy mood={v.speaking ? "talk" : "idle"} level={v.level} className="absolute inset-0" />
      </div>
      <p className="mt-1 rounded-2xl rounded-tl-md bg-cream px-4 py-3 text-[16px] font-medium leading-snug text-forest ring-1 ring-line">{guide(step, lang)}</p>
    </div>
  )
}

const Primary = ({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="clay-tone clay-press mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-forest text-[17px] font-semibold text-cream disabled:opacity-40"
  >
    {children}
  </button>
)

function Hello({ lang, onStart, speaking, level }: { lang: Lang; onStart: () => void; speaking: boolean; level: number }) {
  const c = useCloud()
  const needsServer = isNativeApp() && c.checked && !c.server
  return (
    <div className="flex min-h-full flex-col items-center pt-6 text-center">
      <div className="relative size-44">
        <OrbBuddy mood={speaking ? "talk" : "happy"} level={level} className="absolute inset-0" />
      </div>
      <h1 className="mt-4 text-[30px] font-semibold leading-[1.1] tracking-[-0.02em]">{HELLO[lang].title}</h1>
      <p className="mt-3 max-w-[19rem] text-[16px] leading-snug text-forest/75">{guide("hello", lang).split(/(?<=[।.!?])\s+/).slice(1).join(" ")}</p>
      <div className="mt-6 text-[13px] font-semibold text-forest/65">{HELLO[lang].talk}</div>
      <div className="mt-2 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Language the loan agent speaks">
        {DICTATE_LANGS.map(([l, name]) => (
          <button key={l} type="button" onClick={() => flow.setOfficerLang(l)} className={cn("clay-press rounded-full px-4 py-2 text-[15px] font-semibold", lang === l ? "clay-tone bg-forest text-cream" : "clay text-forest/80")}>
            {name}
          </button>
        ))}
      </div>
      {needsServer ? (
        <div className="card mt-6 w-full rounded-2xl p-4 text-left">
          <ServerField />
        </div>
      ) : null}
      <div className="mt-auto w-full pt-6">
        <Primary onClick={onStart}>
          {HELLO[lang].start} <ArrowRight className="size-5" />
        </Primary>
      </div>
    </div>
  )
}

function Who({ lang, onNext }: { lang: Lang; onNext: () => void }) {
  const s = useFlow()
  return (
    <div>
      <Guide step="who" lang={lang} />
      <label className="mt-6 block text-[14px] font-semibold" htmlFor="borrower">
        Her name
      </label>
      <input
        id="borrower"
        aria-label="Borrower's name"
        value={s.loan.borrower.name}
        onChange={(e) => flow.setLoan({ ...s.loan, borrower: { ...s.loan.borrower, name: e.target.value } })}
        className="mt-2 w-full rounded-2xl bg-cream px-4 py-3.5 text-[19px] font-semibold ring-1 ring-line outline-none focus:ring-2 focus:ring-teal"
      />
      <div className="mt-6 text-[14px] font-semibold">Her language</div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {LANGS.map((l) => (
          <button key={l} type="button" onClick={() => flow.setLang(l)} className={cn("clay-press rounded-2xl px-3 py-3 text-center text-[17px] font-semibold last:odd:col-span-2", s.lang === l ? "clay-tone bg-forest text-cream" : "clay")}>
            {PACKS[l].native}
          </button>
        ))}
      </div>
      <Primary onClick={onNext} disabled={!s.loan.borrower.name.trim()}>
        Next <ArrowRight className="size-5" />
      </Primary>
    </div>
  )
}

function LoanStep({ lang, onNext }: { lang: Lang; onNext: () => void }) {
  const s = useFlow()
  const v = useVoice()
  const listening = v.listening && s.phase === "officer"
  const [typing, setTyping] = React.useState(false)
  const preview = React.useMemo(() => (listening && v.interim ? parseDictation(v.interim, s.officerLang) : null), [listening, v.interim, s.officerLang])
  const loan: Loan = preview ? applyDictated(s.loan, preview) : s.loan
  const problems = loanProblems(s.loan)
  const [glow, setGlow] = React.useState<Set<Field>>(new Set())
  React.useEffect(() => {
    if (!s.dictation?.fields.length) return
    setGlow(new Set(s.dictation.fields))
    const id = window.setTimeout(() => setGlow(new Set()), 2600)
    return () => clearTimeout(id)
  }, [s.dictation])
  const lit = (f: Field) => (preview ? f in preview : glow.has(f))
  const status = listening
    ? v.interim
      ? `“${v.interim}”`
      : "Listening…"
    : s.dictation
      ? s.dictation.fields.length
        ? `Got ${s.dictation.fields.length} of 7`
        : "Didn't catch any numbers. Try again."
      : "Hold, read, let go"
  return (
    <div>
      <Guide step="loan" lang={lang} />
      <div className="mt-6 flex flex-col items-center text-center">
        <DictateButton big />
        <div className={cn("mt-3 min-h-[2.75rem] max-w-[18rem] text-[15px] font-medium leading-snug", listening ? "text-forest" : "text-forest/70")}>{status}</div>
      </div>
      {!listening && !s.dictation && EXAMPLE[lang] ? <p className="mx-auto mt-1 max-w-[20rem] text-center text-[13px] leading-snug text-forest/60">For example: {EXAMPLE[lang]}</p> : null}
      {s.voiceIssue && s.voiceIssue !== "busy" ? (
        <div className="card mt-2 flex gap-3 rounded-2xl p-3.5 text-[13px] leading-snug" role="status">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-haldi/30 text-[13px] font-semibold">!</span>
          <span>{ISSUE_TEXT[s.voiceIssue]}</span>
        </div>
      ) : null}
      <LoanCard loan={loan} lit={lit} editable={typing} />
      <div className="mt-2 flex items-center justify-between px-1">
        <button type="button" onClick={() => setTyping((t) => !t)} className="flex items-center gap-1.5 text-[14px] font-semibold text-teal">
          <Keyboard className="size-4" /> {typing ? "Done typing" : "Type instead"}
        </button>
        <button type="button" onClick={() => flow.resetLoan()} className="flex items-center gap-1 text-[14px] font-semibold text-teal">
          <RotateCcw className="size-3.5" /> Demo loan
        </button>
      </div>
      {problems.length && !listening ? (
        <ul className="mt-3 space-y-1 px-1 text-[13px] leading-snug text-[#8a3b30]" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      <Primary onClick={onNext} disabled={problems.length > 0 || listening}>
        Next <ArrowRight className="size-5" />
      </Primary>
    </div>
  )
}

/** The seven numbers from the loan paper: read-only by default (they fill as the agent reads), editable on request. */
function LoanCard({ loan, lit, editable }: { loan: Loan; lit: (f: Field) => boolean; editable: boolean }) {
  const s = useFlow()
  const set = (p: Partial<Loan>) => flow.setLoan({ ...s.loan, ...p })
  const setFc = (p: Partial<Loan["foreclosure"]>) => flow.setLoan({ ...s.loan, foreclosure: { ...s.loan.foreclosure, ...p } })
  const show = (n: number, f: (n: number) => string) => (Number.isFinite(n) && n > 0 ? f(n) : "—")
  // grace days and the due day are optional: the scenario check uses them, and no grace entered means none
  const rows: Array<[string, Field | null, React.ReactNode, React.ReactNode]> = [
    ["Loan amount", "amount", show(loan.amount, rupees), <NumberField label="Loan amount" value={loan.amount} onChange={(n) => set({ amount: n })} lit={lit("amount")} prefix="₹" className="w-[8.5rem]" />],
    ["Processing fee", "fee", show(loan.processingFee, rupees), <NumberField label="Processing fee" value={loan.processingFee} onChange={(n) => set({ processingFee: n })} lit={lit("fee")} prefix="₹" className="w-[8.5rem]" />],
    ["Monthly instalment", "emi", show(loan.emi, rupees), <NumberField label="Monthly instalment" value={loan.emi} onChange={(n) => set({ emi: n })} lit={lit("emi")} prefix="₹" className="w-[8.5rem]" />],
    ["Instalments", "months", show(loan.months, (n) => `${n} months`), <NumberField label="Number of monthly instalments" value={loan.months} onChange={(n) => set({ months: n })} lit={lit("months")} suffix="months" className="w-[8.5rem]" />],
    ["Late fee", "lateFee", show(loan.lateFee, rupees), <NumberField label="Late fee per late instalment" value={loan.lateFee} onChange={(n) => set({ lateFee: n })} lit={lit("lateFee")} prefix="₹" className="w-[8.5rem]" />],
    [
      "Early payoff charge",
      "pct",
      loan.foreclosure.pct === 0 ? "None" : Number.isFinite(loan.foreclosure.pct) ? `${loan.foreclosure.pct}% in ${loan.foreclosure.withinMonths || "—"} mo` : "—",
      <div className="flex w-[8.5rem] gap-1.5">
        <NumberField label="Early payoff charge, percent" value={loan.foreclosure.pct} onChange={(n) => setFc({ pct: n })} lit={lit("pct")} suffix="%" />
        <NumberField label="Early payoff window, months" value={loan.foreclosure.withinMonths} onChange={(n) => setFc({ withinMonths: n })} lit={lit("within")} suffix="mo" />
      </div>,
    ],
    ["Grace days after due date", null, loan.graceDays ? `${loan.graceDays} days` : "None", <NumberField label="Grace days after the due date" value={loan.graceDays ?? 0} onChange={(n) => set({ graceDays: Number.isFinite(n) ? n : undefined })} suffix="days" className="w-[8.5rem]" />],
    ["Instalment due on", null, loan.dueDay ? `day ${loan.dueDay}` : "—", <NumberField label="Day of the month the instalment is due" value={loan.dueDay ?? NaN} onChange={(n) => set({ dueDay: Number.isFinite(n) && n > 0 ? n : undefined })} prefix="day" className="w-[8.5rem]" />],
  ]
  return (
    <section className="card mt-4 overflow-hidden rounded-2xl py-1.5">
      {rows.map(([label, f, value, field]) => (
        <div key={label} className={cn("flex items-center justify-between gap-3 px-4 py-2 transition-colors duration-500", !editable && f && (lit(f) || (f === "pct" && lit("within"))) && "bg-moss/25")}>
          <span className="text-[14px] font-medium">{label}</span>
          {editable ? field : <span className="tabular text-[15px] font-semibold">{value}</span>}
        </div>
      ))}
    </section>
  )
}

function Check({ lang }: { lang: Lang }) {
  const s = useFlow()
  const t = terms(s.loan)
  const first = firstNameOf(s.loan.borrower.name) || "her"
  const navigate = useNavigate()
  const consoleStart = React.useContext(ConsoleStart)
  const fc = s.loan.foreclosure
  const facts: Array<[string, string]> = [
    ["In her hand", rupees(t.inHand)],
    ["Every month", `${rupees(s.loan.emi)} × ${s.loan.months}`],
    ["Total to pay back", rupees(t.total)],
    ["Paying late", `${rupees(s.loan.lateFee)} each time${s.loan.graceDays ? `, after ${s.loan.graceDays} grace days` : ""}`],
    ["Paying early", fc.pct === 0 ? "No charge" : `${fc.pct}%, first ${fc.withinMonths} months`],
  ]
  return (
    <div>
      <Guide step="check" lang={lang} />
      <section className="card mt-5 overflow-hidden rounded-2xl">
        <div className="border-b border-line px-4 py-3">
          <div className="text-[16px] font-semibold">{s.loan.borrower.name}</div>
          <div className="text-[13px] text-forest/65">Sakhi will explain in {PACKS[s.lang].native}</div>
        </div>
        <ol className="divide-y divide-line">
          {facts.map(([k, val], n) => (
            <li key={k} className="flex items-center gap-3 px-4 py-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-forest/[0.07] text-[13px] font-semibold">{n + 1}</span>
              <span className="flex-1 text-[15px]">{k}</span>
              <span className="tabular text-right text-[15px] font-semibold">{val}</span>
            </li>
          ))}
        </ol>
      </section>
      {consoleStart ? null : (
        // in sight, not behind More: off unless the officer turns it on, and she is still asked first
        <div className="card mt-3 rounded-2xl">
          <Toggle label="Keep her voice answers" sub="Off by default. She is asked first; if she says no, nothing is kept. Playable in the record (desktop)." checked={s.recordAudio} onChange={(b) => flow.setRecordAudio(b)} />
        </div>
      )}
      {consoleStart ? (
        <Primary onClick={consoleStart}>
          Start on {first}'s screen <ArrowRight className="size-5" />
        </Primary>
      ) : (
        <>
          <Primary onClick={() => void flow.beginSession()}>
            Hand the phone to {first} <ArrowRight className="size-5" />
          </Primary>
          {/* she can't do it here: the same loan goes to the console, which makes six digits for her call back */}
          <button
            type="button"
            onClick={() => navigate("/officer?by=phone")}
            className="clay clay-press mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15.5px] font-semibold"
          >
            <Phone className="size-4" /> {first === "her" ? "She'll" : `${first} will`} do it by phone, from home
          </button>
          <Link to="/demo" target="_top" className="mt-3 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-teal">
            <MonitorSmartphone className="size-4" /> Two-screen demo: officer and her call side by side
          </Link>
        </>
      )}
      <More />
    </div>
  )
}

/** Everything the agent rarely needs: the loan's cost, session switches, Samjha's voice, the dashboard. */
function More() {
  const s = useFlow()
  const [open, setOpen] = React.useState(false)
  const t = terms(s.loan)
  const gap = aprGap(s.loan.printedApr, t.apr)
  return (
    <div className="mt-5">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="mx-auto flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-forest/75 ring-1 ring-line">
        More <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="tabular card mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-2xl px-4 py-3 text-[13.5px]">
              <span className="text-forest/70">Cost of the loan</span>
              <span className="text-right font-semibold">{Number.isFinite(t.cost) ? rupees(t.cost) : "—"}</span>
              <span className="text-forest/70">APR (incl. fee)</span>
              <span className="text-right font-semibold">{t.apr ? `${t.apr}%` : "—"}</span>
              <span className="text-forest/70">APR printed on the KFS</span>
              <span className="flex justify-end">
                <NumberField label="APR printed on the KFS, percent" value={s.loan.printedApr ?? NaN} onChange={(n) => flow.setLoan({ ...s.loan, printedApr: Number.isFinite(n) && n > 0 ? n : undefined })} suffix="%" className="w-[6.5rem]" />
              </span>
              {gap ? (
                <span className="col-span-2 mt-1 rounded-lg bg-haldi/30 px-2.5 py-1.5 text-[13px] leading-snug">
                  The paper says {gap.printed}% but its own numbers give {gap.computed}%. Sakhi will tell her, and ask her to check with you.
                </span>
              ) : null}
              <span className="text-forest/70">Loan ID</span>
              <span className="mono text-right">{s.loan.id}</span>
            </div>
            <div className="card mt-3 divide-y divide-line rounded-2xl">
              <Toggle label="Hands-free" sub="Listens after each question. Pressing the mic still works." checked={s.handsFree} onChange={(b) => flow.setHandsFree(b)} />
              <Toggle label="Faster voice" sub="For demos and confident listeners." checked={s.fastVoice} onChange={(b) => flow.setFastVoice(b)} />
            </div>
            <VoicePanel />
            <Link to="/lender" target="_top" className="mt-4 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-teal">
              <BarChart3 className="size-4" /> Lender dashboard
            </Link>
            <p className="mt-3 text-center text-[13px] leading-relaxed text-forest/65">
              She is asked before Sakhi listens. Fixed rules check every answer, and nothing is recorded as understood until she has said all five back.
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

const VOICE_NAMES: Record<string, string> = { neha: "Neha", priya: "Priya", kavya: "Kavya", ritu: "Ritu", simran: "Simran", shreya: "Shreya" }

/** Samjha's voice: Sarvam's natural Indian voice (key on the server), or the phone's own. */
function VoicePanel() {
  const s = useFlow()
  const c = useCloud()
  const natural = s.voiceEngine === "natural"
  const { ready, text: status } = voiceStatus(c, natural, isNativeApp())
  return (
    <section className="card mt-4 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[14px] font-semibold">Sakhi's voice</div>
        <div className="flex gap-1" role="group" aria-label="Voice engine">
          {(["natural", "phone"] as const).map((e) => (
            <button key={e} type="button" onClick={() => flow.setVoiceEngine(e)} className={cn("rounded-full px-2.5 py-1 text-[13px] font-medium", s.voiceEngine === e ? "bg-forest text-cream" : "text-forest/70 ring-1 ring-line")}>
              {e === "natural" ? "Natural" : "Phone"}
            </button>
          ))}
        </div>
      </div>
      <div className={cn("mt-1.5 text-[13px] leading-snug", ready ? "text-teal" : "text-forest/70")}>{status}</div>
      {ready ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {c.voices.map((v) => (
            <button key={v} type="button" onClick={() => flow.setSpeaker(v)} className={cn("rounded-full px-2.5 py-1 text-[13px] font-medium", s.speaker === v ? "bg-teal text-cream" : "text-forest/75 ring-1 ring-line")}>
              {VOICE_NAMES[v] ?? v}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mt-2.5 flex items-center gap-4">
        <button type="button" onClick={() => flow.previewVoice()} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-teal">
          <Volume2 className="size-4" /> Hear it
        </button>
        {natural && c.server && c.voice && (c.creditsOut || c.failed) ? (
          <button type="button" onClick={() => void flow.checkVoiceAgain()} className="text-[12.5px] font-semibold text-teal">
            Check again
          </button>
        ) : null}
      </div>
      {isNativeApp() ? <ServerField /> : null}
    </section>
  )
}

/** Android app only: the address of the Samjha server (the laptop running it, or a hosted one). */
function ServerField() {
  const c = useCloud()
  const [v, setV] = React.useState(serverAddress)
  const [busy, setBusy] = React.useState(false)
  const save = async () => {
    setBusy(true)
    await setServer(v)
    setBusy(false)
    void flow.refreshVoice()
  }
  return (
    <form
      className="mt-3 border-t border-line pt-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <label htmlFor="server" className="text-[13px] font-semibold">
        Samjha server
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="server"
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="192.168.1.20:8080"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-xl bg-cream px-3 py-2 text-[15px] ring-1 ring-line outline-none focus:ring-2 focus:ring-teal"
        />
        <button type="submit" disabled={busy} className="rounded-xl bg-forest px-3.5 text-[14px] font-semibold text-cream disabled:opacity-50">
          {busy ? "Checking…" : "Connect"}
        </button>
      </div>
      <p className={cn("mt-1.5 text-[12.5px] leading-snug", c.server ? "text-teal" : "text-forest/70")}>
        {c.server ? "Connected." : "The laptop's address from the README, with :8080 at the end."}
      </p>
    </form>
  )
}
