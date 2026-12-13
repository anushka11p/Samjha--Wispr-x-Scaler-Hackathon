import * as React from "react"
import { Link } from "react-router-dom"
import { motion } from "motion/react"
import QRCode from "qrcode"
import { ArrowRight, Check, Mic, MonitorSmartphone, Phone, PhoneIncoming } from "lucide-react"
import ConfusedCrowdFooter from "@/components/ui/confused-crowd-footer"
import { FrostedFolderLookbook } from "@/components/ui/frosted-folder-lookbook"
import { Logo } from "@/components/app/parts"
import { FACT_TONE, headline, swatchStyle } from "@/components/app/visuals"
import { Buti, ButiStrip, Eyebrow, KolamField, Stamp } from "@/components/app/indian"
import { PhoneFrame } from "./AppPage"
import { pickAnswer, type Lang } from "@/lib/numbers"
import { DEMO_LOAN, FACTS, terms, type FactId } from "@/lib/kfs"
import { buildRecord, canonical, copyUrl, encodeCopy, kfsFingerprint, sha256, snapshot, type FactRecord } from "@/lib/record"
import { cn, rupees } from "@/lib/utils"

const GITHUB = "https://github.com/anushka11p/Samjha--Wispr-x-Scaler-Hackathon"
const T = terms(DEMO_LOAN)

const up = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.5, ease: [0.2, 0.8, 0.2, 1] as const },
}

/** Real outputs of the real parser. */
const SAID: Array<[string, Lang]> = [
  ["ढाई सौ", "hi"],
  ["two fifty", "en"],
  ["दोनशे पन्नास", "mr"],
  ["இருநூற்று ஐம்பது", "ta"],
  ["ಇನ್ನೂರಾ ಐವತ್ತು", "kn"],
  ["আড়াইশো", "bn"],
  ["ഇരുന്നൂറ്റമ്പത്", "ml"],
  ["साढ़े सात सौ", "hi"],
]

const FACT_EN: Record<FactId, [string, string]> = {
  inHand: ["In her hand", `${rupees(T.amount)} loan, minus a ${rupees(T.processingFee)} fee taken at the start.`],
  monthly: ["Every month", `${T.months} instalments of the same amount.`],
  total: ["Total she pays back", `${rupees(T.cost)} more than she receives: the real cost of the loan, in rupees.`],
  lateFee: ["If she pays late", "Charged on every late instalment."],
  earlyPayoff: ["Paying off early", `${rupees(T.charge.amount)} on every ${rupees(T.charge.per)} still owed in the first ${T.foreclosure.withinMonths} months, nothing after.`],
}

async function sampleCopyUrl() {
  const now = Date.now()
  const said: Record<FactId, [string, number | boolean, number]> = {
    inHand: ["उनतीस हज़ार चार सौ", 29400, 1],
    monthly: ["अट्ठाईस सौ पचास", 2850, 1],
    total: ["चौंतीस हज़ार तीन सौ बीस", 34320, 2],
    lateFee: ["ढाई सौ रुपये", 250, 1],
    earlyPayoff: ["हाँ, लगेगा", true, 1],
  }
  const facts = Object.fromEntries(
    FACTS.map((f) => [f, { fact: f, status: "passed", tries: said[f][2], attempts: [{ q: f, heard: said[f][0], value: said[f][1], ok: true, grade: f === "monthly" ? "approx" : "exact", via: "voice", at: 0, ms: 2400 }] }]),
  ) as unknown as Record<FactId, FactRecord>
  const kfs = await kfsFingerprint(snapshot(DEMO_LOAN))
  const r = buildRecord("hi", now - 6 * 60 * 1000, facts, DEMO_LOAN, { voice: true, keepAudio: false }, { sid: "sample", kfs, consentAt: now - 6 * 60 * 1000, disclosed: [...FACTS] }, now)
  return copyUrl(encodeCopy(r, await sha256(canonical(r))))
}

type InstallEvent = Event & { prompt: () => Promise<void> }

export default function Landing() {
  const [qr, setQr] = React.useState("")
  const [sample, setSample] = React.useState("")
  const [install, setInstall] = React.useState<InstallEvent | null>(null)

  React.useEffect(() => {
    const base = location.href.split("#")[0]
    void QRCode.toDataURL(base + "#/app", { margin: 1, width: 300, color: { dark: "#0a3323", light: "#ffffff" } }).then(setQr)
    void sampleCopyUrl().then(setSample)
    const on = (e: Event) => {
      e.preventDefault()
      setInstall(e as InstallEvent)
    }
    window.addEventListener("beforeinstallprompt", on)
    return () => window.removeEventListener("beforeinstallprompt", on)
  }, [])

  const sheets = React.useMemo(
    () =>
      FACTS.map((f) => ({
        title: FACT_EN[f][0],
        detail: headline(f, T),
        content: (
          <div className="grid size-full place-items-center px-2 text-center" style={{ background: FACT_TONE[f].bg, color: FACT_TONE[f].fg }}>
            <span className="tabular text-[15px] font-semibold tracking-tight">{headline(f, T)}</span>
          </div>
        ),
      })),
    [],
  )

  return (
    <div className="bg-paper text-forest">
      {/* ---------------- nav ---------------- */}
      <header className="sticky top-0 z-40 px-3 pt-3">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between rounded-full border border-line bg-cream/85 pl-5 pr-2.5 backdrop-blur-md">
          <Logo />
          <nav className="hidden items-center gap-7 text-[15px] text-forest/75 md:flex">
            <a href="#facts" className="hover:text-forest">
              The five facts
            </a>
            <a href="#how" className="hover:text-forest">
              How it works
            </a>
            <a href="#calls" className="hover:text-forest">
              On a call
            </a>
            <a href="#lenders" className="hover:text-forest">
              For lenders
            </a>
            <Link to="/demo" className="hover:text-forest">
              Two-screen demo
            </Link>
            <a href={GITHUB} target="_blank" rel="noreferrer" className="hover:text-forest">
              GitHub
            </a>
          </nav>
          <Link to="/app" className="clay-tone clay-press flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-[14px] font-medium text-cream">
            Open the app <ArrowRight className="size-4" />
          </Link>
        </div>
      </header>

      {/* ---------------- hero ---------------- */}
      <section className="relative overflow-hidden">
        <KolamField />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 lg:grid-cols-[1.15fr_0.85fr] lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-cream/80 py-1.5 pl-2 pr-3.5 text-[14px] font-medium text-forest/80">
              <Buti className="size-4" />
              Finalist, India Runs on Voice
            </span>
            <h1 className="display mt-5 text-[96px] font-semibold leading-[0.9] tracking-[-0.03em] sm:text-[132px]">samjha</h1>
            <div className="mt-3 text-[17px] text-forest/75">
              <span lang="hi" className="font-semibold text-rose-ink">समझा</span> means “understood”.
            </div>

            <p className="mt-9 max-w-[34rem] text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] [text-wrap:balance] sm:text-[44px]">
              A thumbprint proves you were there. <span className="haldi-swipe">Samjha proves you understood.</span>
            </p>
            <p lang="hi" className="mt-4 max-w-xl text-[20px] font-medium leading-snug text-forest/75">
              अँगूठा बताता है कि आप वहाँ थीं। समझा बताता है कि आपने समझा।
            </p>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-forest/78">
              Before a loan is signed, the borrower hears her RBI Key Facts Statement in her own language, then explains it back in her own words. Fixed rules check every answer. Only then does it go on record, and she keeps a copy.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/app" className="clay-tone clay-press flex items-center gap-2 rounded-full bg-forest px-6 py-3.5 text-[15px] font-medium text-cream">
                <Mic className="size-4" /> Try it with your voice
              </Link>
              <Link to="/demo" className="clay clay-press flex items-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-medium">
                <MonitorSmartphone className="size-4" /> Two-screen demo
              </Link>
              <a href="#how" className="clay clay-press rounded-full px-6 py-3.5 text-[15px] font-medium">
                How it works
              </a>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-2 text-[14px] text-forest/70">
              {["हिंदी", "मराठी", "தமிழ்", "English"].map((l) => (
                <span key={l} className="rounded-full bg-forest/[0.06] px-3 py-1 font-medium text-forest/80">
                  {l}
                </span>
              ))}
              <span className="ml-1">Runs in Chrome, nothing to install</span>
            </div>
          </div>

          <div className="mx-auto hidden lg:block">
            <PhoneFrame maxScale={0.74}>
              <iframe title="Samjha live app" src="#/app?embed=1" allow="microphone; autoplay" className="size-full border-0" />
            </PhoneFrame>
          </div>
        </div>
      </section>

      <ButiStrip />

      {/* ---------------- what she can say ---------------- */}
      <section>
        <div className="mx-auto max-w-6xl px-5 py-14">
          <Eyebrow hi="जैसे वो बोलती हैं" />
          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
            <h2 className="h-section max-w-2xl">She answers the way she talks.</h2>
            <p className="max-w-xs text-[15px] leading-relaxed text-forest/70">Live output of Samjha's number grammar: the same words always give the same number.</p>
          </div>
          <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SAID.map(([t, l]) => (
              <div key={t} className="card flex items-center justify-between gap-4 rounded-2xl px-5 py-4">
                <span className="text-[21px] font-medium">“{t}”</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[18px] font-semibold text-teal">
                  <ArrowRight className="size-4 opacity-60" />
                  <span className="tabular">{rupees(pickAnswer(t, l) ?? 0)}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- the problem ---------------- */}
      <section id="problem" className="mx-auto grid max-w-6xl scroll-mt-20 items-center gap-10 px-5 py-20 lg:grid-cols-2">
        <motion.div {...up}>
          <Eyebrow hi="समस्या" />
          <h2 className="h-section mt-4">Every loan comes with a Key Facts Statement. Almost nobody reads it.</h2>
          <p className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-forest/75">
            Since October 2024 the RBI requires one for every retail and MSME loan, and a fee that isn't in it can't be charged. For a first-time borrower it's one more paper, explained in one rushed sentence, then thumbprinted.
          </p>
          <dl className="mt-10 grid grid-cols-3 divide-x divide-line border-y border-line">
            {[
              ["6.4 crore", "microfinance borrowers, 95% of them women"],
              ["1", "thumbprint on a paper she can't read"],
              ["0", "proof that she understood it"],
            ].map(([n, l], i) => (
              <div key={n} className={cn("py-5", i === 0 ? "pr-4" : "px-4")}>
                <dt className="display tabular text-[40px] font-semibold leading-none tracking-tight">{n}</dt>
                <dd className="mt-2.5 text-[14px] leading-snug text-forest/72">{l}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 text-[14px] text-forest/60">Borrowers: MFIN India Microfinance Review FY26 (31 Mar 2026). Share of women: Economic Survey 2025–26.</div>
        </motion.div>
        <div>
          <FrostedFolderLookbook
            height="380px"
            background="transparent"
            tint="#839958"
            deep="#17472f"
            deeper="#0d2f1f"
            ink="#f7f4d5"
            paper="#fbf9e8"
            title="Key Facts Statement"
            subtitle={DEMO_LOAN.id}
            line={`${DEMO_LOAN.borrower.name}, ${rupees(DEMO_LOAN.amount)}`}
            footer="RBI format"
            wordmark="KFS"
            sheets={sheets}
            openLabel="Open her loan file"
            closeLabel="Close the file"
          />
        </div>
      </section>

      {/* ---------------- the five facts ---------------- */}
      <section id="facts" className="mx-auto grid max-w-6xl scroll-mt-20 gap-12 px-5 pb-24 pt-6 lg:grid-cols-[0.85fr_1.15fr]">
        <motion.div {...up}>
          <Eyebrow hi="पाँच बातें" />
          <h2 className="h-section mt-4">Five facts she says back before she signs.</h2>
          <p className="mt-6 text-[17px] leading-relaxed text-forest/75">
            What she gets, what she pays each month and in total, what paying late costs, and what paying early costs. Sakhi, the voice of Samjha, explains them in her language. Any loan works: the officer types or reads out its Key Facts Statement, and every sentence, in all eleven languages, is built from those numbers.
          </p>
          <p className="mt-4 text-[17px] leading-relaxed text-forest/75">
            We assess financial understanding, not mathematical ability or memory. An answer close to the exact amount counts as understood, and Sakhi says the exact figure back. When a sum is involved, she does the adding out loud: ₹2,000 for 15 months becomes three groups of five months, ₹10,000 each.
          </p>
        </motion.div>
        <div className="flex flex-col gap-2">
          {FACTS.map((f, i) => (
            <motion.div key={f} {...up} transition={{ ...up.transition, delay: i * 0.06 }} className="rounded-[26px] px-6 py-5" style={swatchStyle(f)}>
              <div className="text-[15px] font-semibold" style={{ color: FACT_TONE[f].sub }}>
                {FACT_EN[f][0]}
              </div>
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <span className="display tabular text-[44px] font-semibold leading-none">{headline(f, T)}</span>
                <span className="max-w-[18rem] text-[15px] leading-snug opacity-90">{FACT_EN[f][1]}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ---------------- future: dialects ---------------- */}
      <section id="dialects" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <div className="card rounded-[32px] p-8 sm:p-12">
          <motion.div {...up} className="max-w-3xl">
            <Eyebrow hi="आगे की राह" />
            <h2 className="h-section mt-4">The Future of Sakhi: Beyond Languages, Towards Dialects</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-forest/75">
              Today Sakhi speaks eleven Indian languages. But a borrower in Mysuru and one in coastal Karnataka both speak Kannada, and say their numbers differently. This is future work: none of the dialects below is supported yet.
            </p>
          </motion.div>
          <div className="mt-10 grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <motion.div {...up}>
              <h3 className="text-[19px] font-semibold tracking-[-0.01em]">Dialects we want to reach</h3>
              <ul className="mt-4 flex flex-wrap gap-2">
                {["Mysuru Kannada", "Karavali Kannada", "Ahirani", "Marwari", "Malvi", "Kumaoni (Kumaiya)", "Bundeli", "Bhojpuri", "Awadhi", "Kongu Tamil", "Telangana Telugu"].map((d) => (
                  <li key={d} className="rounded-full bg-forest/[0.06] px-3.5 py-1.5 text-[15px] font-medium">
                    {d}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[14.5px] leading-relaxed text-forest/65">Planned, not built. Each one ships only after native speakers from that region have tested it.</p>
            </motion.div>
            <motion.ol {...up} className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {[
                ["Consented samples", "Voice samples from speakers of each dialect, collected only with clear, informed consent."],
                ["Dialect datasets", "Number words, money phrases and loan vocabulary as people actually say them, region by region."],
                ["Fine-tuned recognition", "Speech recognition tuned on those datasets, so a dialect's numbers are heard right."],
                ["Pronunciation", "Sakhi's own voice adapted, so she sounds familiar rather than formal."],
                ["Code-switching", "Dialect mixed with Hindi or English mid-sentence, the way people really talk."],
                ["Regional number expressions", "Local ways of saying amounts, like counting in scores or quarter-and-half forms."],
                ["Native-speaker evaluation", "Every dialect checked by native speakers before any borrower hears it."],
                ["Privacy-protected testing", "Evaluation data kept separate, minimal and protected, never reused without consent."],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="display grid size-8 shrink-0 place-items-center rounded-full bg-forest text-[15px] font-semibold text-cream">{i + 1}</span>
                  <span>
                    <span className="block text-[17px] font-semibold">{t}</span>
                    <span className="mt-0.5 block text-[15px] leading-relaxed text-forest/72">{d}</span>
                  </span>
                </li>
              ))}
            </motion.ol>
          </div>
          <motion.p {...up} className="display mt-12 max-w-3xl text-[clamp(22px,2.4vw,30px)] font-semibold leading-snug">
            Our long-term goal is simple: borrowers should not have to change the way they speak to understand the financial decisions they make.
          </motion.p>
        </div>
      </section>

      <ButiStrip />

      {/* ---------------- how it works ---------------- */}
      <section id="how" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <Eyebrow hi="कैसे काम करता है" />
          <motion.h2 {...up} className="h-section mt-4 max-w-2xl">
            Five minutes, one phone, her own words.
          </motion.h2>
          <div className="mt-14 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-4">
            {[
              ["She's asked first", "Sakhi says why she listens, who sees the answers, and that no is fine. If she says no, she answers by tapping pictures instead."],
              ["Sakhi explains, out loud", "All five facts from her Key Facts Statement first, one at a time, each with a simple picture. She can ask for an example at any point."],
              ["She says it back", "In her own words. Close counts. Wrong? Sakhi explains it another way, with the sums done for her. A second miss, or a tap on “ask the officer”, goes to the officer in person."],
              ["On record, and hers", "All five said back: the record gets an integrity code, and she scans a QR to keep a copy that replays in her language."],
            ].map(([t, d], i) => (
              <motion.div key={t} {...up} transition={{ ...up.transition, delay: i * 0.08 }} className="border-t-2 border-forest pt-5">
                <span className="display grid size-9 place-items-center rounded-full bg-forest text-[17px] font-semibold text-cream">{i + 1}</span>
                <h3 className="mt-4 text-[22px] font-semibold tracking-[-0.01em]">{t}</h3>
                <p className="mt-2 text-[16px] leading-relaxed text-forest/75">{d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- rules decide ---------------- */}
      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="card grid gap-12 rounded-[32px] p-8 sm:p-12 lg:grid-cols-2">
          <motion.div {...up}>
            <Eyebrow hi="आवाज़ सुनती है, नियम तय करते हैं" />
            <h2 className="h-section mt-4">Nothing about her money is left to a model's opinion.</h2>
            <p className="mt-6 text-[17px] leading-relaxed text-forest/75">
              Speech becomes text, text becomes a number through a fixed grammar of Indian number words, and that number is checked against her own Key Facts Statement.
            </p>
            <ul className="mt-6 space-y-3.5 text-[16px] leading-relaxed">
              {[
                "A mic that didn't hear her never counts as her not understanding: a wrong-looking number is read back to her first.",
                "“I didn't understand” means explain again, not a wrong answer.",
                "Questions change every session, so nobody can coach her to recite.",
                "If the mic fails, or she'd rather not speak, she taps a picture instead.",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-moss/25">
                    <Check className="size-3 text-forest" strokeWidth={3} />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-7 border-t border-line pt-5 text-[14px] leading-relaxed text-forest/70">
              Where the audio goes: her answers go to Sarvam AI, an Indian speech service, through Samjha's own server, which keeps the key off the phone. Everything after the text (the numbers, right or wrong, the record) happens on the phone, by fixed rules.
            </p>
          </motion.div>
          <div className="flex flex-col justify-center gap-2.5">
            {[
              ["She says", "“अगर दो किश्त देर से दूँ तो पांच सौ रुपये लगेंगे”"],
              ["Heard", "अगर दो किश्त देर से दूँ तो पांच सौ रुपये लगेंगे"],
              ["Number grammar", "2 belongs to the question; 500 रुपये is her answer"],
              ["Checked against her KFS", "₹250 × 2 = ₹500  ✓"],
            ].map(([k, v], i) => (
              <motion.div key={k} {...up} transition={{ ...up.transition, delay: i * 0.08 }} className="rounded-2xl bg-forest/[0.045] px-5 py-4">
                <div className="text-[14px] font-semibold text-rose-ink">{k}</div>
                <div className={cn("mt-1 text-[17px]", i === 3 && "font-semibold text-teal")}>{v}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- built beyond the APIs: what runs on our code, and every fallback ---------------- */}
      <section id="depth" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <Eyebrow hi="API के आगे जो हमने बनाया" />
        <motion.h2 {...up} className="h-section mt-4 max-w-3xl">
          Speech is the only thing we rent. Everything that decides is our code.
        </motion.h2>
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <motion.div {...up} className="card rounded-3xl p-6 sm:p-8">
            <h3 className="text-[20px] font-semibold">What we built</h3>
            <ul className="mt-4 space-y-3 text-[15.5px] leading-relaxed text-forest/80">
              {[
                ["Number grammar", "Spoken Indian numbers in eleven languages, lakhs and crores, English words inside Hindi, Tamil fused forms, turned into rupees."],
                ["Fixed rules", "Every answer is checked against her own Key Facts Statement: right, close, wrong or not heard. No model decides."],
                ["Her life in rupees", "Four questions about her work turn the instalment into days of her own earnings. Her income stays on her phone."],
                ["Situations, not quizzes", "A choice of three from her life plus one number; the check ends only when every fact of her loan has been shown."],
                ["Sarathi", "\u201cCan I pay this?\u201d gets a green, amber or red from her own numbers, careful when she isn't sure."],
                ["A record both sides trust", "SHA-256 integrity code, the lender's signature, and her own copy in a QR that replays in her language."],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-moss/25">
                    <Check className="size-3 text-forest" strokeWidth={3} />
                  </span>
                  <span>
                    <b className="text-forest">{t}.</b> {d}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
          <motion.div {...up} className="card rounded-3xl p-6 sm:p-8">
            <h3 className="text-[20px] font-semibold">When something fails</h3>
            <div className="mt-4 divide-y divide-line text-[15px]">
              {[
                ["Sarvam out of credits or down", "Chrome's own speech and the phone's voice take over; the officer's panel says so."],
                ["No speech in this browser", "Firefox or Brave: she answers with pictures and the keypad."],
                ["Mic blocked, or she'd rather not speak", "Pictures. A mic that didn't hear her never counts as her not understanding."],
                ["A number misheard", "It's read back to her before it counts."],
                ["No signal at the branch", "The session waits on the phone and is sent later, in order. One the server refuses is set aside so it can't block the rest."],
                ["Someone is with her on a call", "Nothing about her loan is said. She picks a safer time."],
                ["The officer coaches her", "The officer steps away, questions change every session, and instant perfect answers are flagged."],
              ].map(([k, v]) => (
                <div key={k} className="grid gap-1 py-3 sm:grid-cols-[0.9fr_1.1fr] sm:gap-4">
                  <span className="font-semibold text-rose-ink">{k}</span>
                  <span className="text-forest/80">{v}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
        <p className="mt-5 text-[14px] text-forest/65">994 automated tests run on every change. Tried by a few women we sat with, including Devi in Tamil; no pilot with a lender yet.</p>
      </section>

      {/* ---------------- on a phone call: the simulators ---------------- */}
      <section id="calls" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <Eyebrow hi="फ़ोन पर भी" />
        <motion.h2 {...up} className="h-section mt-4 max-w-3xl">
          No smartphone? A missed call, and Sakhi calls back.
        </motion.h2>
        <p className="mt-5 max-w-3xl text-[17px] leading-relaxed text-forest/75">
          The same rules run over an ordinary phone call. Before saying anything about a loan, Sakhi asks whether she can talk alone. Try both calls by voice, typing or the keypad.
        </p>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {(
            [
              [PhoneIncoming, "/callback", "Her missed call, the call back", "It names only Samjha and asks if she's alone. Six digits from her officer link the call to her session: they work once, for ten minutes."],
              [Phone, "/call", "The reminder, two days before", "One question: how much is the instalment? Not alone? She picks a safer time and hears nothing about her loan."],
              [MonitorSmartphone, "/officer", "The officer's console", "The officer sets up the loan; her screen or her call opens it with a code. The console sees where she is, never what she says."],
            ] as const
          ).map(([Icon, to, t, d], i) => (
            <motion.div key={to} {...up} transition={{ ...up.transition, delay: i * 0.08 }}>
              <Link to={to} className="card clay-press flex h-full flex-col rounded-3xl p-6 hover:bg-cream">
                <span className="grid size-11 place-items-center rounded-full bg-forest text-cream">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 text-[20px] font-semibold tracking-[-0.01em]">{t}</h3>
                <p className="mt-2 flex-1 text-[15.5px] leading-relaxed text-forest/75">{d}</p>
                <span className="mt-4 flex items-center gap-1.5 text-[15px] font-semibold text-teal">
                  Try it <ArrowRight className="size-4" />
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
        <p className="mt-5 text-[14px] text-forest/65">Simulated: no phone call is placed yet, and no telephony provider is connected. The call rules are the same tested code a provider would run.</p>
      </section>

      {/* ---------------- who it's for, and how big ---------------- */}
      <section id="market" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <Eyebrow hi="किसके लिए, और कितना बड़ा" />
        <motion.h2 {...up} className="h-section mt-4 max-w-3xl">
          6.4 crore people borrow small loans, 95% of them women. Since October 2024, each loan must be explained.
        </motion.h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["6.4 crore", "microfinance borrowers in India: 95% women, 80% in villages", "MFIN India Microfinance Review FY26; Economic Survey 2025–26"],
            ["10.1 crore", "microfinance loan accounts", "MFIN India Microfinance Review FY26 (31 Mar 2026)"],
            ["1 Oct 2024", "every loan must come with a Key Facts Statement, explained in plain language", "RBI KFS circular, 15 Apr 2024"],
            ["₹30–90 crore", "a year, for microfinance alone: about 6 crore new loans × ₹5–15 a session", "Our estimate, not a market study"],
          ].map(([n, d, src], i) => (
            <motion.div key={n} {...up} transition={{ ...up.transition, delay: i * 0.06 }} className="card rounded-3xl p-6">
              <div className="display tabular text-[clamp(30px,3vw,42px)] font-semibold leading-none tracking-tight text-teal">{n}</div>
              <p className="mt-3 text-[15.5px] leading-snug text-forest/80">{d}</p>
              <p className="mt-3 text-[12.5px] text-forest/55">{src}</p>
            </motion.div>
          ))}
        </div>
        <p className="mt-5 max-w-3xl text-[15.5px] leading-relaxed text-forest/75">
          <b className="text-forest">Who first:</b> the loan officer at a microfinance lender, and the woman across the table who signs with a thumbprint. <b className="text-forest">Then:</b> small finance banks, gold and two-wheeler loans, and insurance, wherever a Key Facts Statement is handed to someone who can't easily read it.
        </p>
      </section>

      {/* ---------------- competitive edge ---------------- */}
      <section id="edge" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <Eyebrow hi="आवाज़ क्यों, और हम क्यों" />
        <motion.h2 {...up} className="h-section mt-4 max-w-3xl">
          Today, nothing checks that she understood.
        </motion.h2>
        <div className="card mt-10 overflow-x-auto rounded-3xl">
          <table className="w-full min-w-[640px] text-left text-[15px]">
            <thead>
              <tr className="border-b border-line text-[13.5px] text-forest/65">
                <th className="px-5 py-4 font-medium" />
                {["Paper KFS", "Officer explains", "Video recording", "Samjha"].map((h) => (
                  <th key={h} className={cn("px-4 py-4 font-semibold", h === "Samjha" && "text-teal")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[
                ["In her language", "Often not", "Sometimes", "Sometimes", "Eleven languages"],
                ["Works if she can't read", "No", "Yes", "Yes", "Voice and pictures"],
                ["Checks that she understood", "No", "No", "No", "She says all five facts back"],
                ["Proof both sides can replay", "Paper only", "No", "Who she is, not what she understood", "Her own answers, signed"],
                ["Hard to coach", "–", "No", "No", "Questions change every session"],
              ].map(([row, ...cells]) => (
                <tr key={row}>
                  <td className="px-5 py-3.5 font-semibold">{row}</td>
                  {cells.map((c, i) => (
                    <td key={i} className={cn("px-4 py-3.5 text-forest/75", i === 3 && "font-semibold text-teal")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-forest/60">Our comparison; we will check it with lenders and borrowers.</p>
        <h3 className="mt-12 text-[22px] font-semibold">Who else is near this</h3>
        <p className="mt-2 max-w-3xl text-[15.5px] leading-relaxed text-forest/75">
          Voice AI for lenders is already a busy market. From what these companies publish, they explain, sell, remind and record. None that we found asks her to say her own loan back and leaves proof of what she understood.
        </p>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {[
            {
              who: "Voice agents for lenders",
              names: "Gnani.ai, Skit.ai, Sarvam's voice agents, YuVerse",
              does: "Sales calls for loan offers, welcome calls after the loan is paid out, and collections, in many Indian languages.",
              gap: "Their pages describe explaining and confirming, not a check that she understood. They call after the decision; Samjha sits at the moment of signing.",
              links: [
                ["Gnani.ai", "https://gnani.ai/agentic-ai-for-banking"],
                ["Skit.ai", "https://skit.ai/in/"],
                ["Sarvam", "https://www.sarvam.ai/voice-agents/pre-approved-loan-offers"],
                ["YuVerse", "https://www.yuverse.ai/resources/posts/how-voice-ai-runs-welcome-and-onboarding-calls-for-personal-loans"],
              ],
            },
            {
              who: "Video KYC",
              names: "HyperVerge, Signzy, IDfy",
              does: "Prove who she is on a recorded video call. HyperVerge also offers recording the loan terms on video.",
              gap: "A recording shows the terms were said, not that she understood them, and it needs a video call and a smartphone.",
              links: [
                ["HyperVerge", "https://hyperverge.co/solutions/video-kyc"],
                ["Signzy", "https://www.signzy.com/blogs/digital-onboarding-with-video-kyc-is-the-future"],
              ],
            },
            {
              who: "Comprehension-check agents",
              names: "Digiqt and similar custom builds",
              does: "Describes an agent that explains the loan in her language, asks short questions and scores the answers. The closest idea to ours.",
              gap: "A page offering custom builds: no named customers, and its figures are marked illustrative. We found no shipped product with results.",
              links: [["Digiqt", "https://digiqt.com/ai-agent/financial-services/borrower-communication/vernacular-loan-disclosure-ai-agent-for-borrower-communication-in-financial-services/"]],
            },
            {
              who: "Financial literacy apps",
              names: "MFIN's app for microfinance clients",
              does: "General lessons about money and loans, with audio, in six languages (launched 2017).",
              gap: "Teaches loans in general, not her loan's numbers, and leaves no record for her or the lender.",
              links: [["Business Standard", "https://www.business-standard.com/article/news-ani/mfin-launches-financial-literacy-app-for-microfinance-clients-in-six-languages-117042501057_1.html"]],
            },
          ].map((c) => (
            <motion.div key={c.who} {...up} className="card rounded-3xl p-6">
              <h4 className="text-[18px] font-semibold">{c.who}</h4>
              <p className="mt-1 text-[14px] text-forest/60">{c.names}</p>
              <p className="mt-3 text-[15px] leading-relaxed text-forest/80">{c.does}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-forest/80">
                <b className="text-rose-ink">The gap:</b> {c.gap}
              </p>
              <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-forest/55">
                {c.links.map(([t, u]) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="underline decoration-forest/25 underline-offset-2 hover:text-forest">
                    {t}
                  </a>
                ))}
              </p>
            </motion.div>
          ))}
        </div>
        <p className="mt-4 max-w-3xl text-[13.5px] text-forest/60">
          From the companies' own pages, read 12 Dec 2026; their products may do more than they publish. Voice agents are also possible partners: Samjha's check could run inside their calls, and Sarvam already powers our speech.
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            ["Why voice wins", "She may not read the paper, but she can hear it and say it back. Saying it in her own words is the proof; a thumbprint can't be."],
            ["What's hard to copy", "The number grammar across eleven languages, situations from her own work, and fixed rules tested on every change. A chatbot can explain; it can't prove she understood, the same way every time."],
            ["Why lenders adopt", "It fits the moment of signing on the officer's own phone, in about five minutes, and leaves a signed record for every dispute about fees."],
          ].map(([t, d]) => (
            <motion.div key={t} {...up} className="rounded-3xl bg-forest/[0.045] p-6">
              <h3 className="text-[19px] font-semibold">{t}</h3>
              <p className="mt-2 text-[15.5px] leading-relaxed text-forest/75">{d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ---------------- for lenders ---------------- */}
      <section id="lenders" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <motion.div {...up} className="max-w-2xl">
            <Eyebrow hi="लेंडर इसे क्यों अपनाएँ" />
            <h2 className="h-section mt-4">The lender pays because it protects them. The borrower is protected as a side effect.</h2>
          </motion.div>
          <div className="mt-12 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["A record you can show", "Each Key Facts Statement explained in her language, with her consent, the time, and how each fact was understood. It supports your compliance process; it doesn't replace it."],
              ["Fewer “I was never told”", "Fee disputes are settled by a record both sides heard."],
              ["Coaching, not a race", "Which facts each officer's borrowers find hardest, so training goes where it helps. Instant, perfect answers across a branch stand out."],
              ["Any KFS, read aloud", "The officer reads the Key Facts Statement out and the form fills itself, in any of Samjha's eleven languages, from Hindi and Tamil to Bengali, Malayalam and Odia."],
              ["About five minutes", "Five facts, one phone, at the moment of signing. No new hardware, nothing to install."],
              ["Works when voice doesn't", "Brave, a blocked mic, a noisy branch, or a borrower who'd rather not speak: pictures and the officer take over."],
            ].map(([t, d], i) => (
              <motion.div key={t} {...up} transition={{ ...up.transition, delay: i * 0.05 }} className="border-t border-line py-6">
                <h3 className="flex items-center gap-2.5 text-[19px] font-semibold tracking-[-0.01em]">
                  <Buti className="size-4" color="var(--color-moss)" />
                  {t}
                </h3>
                <p className="mt-2 text-[16px] leading-relaxed text-forest/72">{d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- business model ---------------- */}
      <section id="model" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-5 pb-24">
          <motion.div {...up} className="max-w-3xl">
            <Eyebrow hi="बिज़नेस मॉडल" />
            <h2 className="h-section mt-4">The lender pays. The borrower never does.</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-forest/72">
              B2B software for NBFCs and microfinance institutions first, then small finance banks and retail lenders. The prices below are our working hypotheses for pilots, not market rates or signed deals.
            </p>
          </motion.div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["₹2–4 lakh / yr", "Branch plan", "A small lender or a few branches: the app, the dashboard, all eleven languages."],
              ["₹5–10 lakh / yr", "Network plan", "Many branches: analytics by branch and language, officer coaching, CSV audit exports."],
              ["₹5–15 / session", "Per session", "Pay as you go, for pilots and seasonal lending."],
              ["Custom", "Enterprise", "Integration with the loan system, data residency, new language and dialect packs."],
            ].map(([p, t, d]) => (
              <motion.div key={t} {...up} className="card rounded-[24px] p-5">
                <div className="display tabular text-[28px] font-semibold leading-none">{p}</div>
                <div className="mt-3 text-[17px] font-semibold">{t}</div>
                <p className="mt-1.5 text-[15px] leading-relaxed text-forest/72">{d}</p>
              </motion.div>
            ))}
          </div>
          <motion.div {...up} className="mt-8 grid gap-x-10 gap-y-4 text-[15.5px] leading-relaxed text-forest/75 md:grid-cols-3">
            <p>
              <b className="text-forest">Also paid:</b> onboarding and officer training, integrations with the lender's loan software, and extra analytics or language packages.
            </p>
            <p>
              <b className="text-forest">How we'd start:</b> a paid pilot at a few branches of one lender, compared with similar branches that don't use Samjha.
            </p>
            <p>
              <b className="text-forest">What we'd measure:</b> facts understood, recall 30 days later, complaints about charges, session time, and how often borrowers need the officer.
            </p>
          </motion.div>
        </div>
      </section>

      {/* ---------------- pilot targets ---------------- */}
      <section>
        <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-24 lg:grid-cols-[1fr_1.4fr]">
          <motion.div {...up}>
            <Eyebrow hi="लक्ष्य" />
            <h2 className="h-section mt-4">A pilot with 500 borrowers.</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-forest/72">
              A few branches of one lender use Samjha; comparable branches don't. These are the targets we'd hold ourselves to, not results yet.
            </p>
          </motion.div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["80%", "can state their instalment, late fee and total 30 days after signing", "text-teal"],
              ["½", "the complaints about charges nobody explained", "text-[#9a6a12]"],
              ["< 5 min", "per session, so branches keep using it", "text-moss"],
            ].map(([n, d, c]) => (
              <motion.div key={n} {...up} className="card rounded-[24px] p-5">
                <div className={cn("display tabular whitespace-nowrap text-[clamp(34px,3.3vw,48px)] font-semibold leading-none tracking-tight", c)}>{n}</div>
                <p className="mt-3 text-[15px] leading-relaxed text-forest/72">{d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- risks, and how we'd handle them ---------------- */}
      <section id="risks" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <Eyebrow hi="क्या गलत हो सकता है" />
        <motion.h2 {...up} className="h-section mt-4 max-w-3xl">
          What could go wrong, and what we do about it.
        </motion.h2>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {[
            ["Speech gets her wrong", "Accents, noise, a busy branch.", "A misheard answer is read back first; a mic that fails is never her failing. Pictures and the keypad always work."],
            ["Speech costs rise or the service stops", "Sarvam is a paid API; free browser speech has no guarantee.", "Chrome's own speech already takes over. Sarvam lists speech-to-text at ₹30 an hour of audio, about ₹1.5 for a session where she talks two to three minutes."],
            ["Officers game it", "Coaching her, or answering for her.", "The officer steps away; questions change every session; the lender's dashboard flags sessions where all five answers came right in under 1.5 seconds each."],
            ["Her data is misused", "Her income, her voice, a call overheard at home.", "Her income never leaves her phone; recording is off unless she says yes; a call says nothing about her loan until she's alone. DPDP consent duties apply from about May 2027, and we build to them now."],
            ["Branches won't spend the time", "Five minutes is a lot on a busy day.", "A returning borrower skips her profile; the pilot target is under five minutes, measured apart from her thinking time."],
            ["It doesn't work for real borrowers yet", "Tested on a demo loan, not in a branch.", "A 500-borrower pilot against comparable branches, with recall checked a month later. Lines in languages other than Hindi and English were machine-drafted and need native review first."],
          ].map(([t, why, fix], i) => (
            <motion.div key={t} {...up} transition={{ ...up.transition, delay: i * 0.05 }} className="card rounded-3xl p-6">
              <h3 className="text-[19px] font-semibold">{t}</h3>
              <p className="mt-1 text-[14.5px] text-forest/60">{why}</p>
              <p className="mt-3 text-[15.5px] leading-relaxed text-forest/80">
                <b className="text-teal">What we do:</b> {fix}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ---------------- get it ---------------- */}
      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="relative grid items-center gap-10 overflow-hidden rounded-[36px] bg-forest p-8 text-cream sm:p-12 lg:grid-cols-[1.4fr_0.6fr]">
          <Stamp size={200} ink="#f7f4d5" className="pointer-events-none absolute -right-10 -top-12 rotate-[-12deg] opacity-[0.12]" />
          <div className="relative">
            <h2 className="text-[44px] font-semibold leading-[1] tracking-[-0.03em] sm:text-[54px]">Hand her the phone.</h2>
            <p className="mt-4 text-[17px] text-cream/75">Installable on Android: open it in Chrome and choose “Add to Home screen”.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/app" className="clay clay-press rounded-full px-6 py-3.5 text-[15px] font-medium text-forest">
                Open the app
              </Link>
              {install ? (
                <button type="button" onClick={() => void install.prompt()} className="rounded-full px-6 py-3.5 text-[15px] font-medium ring-1 ring-cream/30 hover:bg-cream/10">
                  Install
                </button>
              ) : null}
              {sample ? (
                <a href={sample} className="rounded-full px-6 py-3.5 text-[15px] font-medium ring-1 ring-cream/30 hover:bg-cream/10">
                  See a borrower's copy
                </a>
              ) : null}
              <a href={GITHUB} target="_blank" rel="noreferrer" className="rounded-full px-6 py-3.5 text-[15px] font-medium ring-1 ring-cream/30 hover:bg-cream/10">
                Code
              </a>
            </div>
          </div>
          <div className="relative mx-auto text-center">
            <div className="rounded-3xl bg-white p-3">{qr ? <img src={qr} alt="QR code to open Samjha on a phone" className="size-40" /> : <div className="size-40" />}</div>
            <div className="mt-3 text-[14px] text-cream/75">Scan to open on a phone</div>
          </div>
        </div>
      </section>

      <ConfusedCrowdFooter
        wordmark="samjha"
        name="samjha"
        tagline="Millions walk out of a branch not knowing what they just signed. Samjha makes sure they walk out understanding it."
        columns={[
          {
            title: "Product",
            links: [
              { label: "Live app", href: "#/app" },
              { label: "A borrower's copy", href: sample || "#/" },
              { label: "How it works", href: "#how" },
            ],
          },
          {
            title: "Built for",
            links: [
              { label: "India Runs on Voice", href: "https://hackos.scaler.com/wispr/", external: true },
              { label: "Scaler × Wispr Flow", href: "https://wisprflow.ai", external: true },
              { label: "Finale, December 2026", href: "#how" },
            ],
          },
          {
            title: "Team",
            links: [
              { label: "Larping24×7", href: GITHUB, external: true },
              { label: "GitHub", href: GITHUB, external: true },
            ],
          },
        ]}
        legal={[{ label: "RBI KFS circular (Apr 2024)", href: "https://website.rbi.org.in/web/rbi/-/notifications/key-facts-statement-kfs-for-loans-advances", external: true }]}
        copyright="© 2026 Team Larping24×7. Demo data, no real borrower."
      />
    </div>
  )
}
