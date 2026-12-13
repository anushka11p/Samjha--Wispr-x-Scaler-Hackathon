# समझा · Samjha

### A thumbprint proves you were there. Samjha proves you understood.
#### अँगूठा बताता है कि आप वहाँ थीं। समझा बताता है कि आपने समझा।

**Built for _India Runs on Voice_ (Scaler × Wispr Flow), Round 2.** Team **Larping24×7**.

[![docker compose up](https://github.com/anushka11p/Samjha--Wispr-x-Scaler-Hackathon/actions/workflows/docker-compose.yml/badge.svg)](https://github.com/anushka11p/Samjha--Wispr-x-Scaler-Hackathon/actions/workflows/docker-compose.yml)

RBI mandates that the KFS be provided in a language understood by the borrower. Samjha adds a verifiable understanding check before loan acceptance, rather than treating document delivery as proof of comprehension. Before a loan is signed, the borrower hears her RBI **Key Facts Statement** read aloud in her own language, then **explains it back in her own words**. Fixed rules check every answer. Only when all five facts are understood does it go on record, and she keeps her own copy.

> **Try it:** put your Sarvam AI key in `.env` ([Run it](#run-it)), run `docker compose up`, then open **http://localhost:8080** in **Chrome** and allow the microphone. The officer screen takes any loan: type its numbers or hold the mic and read it out (*“तीस हज़ार का लोन, छह सौ फीस, बारह महीने…”*). Then answer the way people actually talk: *“ढाई सौ”*, *“two fifty”*, *“दोनशे पन्नास”*, *“இருநூற்று ஐம்பது”* all become ₹250.

### Sakhi's AI: three models, one rule
Sakhi runs on three AI services. Only the verdict, whether she understood, is fixed rules.

| Part | AI | What it does |
|---|---|---|
| Sakhi's voice | Sarvam **Bulbul v3** | Speaks every line in her language (11 languages) |
| Listening | Sarvam **Saaras v4** | Turns her speech into text, mixed Hindi-English too |
| Sakhi's brain | **Qwen 3.8 (27B) on Groq** | Answers her own questions live, from her loan's numbers ([`server/agent.mjs`](server/agent.mjs)) |

- **She can ask at any point.** While Sakhi explains or asks, a question from her ("अगर मैं दो किश्त देर से दूँ तो कुल कितना?") goes to the agent, which answers in her language in under a second (₹34,820 for that one), then the check carries on. Question words in 11 languages tell a question from an answer; **a question is never graded.**
- **The agent's limits:** rupees only, never a percentage; only her loan's facts, otherwise "ask your loan officer"; never says whether she passed; no pressure. Sums it needs are worked out by code and given to it.
- **If it's down:** the fixed answers ("Ask Sakhi" chips) take over. If Sarvam is down, the phone's own voice.
- **Why the verdict stays fixed rules:** the record is signed proof for the lender and the RBI. A model can give two verdicts for the same answer; fixed rules can't.
- Keys: `GROQ_API_KEY` (or `ANTHROPIC_API_KEY`, or Sarvam's own model as the last fallback). `GROQ_MODEL` defaults to `qwen/qwen3.8-27b`.

### Sakhi: the competition-ready update
Samjha is the product. **Sakhi** (सखी, "a trusted friend") is the voice the borrower hears. The concept is unchanged; this update makes it fairer and more honest. Our principle: **we assess financial understanding, not mathematical ability or memory.**

What is implemented and tested (`npm test`, 1,000 tests):
- **Four answer grades**, decided by fixed rules per field, never one tolerance for everything ([`src/lib/grade.ts`](src/lib/grade.ts)):
  - *exact*: what the KFS says (within half a rupee);
  - *approximate*: close enough to show understanding. For example, ₹1,500 for a ₹1,508 fee is approximate, but ₹1,200 is not. Sakhi always says the exact amount back, and approximate is stored as approximate, never as exact;
  - *incorrect*: a different amount, or one closer to something she might be confusing it with (the loan amount when asked what reaches her hand);
  - *ambiguous*: nothing clear was heard. She is asked again, and it never counts against her.
- **Assisted numeracy** ([`src/lib/numeracy.ts`](src/lib/numeracy.ts)): Sakhi does the sums out loud. ₹2,000 × 15 becomes three groups of five months, ₹10,000 each, with a small visual. The late fee is asked for one instalment and explained as repeated addition. Every step is computed from the KFS.
- **Explain all five, check, then fill only the gaps**: a wrong answer gets a different explanation (the total added up in groups) and one more question. A second miss, or her tapping **Ask the officer**, notes the fact for the officer, straight away: Sakhi doesn't tell the same thing a third time. The session is then marked as needing review and never as completed. Each round has two tries, so there is no endless loop. **Give me an example** works on every card and question, by voice too ("उदाहरण", "உதாரணம்", "ఉదాహరణ"…).
- **Meaning, not memory** ([`src/lib/meaning.ts`](src/lib/meaning.ts)): the total is not checked by asking her to repeat the number she just heard. She is asked a yes/no question about what it means: "Altogether, will you pay back more than the ₹30,000 you borrowed?" (yes) or "Altogether, will you pay back only the ₹30,000 you borrowed?" (no). The early-payoff question is a scenario ("if you pay it all back after 7 months, is there a charge?"). The fee card says once that the fee is cut first; asking for an example tells her why (the cost of setting up the loan).
- **Money, not percentages** ([`src/lib/kfs.ts`](src/lib/kfs.ts) `chargePer`): she never hears a percentage or "APR". A 2% early-payoff charge is "₹2 on every ₹100 still owed" (2.5% becomes ₹25 on every ₹1,000), on the card, in the re-explanation, in Ask Sakhi and on her copy. The loan's cost is said in rupees ("₹4,920 more than what reached your hand"); the yearly cost (APR) stays on paper, in small print on her copy, and is never read aloud.
- **Adaptive questions, honestly scoped**: if she asks to hear a card again or asks for an example while it is being explained, its question later starts with a worked example from her own loan. A wrong answer brings a different explanation, then the question again: a number question in other words, a yes/no question with the same right answer (another month on the same side of the early-payoff line), so agreeing twice can't pass. This is rule-based, not a model choosing questions.
- **Catching a "yes" without understanding, at no extra question** ([`src/lib/checks.ts`](src/lib/checks.ts)). A borrower who doesn't follow often agrees with everything. Our borrower may not follow an idea even when it is repeated, so every extra question costs her time and confidence and teaches her nothing. The checks live inside the five facts:
  - *her household's money first*: before any loan term, Sakhi asks roughly what the home earns in a month and what it already pays on other loans (both can be skipped, by voice or by tapping a picture). The instalment card then says it in her money: "₹2,860 a month is about ₹95 a day; about ₹3,140 stays for your home". If all her instalments come to more than half of household income (the RBI's limit for microfinance loans), she is told to talk to the officer before signing, and the session is flagged. Samjha never refuses a loan. **Only the level and share reach the lender's server, never her income.**
  - *one "no" among the yes-or-no questions*: of her two yes/no questions (the total, early payoff), one always has "no" for its answer, chosen at random each session, and a retry keeps that answer. Someone who agrees with everything gets that fact wrong twice, and the officer explains it in person. Her first answer to the "no" question is what the lender sees.
  - *"not sure" is a good answer*: a button and the spoken words are thanked and followed by the explanation once more, a simpler way. A second "not sure" goes to the officer, and she moves on. Never counted as wrong, never a loop.
  - *removed in this update*: a wrong statement to catch, every meaning check asked a second way, and an own-words question. Each added a question for every borrower, and each repeated an idea she had already heard. With them and the spoken APR paragraph gone, a right-first-time session in Hindi went from an estimated 5¾–7 minutes to 4–5.
  - *the officer steps away*: the handover screen asks the officer to leave earshot, and records that they said so.
  - *printed APR check*: if the officer enters the APR printed on the KFS and it differs from the loan's own numbers by a point or more, Sakhi tells her, without a number: "One thing on your paper does not match this loan: the cost written there. Ask the officer to check it before you sign."
  - The dashboard has a new block, "Is she following, or just saying yes?", and session rows show these flags.
- **Clearer consent**: why her voice is used, who can see her answers, that "no" is fine and changes nothing, her language, and a "Saving your voice / Voice not saved" label for the whole session (it used to say "Recording / Not recording", which read as the mic being off). When she answered is recorded.
- **Her copy shows her language** (a chip in her script) and only the last four characters of the loan number. It explains that the loan details live inside the link, that only the integrity code is sent to the lender to check its signature, and that anyone she shares the link with can read it.
- **"My loan at a glance"** on her QR copy: amount, fee, in hand, instalment, months, total, the loan's cost in rupees, late fee, the early-payoff rule in rupees, one play button, Ask Sakhi, and an Exact / Close / Officer will explain badge per fact. The yearly cost (APR) is in small print with a plain meaning; the play button doesn't read it.
- **Record v3**: session id, a KFS fingerprint (SHA-256), consent and its time, whether each fact was disclosed, its grade, unclear answers and whether the officer helped. **The QR copy no longer carries any transcript.** Older v2 copies still verify, and lender HMAC signing is unchanged.
- **Tracked separately**: remembering the amounts (in hand, instalment, late fee) and understanding the terms (the total, early payoff), each with first-try and final rates on the dashboard; answer grades; speech-recognition reliability (answers that couldn't be made out); and disclosure (facts shown).
- **Dashboard**:
  - completed, needing help, incomplete (stopped partway), unresolved gaps and speech-issue sessions;
  - fact by fact: first try, approximate, clarified, needs officer;
  - a per-language table with unresolved facts per language, where speech issues are labelled as the recogniser's, not the borrower's;
  - **officer coaching** instead of a leaderboard: "explain better" names each officer's hardest fact, next to the audit flags. No time, no pass rate, no first-try rate and no rank per officer: a faster session is never a better one, and handing a hard case back to explain in person never counts against anyone;
  - **where disclosure needs work, by branch**: for each branch with five sessions or more, the facts that needed a second explanation, as a share of its sessions. Smaller branches are held back. It never lists who struggled;
  - **time and effort, measured apart**: the phone sends four numbers per session (how long her profile took, how long the check took, explanations said again, answers the microphone missed), never when each clock started. The dashboard shows medians against the targets (her profile in about 60–90 seconds, the check in three minutes or less) and counts drop-offs and hand-backs apart, never folded into time;
  - **after she signs**: what she can come back to (her copy by QR, hearing her answers, Sakhi, what to explain again, the reminder call). It's hers, so the dashboard counts none of it;
  - session rows showing consent, language, disclosure, grades, unresolved facts and QR status;
  - an extended CSV, now with each session's profile and check seconds, explanations said again and microphone misses (blank when not measured). Set `DASHBOARD_KEY` on the server and the dashboard, lookup and CSV require it.
- **Reliability**:
  - interrupted sessions are sent as *incomplete*;
  - the same session id is stored once;
  - a failed send waits in the outbox and is never duplicated;
  - a record the server refuses for good (say, one that doesn't match its code) is set aside on the phone, so it can't hold up the sessions behind it, and the officer is told it won't be signed;
  - the server keeps only numbers and flags, never her words;
  - `RETENTION_DAYS=N` deletes real sessions N days after they end (sample sessions are never touched). Unset keeps everything.
- **Roadmap, not a feature**: the landing page now has "The Future of Sakhi: Beyond Languages, Towards Dialects" (Mysuru and Karavali Kannada, Ahirani, Marwari, Malvi, Kumaoni and others). **No dialect is supported yet.**

Not done, or needs people rather than code:
- The yes-or-no check and "not sure" were walked through by typing answers in the browser (Hindi), and whole sessions run in tests in all eleven languages (tap mode). They have not been tried with real borrowers, so we can't yet say how much they catch. The 40% "tight" line is our choice; the 50% line follows the RBI's microfinance rule.
- Sakhi's new lines in the ten Indian languages are machine-drafted. **They need review by native speakers** before any borrower hears them.
- The tolerances (2% for most amounts, 4% for the late fee, half the fee for money in hand, 0.5 points for APR) are our design choices. They have not been validated with borrowers.
- Session time is estimated, not measured with borrowers. For a borrower who gets every answer right the first time, a session takes about 4–5 minutes in Hindi (4:04–4:54), and 4:00–5:17 across the seven languages the Mac can voice (before this update: 5¾–7 minutes in Hindi). Sakhi speaks for about 2¾–3¼ minutes, timed with the Mac's own voices at the app's speed (not Sarvam's: the account has no credits). Each of her 10 answers (consent, two money answers and their confirmations, five facts) is assumed to take 5–10 seconds, and each of the 5 explanation cards waits 4.5 seconds. Each miss or "not sure" adds one simpler explanation and the question again.
- The 3–5 minute target never skips a disclosure. All five are always explained.
- The Tamil, Kannada and Telugu walkthrough of the new lines was done by typing answers in the browser, and the yes/no words are unit-tested. A Sarvam voice round trip could not be run: the Sarvam account returned "credits exhausted" (HTTP 402) for speaking and for listening, still the case on 9 Dec 2026. The app now treats that as "off for this session" (the officer's voice panel says so and has a "Check again" button, which speaks one line through Sarvam, so a top-up is heard at once and an empty account shows again within two seconds; checked in the Android app on an emulator) instead of retrying every 15 seconds, which would have sent her answers where they couldn't be written down and asked her to repeat them.
- Officer dictation has typed tests in all eleven languages: sentences written the way a recogniser writes them (number words, digits, and the English loan words officers use, such as EMI, late fee and percent, in each language's own script and in Latin letters). The Punjabi, Malayalam and Odia sentences are machine-drafted, and nobody has checked whether a recogniser writes exactly these forms when an officer speaks those languages.
- Her copy is protected by the link itself (the loan details sit in the URL fragment, which browsers never send to a server; only the integrity code goes to the lender) and an integrity code. There is no login or PIN.
- Whether the meaning check measures understanding better than recall is our hypothesis. It has not been tested with borrowers.
- The officer still sees her transcribed words on the phone during the hand-back (with her consent). Only the QR copy and the server dropped them.

### Business model (for the pitch; hypotheses, not market rates)
- **Who pays**: the lender. **Who uses it**: the borrower, never charged. First NBFCs and MFIs, then small finance banks and retail lenders.
- **Pricing we'd test in pilots**: ₹2–4 lakh a year for a branch plan, ₹5–10 lakh for a network, custom enterprise pricing, or ₹5–15 per session. Plus onboarding, integrations, and analytics or language packages.
- **Go to market**: a paid pilot at a few branches of one lender, compared with similar branches.
- **What we'd measure**:
  - facts understood;
  - recall after 30 days;
  - complaints about charges;
  - session time;
  - how often the officer is needed.
- Samjha produces a record that supports a lender's compliance process. It does not guarantee compliance.

### New for the finale
- **A natural Indian voice.** Samjha speaks with Sarvam AI's Bulbul voices (Priya by default, five more to choose from) and understands her answers with Sarvam's Saaras speech recognition. The key stays on Samjha's own server; every sentence is cached, so explaining the same loan again costs nothing. If the key is missing, it says "key not set"; if the account has no credits left, it says so. Either way it falls back to the phone's voice and Chrome's recogniser.
- **Tested on 72 spoken answers, not assumed.** Four Sarvam voices said 18 borrower answers in Hindi, Marathi, Tamil and English, and each went through the app's real hearing path. Three findings changed the code:
  - Sarvam is never given "hints" from her loan. Those hints would be the right answers, and in the test they made the model hear other loan figures in what she said.
  - Her words are written down as words ("अडीच हजार"), and Samjha's own number grammar reads them; Sarvam's digit conversion is only a backup. Sarvam's own digits turned Marathi "अडीच हजार" (2,500) into 25,000.
  - The grammar learned what the recogniser actually writes: Tamil joined numbers (ஐம்பதாயிரம், நாற்பத்தேழாயிரத்து), spoken forms (ரெண்டு, எழுநூற்றி), Marathi spellings (अडिशे), and "साढ़े 47,000".
  Result: 67 of 72 answers read right (was 59). The other 5 come back as no number (she's asked again) or a wrong one (she's asked "did you say…?"), so a mishearing is never marked against her. Priya became the default voice because her numbers came through clearest in all three Indian languages.
- **Records signed by the lender.** Every finished session is stored on the server and signed with the lender's secret (HMAC-SHA256). Her QR copy checks that signature: "stamped and signed by Dhara Gramin Finance". Offline sessions wait on the phone and are sent when it's back online.
- **A lender dashboard** (`/#/lender`): which fees borrowers understand least, first-try success per fact, officer coaching, a check that flags instant, perfect answers, a dispute shield (type a loan ID, see how each fact was understood) and CSV export. It opens with 36 sample sessions, clearly marked, that can be deleted in one click.
- **Rewards that don't break RBI rules.** She gets a "समझदार" badge and a ₹20 mobile recharge from the lender's customer-education budget, never linked to borrowing more. The officer gets coaching on the facts their borrowers find hardest, and the dispute shield when a complaint comes.
- **Ask Sakhi.** After the five facts she can ask out loud: what if I miss a payment, can I repay early, what does it cost in total, why was a fee taken, where do I complain. Answered only from her own loan's numbers, by fixed rules, so it can't invent terms.

### Situations from her life, and Sarathi (branch `extend/scenarios-sarathi`)
Fixed rules only: no AI model decides anything below. All of it is built and tested (`npm test`) unless it says otherwise.

- **Her life in four questions (Jeevan Chitra).** Before the five facts, Sakhi asks what work brings money home, when it comes and which months are lean, about how much in a good and a hard month, and what else she pays. Then the instalment is said in her own units, planned on her hard month because the instalment doesn't stop then: with ₹9,000 in a hard month, *"One instalment is about 10 days of your milk money."* She can skip any question, or all of them. The profile stays on her phone: it is never in the record, the payload or the server ([`profile.ts`](src/lib/profile.ts)).
- **A check of situations, not a quiz** in Hindi, Marathi, Tamil, Kannada and English (the other six languages keep the five questions). With her profile, the check becomes up to three situations from her own work: *"भैंस बीमार है, दवाई ₹800 की लगेगी। हाथ में ₹4,000 हैं। किश्त 3 दिन बाद देनी है।"* She picks one of three things to do (pay now, pay when the money comes, tell the officer early), by voice or by tapping, then gives one amount from her loan for that situation ([`scenarios.ts`](src/lib/scenarios.ts)).
  - The right choice comes from Sarathi's own rule, `decide()`, never from the generator. A "pay now" situation is always payable today, so only one tile is ever right.
  - Weighted by her life: money that comes in lumps asks most about the late fee and the grace days; a monthly wage, about the total cost.
  - A new situation after every miss. Two right in a row seal it; three at most, then the officer explains only what she missed. Facts she was never asked show as "explained", not as failed, on her copy, the officer's record and the dashboard.
  - Guessing doesn't get through: in our simulation, tapping at random sealed about 3.5% of sessions, against 9.1% for the five questions. A test runs 1,200 random sessions and keeps it under 5%.
  - Grace days and the due day are new, optional fields on the officer's form. A signed record carries them only when they're entered, so copies signed before still verify.
- **What each situation tests, and when the check can stop** ([`coverage.ts`](src/lib/coverage.ts)). Six facts from her KFS: the instalment, the late fee, the grace days (when the loan has them), telling the officer before the due date, the total, and the early-payoff charge.
  - A situation's choice tests what its light is about, and its number tests its own fact. A fact counts as shown only when a right choice comes with a right number: a right choice with a wrong number shows nothing.
  - Required for everyone: the instalment, the late fee, the grace days when the loan has them, and who to tell; the total as well on a monthly wage. Two right in a row end the check only once every required fact is shown; three situations at most; three misses on one fact go to the officer.
  - **Each card just before the situation that needs it.** She hears the facts the next situation tests right before it, and the cards no situation needed at the end, so every fact on her paper is told before the seal.
  - **The officer's recap.** At the seal, the console is told the facts required for everyone that no situation showed, to go over in person, never as failed.
  - **Where each situation came from.** Each one carries the facts it tests, the right choice, the right number and the rule that gives it, the loan values it was built from, the answers it accepts, its template version and its language's review status (Hindi and English by our team; Marathi, Tamil and Kannada machine-drafted). If the loan's terms change mid-check, she is told, the check starts again from the new terms, and nothing graded on the old ones counts.
- **Sarathi: "समझा, पैसा दे दूँ?"** After the seal she can ask, out loud or with the "पैसा दूँ?" chip, whether to pay her instalment. Sarathi asks one number at a time (money in hand, essentials until the due date, money coming and when, whether that money is sure to come, and the due date unless the officer entered it), then answers with a traffic light and one sentence ([`sarathi.ts`](src/lib/sarathi.ts), [`SarathiScreen.tsx`](src/components/app/SarathiScreen.tsx)). What she has for the due date is her cash, minus her essentials, plus only the money she is sure comes by then:
  - **Green:** after essentials, what's in hand, or what she's sure arrives by the due date, covers the instalment. *"Yes, pay it. ₹1,140 will be left after."*
  - **Amber:** short on the date, but money she's sure of comes inside the grace days her loan paper states. It never opens with "wait": *"You'll be short on the due date. The money comes in 5 days: 2 days after the due date, inside the 5 grace days on your loan paper. Pay as soon as it comes: no late fee then. If it doesn't come, tell the officer."*
  - **Red:** not enough before the grace days end, or the money isn't sure. The late fee from her KFS, and tell the officer before the date. Then *"Shall I tell the officer?"* Only her yes sends anything, and it holds the loan, her language and the reason, never her amounts.
  - **Careful, not confident.** Money she isn't sure of isn't counted, and she's told so. A loan paper with no grace days written down is never treated as a free delay: Sarathi says it can't tell whether paying after the date costs the late fee. A number that can't be right (a negative amount, a due date more than 62 days away) is asked again; with no instalment on the loan paper there is no light at all, only "ask the officer". It never tells her to pay out of her essentials.
  - **Another lender, only if she brings it up.** Sarathi never mentions other loans. If she taps "someone offering a loan?", she can say what it would take back extra, and it's shown next to her late fee as her own figure: Samjha never assumes a moneylender's rate.
  - **What she missed comes back.** A fact she got wrong in the check, needed the officer for, or asked Sakhi about after the seal is said again in every answer: one late-fee slip, and Sarathi says the late-fee rule even on a green day.
  - **What Sarathi never does:** suggest a new loan, give general credit advice, or chase payments. It explains her KFS rules and her own cash arithmetic, nothing else.
- **What to explain again, kept only with her yes.** After the seal, Sakhi asks *"Shall I remember what to explain again?"* Her yes keeps one word for each of the five facts: shown, explain again, or not asked yet. It is never a score and never a list of borrowers ([`needs.ts`](src/lib/needs.ts), [`kept.ts`](src/lib/kept.ts), [`KeepCard.tsx`](src/components/app/KeepCard.tsx)).
  - It's kept in a store apart from the lender's records ([`server/learning.mjs`](server/learning.mjs)): its own file and routes, with no name, loan or phone number. Only the key on her own phone reads, changes or deletes it; nothing lists records, and none of the lender's routes reads the store. A test checks that the dashboard's routes never show a record.
  - She can hear it, tap a fact to change its word, or delete it all, on her phone (`/#/mine`). On the officer's kiosk nothing is written to the device: she scans a code to keep it on her own phone.
  - The reminder call explains her "explain again" facts once more; the call simulator reads them from her phone.
  - **In production, this store should be run by someone other than the lender,** so that no lender can read it, even by mistake. In this demo it runs in the same server process, in its own file.
- **The officer's console and her own screen** (`/#/officer` and `/#/b/CODE`). The officer enters the KFS as before (typed or read aloud), then "Start on her screen" gives a six-character code and a QR code. Her screen is a kiosk: one big mic, pictures first, no typing, none of the officer's controls, no login, and leaving it takes two deliberate steps: hold or tap the lock (or press Enter on it), then "Leave kiosk" ([`OfficerPage.tsx`](src/pages/OfficerPage.tsx), [`KioskPage.tsx`](src/pages/KioskPage.tsx), [`server/live.mjs`](server/live.mjs)).
  - The console sees where she is, never what she said: waiting, in progress, which facts need the officer, understood. Her kiosk sends only that.
  - The officer can say "I've explained these in person", and her screen asks only those facts again. The officer can't skip a question or mark anything understood.
  - Stopping the check needs a reason typed in (10 characters or more). The dashboard shows it as a flag next to the coaching flag, with the officer's name and the reason.
  - The code lives in the server's memory only, for two hours after the last update. The finished session is still sent and signed exactly as before.
- **"क्या आप अकेली हैं?"** Right after consent, before any amount is said out loud, Sakhi asks whether she is on her own. If someone is with her, every rupee amount is spoken as "the amount on the screen", she answers by tapping, and the mic listens only when she presses it. That holds through the whole check and Sarathi; a test drives every session in five languages and finds no amount spoken ([`alone.ts`](src/lib/alone.ts)).
- **Keeping her voice is its own question (DPDP).** Recording is off until the officer turns it on: the "Keep her voice answers" switch sits on the officer's last screen, next to "Hand the phone to her" (it used to be hidden under More, so it looked as if recording didn't work). Her yes to "may I listen?" never covers keeping a recording. When the officer has recording on, Sakhi asks separately: the sound of her answers can be kept right here for the officer to play back, and it's erased when the next session starts. A no keeps nothing and changes nothing else. The clips never leave the device: they aren't in the record, the payload or the server. Her screen at the branch (the kiosk) keeps none and doesn't ask, because the officer's console can't play them. The question is in five languages; in the other six, nothing is kept ([`keep.ts`](src/lib/keep.ts)).
- **Three kinds of data, kept apart by the software** ([`domains.ts`](src/lib/domains.ts)).
  - Loan disclosure, which the lender's records hold: the KFS, what was explained, what she showed, the signed record, and audit events such as a stopped check with its reason.
  - Borrower support, which is hers: her life profile, her units, Sarathi's sums, what to explain again, what she asked Sakhi. It's never in the lender's records.
  - Counts across many sessions, every group at least five sessions big: a kind of work or a branch with fewer is held back.
  - What the phone sends the lender passes an allowlist, and the lender's server copies by name, a second allowlist. A test drives a whole session with her profile and Sarathi and finds none of her support data, and none of her amounts, in what the lender gets; not even an affordability level. None of it is an input to underwriting, pricing, collections or approval, and Samjha makes no score of her.
- **The lender's view** (`/#/lender`): situations by light and by the rule from her paper they tested, hardest first (how often she chose right, then said the amount right), minutes per borrower for each kind of check, the facts missed most, a **support queue** (never collections) with a "called her" button, and results by kind of work. Results by kind of work come from running totals: phones send her kind of work and whether the check sealed, three sessions at a time and shuffled, with no loan, no session and no time, and the server keeps two numbers per kind. A kind of work with fewer than five sessions is held back. Every new panel opens with sample data, marked as samples.

**Targets, not results:** her profile in about 60–90 seconds (a returning borrower skips it), the check in three minutes or less, the officer's recap in about 20 seconds. The phone now measures the profile and the check apart, but neither has been timed with borrowers. The dashboard's sample sessions carry made-up times (a whole visit of 4–5.6 minutes, a profile of 50–110 seconds) and are marked as samples. Samples stored by an older version are made again when the server starts; real sessions are kept.

**Needs native review:** every new Marathi, Tamil and Kannada sentence (situations, Sarathi, profile, "क्या आप अकेली हैं?", the recording question, the reminder call, the call back and "what to explain again") is machine-drafted ([`NATIVE_REVIEW_SCENARIOS`](src/lib/scenario-lines.ts), [`NATIVE_REVIEW_NEEDS`](src/lib/needs-lines.ts), [`NATIVE_REVIEW_CALLBACK`](src/phone/callback.ts)). The newest Hindi lines (Sarathi's careful answers, "what to explain again", the call back and the reminder call's opening) were drafted by us and need a native speaker's check too.

#### The dairy demo, one path (synthetic data)
The sample lender and loan, and Mohana, a dairy borrower, are made up for the demo; nothing in it is a pilot result. [`dairy-demo.test.ts`](src/app/dairy-demo.test.ts) walks it in order, against the real server:

1. Her missed call. The call back names only Samjha, asks whether she can talk alone, asks her yes, and takes the six digits her officer made (simulated at `/#/callback`).
2. Her screen opens her session with the call's key, with the grace days (5) and the due day (the 10th) the officer entered.
3. Her four questions, by voice: milk, every day, ₹15,000 in a good month and ₹9,000 in a hard one. Her monthly card then says *"एक किश्त यानी लगभग 10 दिन की दूध की कमाई"*, and never her income.
4. Situations from her loan paper, each a choice and then a number. She slips once on the late fee, then gets two right.
5. The officer's console sees that her call opened the code, then "understood", never what she said.
6. Sarathi, *"पैसा दे दूँ?"*: ₹2,000 in hand, ₹500 she must spend, ₹3,000 she's sure of in 6 days. The due date is 4 days away, so she'd be short then; the money comes 2 days after it, inside the 5 grace days her paper states. Amber: pay when it comes, no late fee.
7. With her yes she keeps what to explain again: the late fee. The reminder call before her instalment asks first whether she can talk alone; after her yes it says the late-fee rule again. With nothing kept, it doesn't.

#### A real phone call (Twilio)
For a woman without a smartphone, Sakhi calls her. On the demo page (`/#/demo`, "Call my phone, for real") a number gets a real call through **Twilio** ([`server/agent.mjs`](server/agent.mjs), [`server/callstory.mjs`](server/callstory.mjs)):
1. Sakhi explains the loan's five facts in rupees, in Sarvam's voice (8 kHz WAV, the phone line's own rate).
2. She asks each one back. Her spoken answer is read by the app's own number reader (built from [`src/lib/numbers.ts`](src/lib/numbers.ts) into `server/numbers.mjs`), and the same fixed rules grade it: months exact, rupees within 2%. A wrong answer is explained once more.
3. Her own questions go to the agent, then the same question again.
4. Then the result, and free questions until she says "बस".

The call's state travels in Twilio's links, so a server restart doesn't lose it, and a server error gives her a sorry and the question again, never Twilio's error message. Set `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY` + `TWILIO_API_SECRET` (or `TWILIO_AUTH_TOKEN`), `TWILIO_FROM`, and `PUBLIC_URL` (Render sets its own); `CALL_ALLOWED_TO` limits which numbers can be called.

**Honest status:** tested on our own phones on a **Twilio trial account** (a US number; the trial plays its own message first). The opening and explanation work reliably; on some calls the answer turn still fails on Twilio's side, and we haven't found why yet. An Indian number and that fix come before any pilot.

#### Phone mode: the full rules, simulated
Beyond the call above, the rest of the phone design (missed call and call back, the six-digit link, the reminder call) is rules and a simulator that plays both ends of the call, not connected to a telephony provider.

- **Her missed call, and Samjha's call back** ([`callback.ts`](src/phone/callback.ts), [`phone-line.mjs`](server/phone-line.mjs); simulator at `/#/callback`). A missed call asks for a call back. It isn't her yes to talk about a loan, or to be recorded.
  - The call back names only Samjha: *"नमस्ते, मैं सखी हूँ, समझा सेवा से…"* Until her session is linked, the call holds no lender, loan or amount, so it has none to say.
  - *"क्या आप अभी अकेले में पाँच मिनट बात कर सकती हैं?"* If not, she picks a safer time (in an hour, this evening or tomorrow morning) and nothing about a loan is said. The time is offered, but nothing schedules the call yet.
  - Alone, she's asked to go on and told her voice is heard only to understand her answers, and nothing is recorded. A no ends the call.
  - The officer makes them on the console, or from the app's last screen: **"Mohana will do it by phone, from home"** sends the same loan to the console, which starts her session and makes the six digits at once.
  - Then she presses the six digits her officer made on the console. Spoken digits are refused, so no one nearby hears them.
  - **The six digits are a short-lived credential, not proof of who she is.** The console makes them only before any screen has opened the session. They work once, for 10 minutes, on one call, and the call that uses them becomes the session's one screen: a screen at the branch is then refused, and if a screen opened the code first, the call is told the digits are used. A call gets three tries, and 20 misses from one address in 10 minutes stop it trying. They link her call to her officer's session; they don't prove who she is.
  - Then the same machine runs. On a real call it would go on by voice; in the simulator her screen takes over with the call's key and asks its own first questions again, consent included.
  - The console sees only that her call opened the code, then where she is, never what she says.
  - *"फ़ोन मत करना"* at any point, or 9 on a menu, ends the call. Nothing stores that against a number yet.

- **The reminder call, two days before her first instalment,** first asks whether she can talk alone, then one question: *"परसों आपकी किश्त है। कितना देना है?"* ([`reminder.ts`](src/phone/reminder.ts)).
  - It opens like the call back, naming only Samjha: *"नमस्ते, मैं सखी हूँ, समझा सेवा से। क्या आप अभी अकेले में एक मिनट बात कर सकती हैं?"* Until her yes (a 1, or a yes said aloud), nothing says she has a loan: no lender, no amount, no loan word. The tests check this in five languages, even when she has a fact to hear again.
  - Not alone (a 2, or a no): she picks a safer time, as on the call back, and the call ends with nothing about her loan said. Nothing schedules that call yet. Silence or an answer it can't place gets the question once more, then a goodbye.
  - After her yes, the call says who it's from (the lender) and that it isn't recorded, then asks.
  - She answers by voice or on the keypad (the amount, then #). Right or wrong, she hears her instalment, and nothing is held against her: the loan is already signed.
  - A fact she kept to explain again is said again: one late-fee slip she kept, and the call repeats the late-fee rule with the grace days. The simulator reads it from her phone, with her key; with nothing kept, a demo box labelled as such stands in.
  - Then *"पैसा तैयार है?"* A no, or *"पैसा नहीं है"*, asks whether to tell the officer. Only her yes sends the loan, her language and the reason to the support queue. This is Sarathi's first alert.
  - *"फ़ोन मत करना"*, or a 9 on a menu, stops these calls: withdrawing is as easy as agreeing. Before her yes, that goodbye doesn't mention a loan either.
  - The question protects what the call says, not the number it comes from: a reminder would come from the lender's `1600xx` number (below), and someone who knows that number would know who's calling.
- **When Samjha would call** ([`schedule.ts`](src/phone/schedule.ts)): the check two days before the first instalment, a reminder three days before each later one, and only from 8 am to 7 pm.
  - Two late payments, or "पैसा नहीं है" on a call, go to the support queue, never collections.
  - A heads-up a week before one of her low months, and a warning when three or more instalments fall within seven days. Both need her profile or her other loans, so they're meant to run on her phone, never on the lender's server. The rules are tested; nothing runs them yet, and her other loans' due days aren't collected.
- **The phone line is an interface** ([`adapter.ts`](src/phone/adapter.ts)): say a line, listen (her words as text, keys, silence or a hang-up), hang up. A provider would call Samjha's server once per turn; the server would turn her audio into text with Sarvam, run one step of the same pure machine, and answer with what to say. Today the only lines are the tests and the **call simulator** (`/#/call`): Samjha speaks through the computer, and you answer as her by speaking, typing or the keypad. As on a real phone, she can cut in: a tap on the mic, a key or the text box while Samjha is talking stops the voice and skips to her turn ([`turns.ts`](src/phone/turns.ts)). The home page's **On a call** section links both calls and the officer's console. Her yes on a no-money day really reaches the support queue on the dashboard.
- **The visit before the visit (designed only):** she'd get a call at home for consent, her four questions and the situation check; at the branch, the officer's step would become a 20-second recap plus only the facts that need hand-back. Not built. On a call the session would run on the server, so her profile would be held only for the length of the call and dropped at hang-up.
- **Her yes to being called isn't collected yet, on purpose:** asking "may I call you?" in a live session would promise a call that never comes. Before calls go live, the session needs that yes, and the record should carry it.

#### Phone rules we checked (10 Dec 2026)
From the sources below; not legal advice. A deployment needs the lender's compliance team to confirm each point.

- **Which number calls her.** RBI's circular of 17 January 2025 tells regulated lenders to make service and transactional calls only from the `1600xx` number series, and promotional calls from `140xx`; TRAI's direction of 19 November 2025 phases it in. A reminder is a service call, so it would come from the lender's `1600xx` number through its telecom provider, never from a 10-digit mobile number.
- **Automated calls.** TRAI's February 2025 amendment to the commercial communication rules (TCCCPR) requires a sender to tell its telecom operator in writing, in advance, that it uses auto-dialler or robo-calls and for what. A 2026 draft would move that declaration onto the DLT platform; we couldn't confirm whether it's final.
- **SMS.** Any text message (for example after a call) needs the lender's sender header and message template registered on DLT. Samjha sends no SMS.
- **Hours.** RBI bars recovery calls before 8 am and after 7 pm (2022; reported to carry into its recovery directions from 1 January 2027). A reminder isn't a recovery call, but Samjha keeps the same hours so it never feels like one.
- **Recording and consent (DPDP).** The DPDP Rules were notified in November 2025; their notice and consent duties apply 18 months later, around May 2027. Her voice is personal data. The reminder call isn't recorded: her answer is turned into text by Sarvam, as in the app, and Samjha doesn't store the audio. Sarvam's own retention terms haven't been checked; a deployment needs a data-processing agreement with it. We didn't find a separate Indian rule on recording a call; the DPDP notice and consent rules are what we built to.

Sources: [RBI circular on `1600xx` numbers](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12770) · [TRAI TCCCPR amendment, February 2025](https://trai.gov.in/sites/default/files/2025-02/Regulation_12022025.pdf) · [TRAI direction on the 1600 series, November 2025](https://www.trai.gov.in/sites/default/files/2025-11/Direction_19112025_0.pdf) · [RBI on recovery agents' calling hours](https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=54205) · [DPDP Rules 2025 (PIB)](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655)

---

## The problem

Since **1 October 2024** the RBI requires a Key Facts Statement (KFS) for every retail and MSME loan: the real annual cost, every fee, the instalment, the late-payment rules. **A fee that isn't in the KFS can't be charged.** It exists to protect the borrower.

In practice, for a first-time borrower (India has roughly 6 crore microfinance borrowers, almost all women), it's one more paper in a language she may not read, explained in one rushed sentence, then thumbprinted. The thumbprint proves she was there. Nothing proves she understood.

## What Samjha does

On the loan officer's phone, at the moment of signing:

1. **Any loan, typed or read aloud**: the officer enters her KFS (amount, fee, instalment, months, late fee, early-payoff charge and window) or holds the mic and reads it out in any of the eleven languages; the form fills itself as they speak. In-hand amount, total, cost and APR are worked out from those numbers, and every sentence Sakhi says, in all eleven languages, is built from them.
2. **She's asked first**: before Sakhi listens, she asks for consent in her language and says why her voice is used, who can see her answers, and that no is fine. If she says no, she answers every question by tapping pictures instead, and nothing of her voice is kept. Keeping a recording of her answers is a separate question, asked only when the officer has recording on; a no keeps nothing and changes nothing else. A "Saving your voice / Voice not saved" label stays on screen for the whole session.
3. **Explains, out loud**: five facts from *her* KFS, one at a time, in any of eleven Indian languages and English, each with a picture (the fee taken out of the loan, a dot per instalment, the real cost highlighted, late-fee coins, the early-payoff window).
4. **She says it back, hands-free**: after each question Sakhi listens on her own; pressing the mic turns it into push-to-talk. A right or close answer goes straight through (for a close one Sakhi says the exact amount). A wrong-looking number is read back first (*“आपने कहा ₹500, सही है?”*), so a misheard number is never marked against her.
5. **Checked by rules, not AI**: her words go through a deterministic grammar of Indian number words and are graded against the KFS as exact, approximate, incorrect or ambiguous. Wrong: a different explanation, with the sums done for her, and the question again (a yes/no question keeps its right answer, so saying "yes" twice can't pass). Two tries a round.
6. **On record, and hers**: when all five are understood, the record (the loan's numbers and KFS fingerprint, her consent and when, each fact's grade, tries, how she answered; no transcript) gets a SHA-256 integrity code and a rubber-stamp मुहर. She scans a QR code and keeps a copy that replays in her language, rebuilt from the record alone, with the code re-checked on her phone.
7. **Officer hand-back**: if a fact still isn't understood after two tries, or she asks for the officer, the officer is told exactly which one, explains it in person, and she's asked only those again. Nothing is recorded as understood until all five are said back.

### Rules it never breaks
- No listening without her yes.
- A microphone that didn't hear her is **never** counted as her not understanding. Silence gets one gentle prompt, then pictures; a blocked mic goes straight to pictures.
- *“समझ नहीं आया”* / *“I didn't understand”* means **explain again, a simpler way**, not a wrong answer. A second time, the officer explains it in person.
- Nothing is explained a third time: two misses, or two "not sure"s, go to the officer.
- She hears money, never a percentage or "APR".
- No question beyond the five facts.
- Questions are drawn fresh every session (which yes/no question has "no" for its answer, the early-payoff month, the wording), so nobody can coach her to recite answers.
- No model decides whether she understood: AI speaks, listens and answers her questions, but the verdict is fixed rules. The same words always give the same verdict.
- Close is understood, but the exact KFS figure is always what she hears and sees. An approximate answer never replaces a contractual number.
- A session with an unresolved fact is never marked completed.

## Why lenders adopt it

The strong party pays because it protects them; the borrower is protected as a side effect.
- **A record you can show**: KFS explained in a language she understands, with her consent and how each fact was understood. It supports compliance; it doesn't guarantee it.
- **Fewer “I was never told” disputes.**
- **Coaching shows up**: every answer is timed; suspiciously perfect, instant answers across a branch stand out.
- **Any KFS, read aloud**: no data entry beyond reading the statement out.
- **About five minutes**, on a phone the officer already carries.

---

## How it's built: the main architecture

```mermaid
flowchart LR
  O[Officer reads the KFS aloud] -->|dictation.ts| L[Loan terms\nkfs.ts: in hand, total, cost, APR]
  L --> X[Every sentence, 11 languages\ni18n.ts]
  K[Her consent] --> A
  A[Her voice] -->|Sarvam Saaras via Samjha's server, hi/mr/ta/en-IN| B[Her words + Sarvam's digits]
  B --> C[Number grammar\nnumbers.ts, deterministic]
  B --> D[Intents\nyes/no, again, next, didn't understand]
  C --> E{Check against her KFS\nquestions.ts}
  D --> E
  E -->|exact or close| F[Next fact]
  E -->|unclear| U[Asked again, never counted against her]
  E -->|wrong| G[Read back, explain a simpler way with the sums done, ask again]
  E -->|2 misses or 'ask the officer'| H[Officer explains in person]
  F -->|all 5| I[Integrity code + QR copy for her]
  I --> S[Signed by the lender's server\ndashboard, ₹20 reward]
```

| Piece | What it does |
|---|---|
| `src/lib/kfs.ts` | The loan as data: any KFS, its derived terms (in hand, total, cost) and the APR worked out as the internal rate of return of what she receives against what she pays, plus plain-language checks on numbers that can't be taught. |
| `src/lib/dictation.ts` | The officer reads the KFS aloud and the form fills itself. Field words (लोन, फीस, महीने, किश्त, लेट फीस, प्रतिशत, loan, fee, EMI…) are paired with the number spoken just before or after them, choosing the reading where the most fields make sense together; it also splits numbers the recogniser runs together (“छह सौ बारह महीने” is ₹600 and 12 months). |
| `src/lib/numbers.ts` | Spoken numbers in all eleven languages and Hinglish: `ढाई सौ`, `साढ़े सात सौ`, `अट्ठाईस सौ साठ`, `दोनशे पन्नास`, `இரண்டாயிரத்து எண்ணூற்று அறுபது`, `two fifty`, `₹29,400`, Devanagari digits. It also skips numbers that belong to the question (the “2” in “2 किश्त देर से”). |
| `src/lib/intent.ts` | Yes/no in eleven languages (with “I don't know” treated as unsure, not no), plus again / next / didn't understand / “Marathi में बोलिए”. |
| `src/lib/questions.ts` | Teach-back questions from her KFS, randomised per session, with picture fallbacks. |
| `src/lib/grade.ts` | The four answer grades (exact, approximate, incorrect, ambiguous) with a tolerance per field and the numbers she might confuse it with, plus the two-tries rule for handing a fact to the officer. |
| `src/lib/numeracy.ts` | Assisted numeracy: the instalments added up in groups (₹2,000 × 15 as three groups of ₹10,000) and the late fee as repeated addition, spoken in her language. |
| `src/lib/sakhi.ts` | Sakhi's own lines in all eleven languages: her introduction, "you're very close", the step-by-step sums, handing a fact to the officer, the consent details and the labels on her memory card. |
| `src/lib/i18n.ts` | Everything Sakhi says, with the five facts written as functions of the loan's numbers. |
| `src/app/machine.ts` | The session as a pure state machine, `step(state, event, env) → (state, effects)`: consent → her life → explain → ask (or situations) → correct (or read back) → re-explain → record or hand back, then Sarathi. No browser in it, so the same machine can run anywhere; `harness.ts` drives it in tests. |
| `src/app/flow.ts` | The browser's driver for the machine: speech, listening and its quiet-time rules, storage and the lender's server. |
| `src/lib/profile.ts` | Her life in four questions (kind of work, when money comes, good and hard months, other payments) and the instalment in her own units. Stays on the phone. |
| `src/lib/coverage.ts` | Which facts each situation tests, which are required for her, when the check may stop, and what the officer recaps in person. |
| `src/lib/domains.ts` | The three kinds of data kept apart: the lender's allowlist, her support fields, and the five-session floor for counts. |
| `src/lib/needs.ts` | What she'd like explained again: one word per fact, kept only with her yes. |
| `src/lib/scenarios.ts` | Situations from her life: the trouble, her money that day, the three choices and the amount asked, weighted by how her money comes. |
| `src/lib/sarathi.ts` | `decide(loan, snapshot)`: green, amber or red from her cash, essentials, money coming and the KFS grace days; the days she names (*"परसों"*, *"ஒரு வாரத்துல"*) and what she tripped on in the check. |
| `src/lib/scenario-lines.ts` | Everything the situations and Sarathi say, in Hindi, Marathi, Tamil, Kannada and English. |
| `src/lib/alone.ts` | "क्या आप अकेली हैं?" in five languages, and `quietAmounts`: every rupee amount said as "the amount on the screen" when someone is with her. |
| `server/learning.mjs` | The store apart from the lender's records for what to explain again: no name, loan or phone number; only her key opens it. |
| `server/phone-line.mjs` | The six digits for her call back: made before any screen opens the session, once, for 10 minutes, on one call, with limits on tries. |
| `server/live.mjs` | The officer's console and her kiosk, linked by a six-character code: status only for the officer, overrides with a typed reason, kept in memory for two hours. |
| `src/pages/OfficerPage.tsx`, `src/pages/KioskPage.tsx` | The officer's console (`/#/officer`) and her kiosk (`/#/b/CODE`). |
| `src/lib/keep.ts` | DPDP: keeping a recording of her voice, asked on its own, in five languages. |
| `src/phone/callback.ts` | The call back after her missed call, as a pure machine in five languages: names only Samjha, asks if she's alone, offers a safer time, asks her yes, takes the six digits. |
| `src/pages/CallbackPage.tsx` | The call back simulator (`/#/callback`). |
| `src/phone/reminder.ts` | The reminder call as a pure machine, in five languages: first whether she can talk alone (nothing about her loan before her yes, a safer time if not), then one question, the late-fee rule again if she missed it, "पैसा नहीं है" to support with her yes, "फ़ोन मत करना" to stop the calls. Designed, not production. |
| `src/phone/schedule.ts` | When Samjha would call (two days before the first instalment, three days before the rest, 8 am to 7 pm), the support rules, and the low-month and debt-trap rules meant for her phone. |
| `src/phone/adapter.ts`, `src/pages/CallPage.tsx` | The phone line as an interface, and the call simulator (`/#/call`). No provider is connected. |
| `server/index.mjs` | Samjha's own server: holds the Sarvam AI key, turns sentences into speech (Bulbul) and caches them, writes her answers down (Saaras, words and digits at once), signs finished records, and runs the lender dashboard. |
| `src/voice/cloud.ts` | The phone's side of Sarvam: plays Samjha's sentences (loading the next while one plays) and records her answer, stopping at the first pause. |
| `src/voice/speech.ts` | Samjha's voice and listening: Sarvam through the server, with sentence chunking, hands-free and push-to-talk listening, a mic meter and answer recording. Amounts are spoken as words (`उनतीस हज़ार चार सौ रुपये`). If the key is missing, the browser's own voice and recogniser take over. |
| `src/lib/record.ts` | The record (v3: session id, loan numbers and their KFS fingerprint, consent and its time, each fact's grade, disclosure, unclear answers and officer help; no transcript), its SHA-256 integrity code, and the QR copy link (the whole record travels inside the link, so her copy opens on any phone). Older v2 copies still verify. |
| `src/pages/CopyPage.tsx` | Her copy: "My loan at a glance", each fact with an Exact / Close / Officer will explain badge, play buttons, Ask Sakhi, and the integrity and lender-signature checks. |
| `src/pages/LenderPage.tsx` | The lender dashboard: completed, needing help, incomplete, unresolved facts and speech issues; fact-by-fact and per-language tables; officer coaching; the dispute shield; CSV export. |
| `src/components/app/OfficerSetup.tsx` | The officer's KFS form, live dictation and session settings (hands-free, keep her voice, faster voice). |
| `src/components/app/indian.tsx` | The rubber-stamp मुहर, the block-print buti border, the kolam lattice and the bilingual section labels. |
| `src/components/buddy/OrbBuddy.tsx` | Samjha's face: an orb in the palette's rosy brown that bobs while it talks, leans in and swells with her voice while it listens, hops for a right answer and sways gently for a wrong one. |
| `src/components/ui/frosted-folder-lookbook.tsx` | The KFS as a frosted plastic folder that opens into the five fact cards. |
| `src/components/ui/confused-crowd-footer.tsx` | The website footer: borrowers walk past looking at their phones, and each “?” turns into a “✓” as they cross the middle. |
| `src/voice/support.ts` | Knows when a browser can't hear her (Brave blocks the speech service; plain http; blocked or busy mic) so it's never counted as her being quiet. |

**Design.** A light palette with one colour per fact (dark green, moss, beige, rosy brown, midnight green): the five facts are literally the five swatches, plus haldi for "needs attention". One meaning per colour: rose is Samjha's voice and listening, moss is understood, haldi is retry or needs the officer. Paper surfaces are flat; only things you can press are soft clay. Plain Inter, Mukta and Hind Madurai for reading and for the officer's screens; rounded display type (Fredoka, Baloo for Indic scripts) only for the wordmark, the stamp and the big numbers she reads. Indian details are drawn, not decorated on: a rubber-stamp मुहर with the date when she's understood, block-print buti borders, a faint kolam lattice behind the hero, and every section labelled in Hindi as well as English.

**Sarvam AI for voice, fixed rules for right and wrong.** `server/index.mjs` (Node, no dependencies) holds the Sarvam AI key so it never reaches the phone, serves the app, caches voice audio, signs records and runs the dashboard. Sarvam speaks and listens; right or wrong is always decided on the phone, by fixed rules, never by the AI. The app is also an installable PWA. No 3D library and no WebGL: everything is CSS, SVG and spring animation, so it stays smooth on budget Android phones.

The language packs were reviewed for natural, spoken phrasing: Tamil is rewritten in everyday spoken Tamil. Only Hindi and English have been reviewed by people; Marathi and the other nine languages are machine-drafted.

## Run it

### One command (Docker)

First, the Sarvam AI key: copy `.env.example` to `.env` and paste your key (from dashboard.sarvam.ai; new accounts get free credits) after `SARVAM_API_KEY=`.

```bash
cp .env.example .env
```

Then:

```bash
docker compose up
```

To protect the dashboard, also set `DASHBOARD_KEY=` in `.env`; the dashboard then asks for that key once. Left empty, it is open (fine for the demo, which holds sample data). To delete real sessions after a while, set `RETENTION_DAYS=` (for example `90`).

It builds the app and serves it on **http://localhost:8080**; open that in **Chrome** and allow the microphone (`localhost` counts as a secure origin, so the mic works). The terminal prints the address and "Natural voice: ON" once it's up. No database to set up: sessions, signatures and the voice cache are kept in a Docker volume. Port 8080 taken? Change `"8080:8080"` in `docker-compose.yml` to, say, `"9090:8080"`.

If the key is missing or runs out, the app still starts: it shows "key not set" and uses the phone's own voice and Chrome's recogniser.

`/` is the website, `/#/app` is the officer and borrower app, `/#/copy?d=…` is her copy. A GitHub Actions check runs `docker compose up` from a fresh clone on Intel and ARM Linux on every push.

### Languages

Samjha speaks and listens in **Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam, Odia, Punjabi and English**: every language Sarvam's voice (Bulbul) can speak. That covers the borrower and the loan agent (including reading the loan paper aloud). Every language has its own number grammar, so "ಎರಡು ಸಾವಿರದ ಎಂಟುನೂರ ಅರವತ್ತು", "இரண்டாயிரத்து எண்ணூற்று அறுபது" and "രണ്ടായിരത്തി എണ്ണൂറ്റി അറുപത്" all become 2,860 by fixed rules. The grammars for the six newest languages were checked against how Sarvam's recogniser actually writes numbers: we had Sarvam speak 1 to 99 and 27 loan-sized amounts in each language and fed the audio back through its recogniser. 608 of the 628 transcripts that came back as words read correctly; the other 20 were mishearings (the recogniser wrote a different number), which Samjha handles by asking again. The Bengali, Telugu, Gujarati, Punjabi, Malayalam and Odia copy is machine-drafted and still needs a native speaker's review.

Sarvam's recogniser (Saaras) also writes down Assamese, Urdu, Nepali, Konkani, Maithili, Santali, Bodo, Dogri, Kashmiri, Sindhi, Manipuri and Sanskrit, but Samjha can't speak those back yet. Village languages such as Bhojpuri, Awadhi, Marwari, Chhattisgarhi, Haryanvi and Tulu have no voice or recogniser of their own. Speakers of most of them follow Hindi (Tulu speakers, Kannada), and the recogniser handles their accents in those languages.

### On an Android phone (the app)

For testing with borrowers, Samjha also comes as an Android app (`Samjha.apk`). It is the same app, opening straight on the officer's screen. Samjha's natural voice (Sarvam) and listening to her answers come from a Samjha server, normally the laptop running `docker compose up`. With no server, Samjha still speaks, in the phone's own Android voice, and she types her answers.

1. Start the server on the laptop (`docker compose up`) and find the laptop's address: `ipconfig getifaddr en0` on a Mac.
2. Put the phone and the laptop on the same Wi-Fi. Out in the field, turn on the phone's hotspot and join it from the laptop.
3. Copy `Samjha.apk` to the phone (USB, Google Drive or WhatsApp to yourself), open it and allow installing from that source.
4. On the app's first screen, type the laptop's address with `:8080` (e.g. `192.168.1.34:8080`) in **Samjha server** and tap **Connect**. The box goes away once it's connected, and the app remembers the address.
5. Allow the microphone the first time Sakhi listens. Turn up the phone's media volume.

If a sentence from the server takes more than 10 seconds, the phone's own voice says it instead, so she never sits in silence. If Hindi or Marathi stays silent without a server, install that language in the phone's Settings → Text-to-speech → Google → Install voice data. The server prints one line per call (no content), so `docker logs` shows whether a phone is reaching it.

Her copy's QR code opens on the public site, so any phone can scan it.

To build the APK yourself you need Android Studio (for the Android SDK and its Java). With `JAVA_HOME` set to Android Studio's Java (`/Applications/Android Studio.app/Contents/jbr/Contents/Home` on a Mac):

```bash
npm run android
```

It builds the web app, copies it into `android/` and writes `Samjha.apk` in the project folder. After `npx cap add android` on a fresh setup, `node scripts/android-icons.mjs` puts in Samjha's icon and splash screen.

### Without Docker

Requires Node 20+.

```bash
npm install
```

With the key in `.env`, start Samjha's server (port 8787), then the app in a second terminal:

```bash
npm run server
```

```bash
npm run dev
```

```bash
npm test
```

1,000 tests cover whole sessions end to end (one ends after the five facts; a borrower who says yes to everything is caught inside them; "not sure" twice goes to the officer; a second miss isn't explained a third time; no percentage or "APR" is heard in any of the eleven languages), percentages said as rupees (₹2 on every ₹100, ₹25 on every ₹1,000) in every language, the natural voice switching off when Sarvam has no credits (the officer's panel says so, and "Check again" asks Sarvam with a spoken line), the affordability levels, the printed-APR check, the server keeping no income, crores and lakhs in all eleven languages, English number words inside Indian-language answers, spoken Tamil forms (எண்ணூத்தி, அம்பது), officer dictation in all eleven languages (including Punjabi, Malayalam and Odia, and English loan words written in each script), the meaning check for the total (asked either way; a retry keeps its answer), the fee line in all eleven languages, recall and meaning reported apart, unresolved facts by language, data retention, the masked loan number, the four answer grades (₹1,500 for a ₹1,508 fee is close, ₹1,200 is not; lakhs, decimals and APR), the numeracy breakdowns, Tamil, Telugu and Kannada amounts, speech-recognition and API failures, interrupted and duplicate sessions, escalation to the officer, consent, language switching, the v3 record (no transcript, old copies still verify), the dashboard's separate counts, "Ask Sakhi" in five languages, what Sarvam's recogniser actually writes (from the 72-answer voice test), the server's record check matching the app's, the dashboard's coaching flag, and the number grammar (round-tripping 0–99 and loan amounts in Hindi and Marathi, colloquial forms, Tamil and Kannada fused numbers, what Sarvam writes for Kannada, English), the intents, browser voice support, officer dictation in all five languages (words and the digits Chrome writes), the APR and loan checks, questions built from a custom loan, and the record's QR round trip and tamper check. Newer ones cover situations from her life (two right in a row, three at most, a right choice with a wrong number showing nothing, a random tapper sealing under 5%), the coverage engine and the officer's recap, stale terms, Sarathi's lights (no amber without grace days on her paper, never paying out of essentials), what to explain again and its separate store, the lender's allowlists and the five-session floor, the live codes and their limits, the dashboard's time measured apart and never by officer, the call back and its six digits (expiry, single use, call binding, wrong codes, mic failure and withdrawal), the reminder call's privacy question (nothing of her loan before her yes, in five languages), recording off by default, outboxes that set aside what the server refuses for good while no signal still waits, cutting in on a simulated call, the AI agent's prompt, reply cleaning and limits, telling her question from her answer in several languages, stopping Samjha while her natural voice loads (not counted as Sarvam failing, and the line isn't said anyway), and the dairy demo end to end.

```bash
npm run build
```

### Fake borrowers through the real check

[`personas.test.ts`](src/app/personas.test.ts) runs 300 sessions for each of five made-up borrowers through the real session machine (Hindi, the demo loan with 5 grace days), answering by voice when the check can make them out and by the pictures it shows when it can't. Printed by `npx vitest run src/app/personas.test.ts`:

| Fake borrower | How they answer | Sealed, situations from her life | Sealed, five quick questions |
| --- | --- | --- | --- |
| Understander | the right choice and amount | 100% | 100% |
| One slip | wrong first answer, right after it's explained | 100% | 100% |
| Parrot | repeats the last words it heard; last picture | 3% | 0% |
| Guesser | a random choice and an amount it heard; random picture | 0% | 0% |
| Yes-sayer | "हाँ" to everything; first picture | 2% | 0% |

None of the three ever got an amount right by voice. They pass only on pictures, at the guessing floor, and the bounds in the test fail if a change lets more through.

**How strong the evidence is** ([`guess.ts`](src/lib/guess.ts)): every sealed record tells the lender how many people tapping at random would pass that check. That's about 1 in 29 for the situations alone, 1 in 39 with the "full ₹30,000 or a little less?" question after them, and about 1 in 10 for the five quick questions. The 1 in 39 and the 1 in 10 are each checked against 3,000 random tappers run through the real machine; the 1 in 29 is the same formula without the last question (a loan with no fee). The record also says how many of her right answers she said in her own words. She never hears this; it is for the lender.

**The limit:** these are clean typed words, not village speech, accents or a noisy branch, and not real borrowers. Coaching can't be caught by the check itself; the dashboard flags sessions where every answer came instantly. Whether a sealed check predicts repayment is a pilot question.

## Honest limits
- Her answers go to Sarvam AI (an Indian company) to become text, through Samjha's server; it works in any browser with a microphone. If the key is missing, Samjha falls back to Chrome's recogniser, which sends audio to Google, and Brave blocks it; there the app switches to pictures and typing.
- Records are signed with one lender secret on Samjha's server. A real deployment would keep that key in the lender's own key vault and sign per branch.
- The ₹20 recharge is shown as a code; paying it out needs a recharge partner, which the prototype doesn't have.
- The voice test used Sarvam's own voices as the speakers: clean audio, no village noise, no real borrowers. Each answer is sent to Sarvam twice (words and digits), which doubles a small cost: Sarvam lists speech-to-text at ₹0.49 a minute, and a whole session is under a minute of her talking.
- If the key is missing, voice quality depends on the phone's installed voices; with no Marathi voice installed, Samjha reads Marathi with a Hindi voice (same script).
- Officer dictation has typed tests in all eleven languages; outside Hindi and English the test sentences are machine-drafted and need a native speaker's check.
- Demo data only: a sample lender and borrower, not a real loan. The demo is a fixed-rate small business loan, because RBI rules bar prepayment penalties on microfinance and floating-rate loans to individuals, and the demo shows an early-payoff charge.
- The record proves what she said back. It doesn't prove understanding on its own; the teach-back does that.
- Pilot numbers on the website (80%, half the complaints, under 5 minutes) are targets, not results.
- Situations and Sarathi have been tested with typed and tapped answers and the simulated voice path, not with real borrowers or real phones in the field. The new Marathi, Tamil and Kannada lines are machine-drafted.
- Sarathi's answer is only as good as the numbers she gives it, and it can't know about money she doesn't mention.
- The console and kiosk have been tried in one browser with two tabs, not on two real devices in a branch.
  - A code opens one screen only and closes in 15 minutes if no screen opens it; 20 wrong codes from one address in 10 minutes stop it trying. Behind a proxy, set `TRUST_PROXY=1` so the server sees each caller's own address.
  - If the server restarts, open codes are lost. If her screen is reloaded, her session starts again.
  - Her screen needs one tap to begin, because browsers don't play sound before a tap.
- "क्या आप अकेली हैं?" is asked in the five languages that have its lines; the other six don't ask it yet.
- The recording question is in five languages too. In the other six, no recording is kept at all.
- Phone mode is designed, not production: no provider, no real call, no webhook on the server. The reminder call and the call back were tried only in the simulators, with typed and keypad answers; the browser pane blocks the microphone, so spoken answers weren't tried there. The call back's six digits went to the real server, but not over a phone line.
- Not built for phone mode: a telephony provider, checks of the phone rules with a lender's compliance team, real call delivery, the check itself by voice over a call, and scheduling the safer time she picks.
- "Two late payments" needs the lender's repayment data, which Samjha doesn't have; the rule is written and tested, but nothing feeds it.

## Built by voice
Built with Wispr Flow and Claude Code. Grok and ChatGPT reviewed the UX and the Tamil and Marathi copy.
