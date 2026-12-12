/*
  Everything Samjha says, in Hindi, Marathi, Tamil, Kannada and English
  (Bengali, Telugu, Gujarati, Punjabi, Malayalam and Odia live in i18n-more.ts).
  The five facts are written as functions of the loan's own numbers, so any Key Facts
  Statement the officer enters (or dictates) is explained in the same words.
  Amounts are written as ₹29,400 here; speech.ts turns them into words for the voice.
*/
import { firstNameOf, type FactId, type Terms } from "./kfs"
import type { Lang } from "./numbers"
import { rupees as r } from "./utils"
import { bn, te, gu, pa, ml, or } from "./i18n-more"

export type QParams = { n?: number; month?: number }

export type FactText = {
  title: string
  sub: string
  explain: string
  ask: (p: QParams) => string[]
  re: (p: QParams) => string
}

export type Pack = {
  native: string
  bcp: string
  font: "deva" | "tamil" | "kannada" | "bengali" | "telugu" | "gujarati" | "gurmukhi" | "malayalam" | "odia" | "latin"
  name: (n: string) => string
  ui: {
    start: string
    startHint: string
    next: string
    again: string
    hold: string
    listening: string
    speakAfter: string
    release: string
    yes: string
    no: string
    yourTurn: string
    explainTitle: string
    understood: string
    understoodSub: string
    copy: string
    hearAnswers: string
    giveOfficer: string
    pictures: string
    youSaid: string
    typeHere: string
    yourCopyTitle: string
    verified: string
    listen: string
    yourAnswer: string
    help: string
    voiceOff: string
    consentTitle: string
    consentBody: (keepAudio: boolean) => string
  }
  v: {
    loan: string
    fee: string
    inHand: string
    perMonth: string
    months: string
    got: string
    payBack: string
    extra: string
    perLate: string
    before: (w: number) => string
    after: (w: number) => string
    /** the early-payoff charge on the picture, in rupees: ₹2 on every ₹100 */
    charge: (amount: number, per: number) => string
    noCharge: string
    anyTime: string
    month: string
  }
  say: {
    intro: (name: string) => string
    hint: string
    consent: (keepAudio: boolean) => string
    consentNo: string
    /** hands-free, push-to-talk, or pictures only (she said no to voice) */
    teachIntro: (mode: "hands" | "hold" | "tap") => string
    confirm: (amount: number) => string
    correct: string[]
    wrong: string
    louder: string
    noSpeech: string
    waiting: string
    yesNoOnly: string
    sayAgain: string
    pictures: string
    tapInstead: string
    needsOfficer: string
    handback: string
    allDone: (name: string) => string
    copyIntro: string
    retryIntro: string
  }
  facts: (t: Terms) => Record<FactId, FactText>
}

const hi: Pack = {
  native: "हिंदी",
  bcp: "hi-IN",
  font: "deva",
  name: (n) => n + " जी",
  ui: {
    start: "शुरू करें",
    startHint: "दबाइए, मैं बोलकर समझाऊँगी",
    next: "आगे",
    again: "फिर से",
    hold: "दबाकर रखें और बोलें",
    listening: "सुन रही हूँ…",
    speakAfter: "मेरे बाद बोलिए",
    release: "बोलकर छोड़ दें",
    yes: "हाँ",
    no: "नहीं",
    yourTurn: "अब आपकी बारी",
    explainTitle: "आपके लोन की 5 बातें",
    understood: "आपने अपना लोन समझ लिया",
    understoodSub: "पाँचों बातें, आपकी अपनी आवाज़ में",
    copy: "अपनी कॉपी लें",
    hearAnswers: "अपनी आवाज़ सुनें",
    giveOfficer: "फ़ोन अधिकारी जी को दीजिए",
    pictures: "सही तस्वीर छूइए",
    youSaid: "आपने कहा",
    typeHere: "यहाँ लिखें (टेस्ट के लिए)",
    yourCopyTitle: "आपका लोन, आपकी आवाज़",
    verified: "कोड मेल खाता है",
    listen: "सुनिए",
    yourAnswer: "आपका जवाब",
    help: "शिकायत या मदद",
    voiceOff: "यहाँ आवाज़ नहीं सुनी जा सकती",
    consentTitle: "क्या मैं आपकी आवाज़ सुनूँ?",
    consentBody: (keep) => "सिर्फ़ यह जाँचने के लिए कि आपने लोन समझा।" + (keep ? " आपके जवाब लोन के रिकॉर्ड में रहेंगे।" : ""),
  },
  v: {
    loan: "लोन",
    fee: "फीस",
    inHand: "हाथ में",
    perMonth: "हर महीने",
    months: "महीने",
    got: "हाथ में आया",
    payBack: "कुल लौटाना",
    extra: "ज़्यादा",
    perLate: "हर देर वाली किश्त पर",
    before: (w) => `${w} महीने से पहले`,
    after: (w) => `${w} महीने के बाद`,
    charge: (a, per) => `हर ${r(per)} पर ${r(a)}`,
    noCharge: "कोई charge नहीं",
    anyTime: "कभी भी",
    month: "महीना",
  },
  say: {
    intro: (n) =>
      `नमस्ते ${n}! मैं सखी हूँ। मैं आपके लोन की 5 ज़रूरी बातें बोलकर बताऊँगी। फिर आप अपने शब्दों में मुझे बताइएगा। कोई जल्दी नहीं है।`,
    hint: "दोबारा सुनना हो तो 'फिर से' बोलिए। आगे जाने के लिए 'आगे' बोलिए या बटन दबाइए।",
    consent: (keep) =>
      `शुरू करने से पहले: मैं आपकी आवाज़ सिर्फ़ यह जाँचने के लिए सुनूँगी कि आपने लोन समझा।${keep ? " आपके जवाब लोन के रिकॉर्ड में रखे जाएँगे।" : ""} क्या यह ठीक है? हाँ या नहीं बोलिए।`,
    consentNo: "कोई बात नहीं। आप तस्वीरें छूकर जवाब दे सकती हैं।",
    teachIntro: (mode) =>
      mode === "hands"
        ? "बहुत बढ़िया! अब आपकी बारी। मैं 5 सवाल पूछूँगी। हर सवाल के बाद मैं सुनूँगी, आप बस अपने शब्दों में बोलिए।"
        : mode === "hold"
          ? "बहुत बढ़िया! अब आपकी बारी। मैं 5 सवाल पूछूँगी। बटन दबाकर रखिए और अपने शब्दों में जवाब दीजिए।"
          : "बहुत बढ़िया! अब आपकी बारी। मैं 5 सवाल पूछूँगी। हर सवाल के लिए सही तस्वीर छूइए।",
    confirm: (a) => `आपने कहा ${r(a)}। सही है?`,
    correct: ["बिल्कुल सही!", "शाबाश! एकदम सही।", "सही जवाब!"],
    wrong: "कोई बात नहीं। एक बार फिर समझाती हूँ।",
    louder: "मुझे ठीक से सुनाई नहीं दिया। थोड़ा ज़ोर से बोलिए, फ़ोन पास लाइए।",
    noSpeech: "मैं सुन रही हूँ। जब तैयार हों, बटन दबाकर बोलिए।",
    waiting: "मैं सुन रही हूँ। आराम से बोलिए।",
    yesNoOnly: "बस 'हाँ' या 'नहीं' बोलिए।",
    sayAgain: "ठीक है, फिर से बोलिए।",
    pictures: "कोई बात नहीं, आवाज़ में दिक्कत है। इनमें से सही तस्वीर छूइए।",
    tapInstead: "कोई बात नहीं। इनमें से सही तस्वीर छूइए।",
    needsOfficer: "यह बात अधिकारी जी आपको खुद समझाएँगे।",
    handback: "अब फ़ोन अधिकारी जी को दीजिए।",
    allDone: (n) =>
      `बहुत बढ़िया, ${n}! आपने अपने लोन की पाँचों बातें समझ लीं। आपके जवाब रिकॉर्ड में हैं, और आपकी कॉपी आपके फ़ोन पर रहेगी।`,
    copyIntro: "यह आपका लोन है। आपने इसे समझा है। जब चाहें, फिर से सुन सकती हैं।",
    retryIntro: "चलिए, ये बातें एक बार फिर देखते हैं।",
  },
  facts: (t) => {
    const W = t.foreclosure.withinMonths
    const P = t.foreclosure.pct
    const C = t.charge
    return {
      inHand:
        t.processingFee > 0
          ? {
              title: "हाथ में कितना",
              sub: `${r(t.amount)} लोन − ${r(t.processingFee)} फीस`,
              explain: `आपका लोन ${r(t.amount)} का है। इसमें से ${r(t.processingFee)} फीस पहले ही कट जाएगी। इसलिए आपके हाथ में ${r(t.inHand)} आएँगे।`,
              ask: () => ["लोन मिलने पर आपके हाथ में कितने रुपये आएँगे?", "फीस कटने के बाद आपको कितना पैसा मिलेगा?"],
              re: () =>
                `ध्यान से सुनिए। लोन ${r(t.amount)} का है, पर ${r(t.processingFee)} फीस पहले कट जाती है। ${r(t.amount)} में से ${r(t.processingFee)} गए, तो हाथ में ${r(t.inHand)}।`,
            }
          : {
              title: "हाथ में कितना",
              sub: "कोई फीस नहीं कटेगी",
              explain: `आपका लोन ${r(t.amount)} का है। इसमें से कोई फीस नहीं कटेगी, इसलिए पूरे ${r(t.inHand)} आपके हाथ में आएँगे।`,
              ask: () => ["लोन मिलने पर आपके हाथ में कितने रुपये आएँगे?", "लोन मिलने पर आपको कुल कितना पैसा मिलेगा?"],
              re: () => `ध्यान से सुनिए। लोन ${r(t.amount)} का है और कोई फीस नहीं कटती। तो हाथ में पूरे ${r(t.inHand)}।`,
            },
      monthly: {
        title: "हर महीने की किश्त",
        sub: `${t.months} महीने तक`,
        explain: `आपको हर महीने ${r(t.emi)} की किश्त देनी होगी। ऐसे ${t.months} महीने तक।`,
        ask: () => ["हर महीने आपको कितनी किश्त देनी है?", "एक महीने की किश्त कितने रुपये की है?"],
        re: () => `ध्यान से सुनिए। हर महीने एक किश्त, ${r(t.emi)} की। ${t.months} महीने तक, हर महीने यही रकम।`,
      },
      total: {
        title: "कुल कितना लौटाना",
        sub: `हाथ में आए पैसे से ${r(t.cost)} ज़्यादा`,
        explain: `${t.months} महीनों में आप कुल ${r(t.total)} वापस देंगी। यानी हाथ में आए पैसे से ${r(t.cost)} ज़्यादा। यही इस लोन का असली खर्च है।`,
        ask: () => [`पूरे ${t.months} महीनों में आप कुल कितने रुपये वापस देंगी?`, "सब किश्तें मिलाकर कुल कितना लौटाना है?"],
        re: () => `ध्यान से सुनिए। हर महीने ${r(t.emi)}, ${t.months} महीने तक। सब जोड़ें तो ${r(t.total)}।`,
      },
      lateFee: {
        title: "देर से देने पर",
        sub: "हर देर वाली किश्त पर",
        explain: `अगर कोई किश्त देर से दी, तो हर देर वाली किश्त पर ${r(t.lateFee)} extra लगेंगे।`,
        ask: ({ n = 2 }) => [`अगर आप ${n} किश्त देर से दें, तो कितने रुपये extra लगेंगे?`, `मान लीजिए ${n} किश्त देर से ${n > 1 ? "गईं" : "गई"}। कुल कितना जुर्माना लगेगा?`],
        re: ({ n = 2 }) => `ध्यान से सुनिए। हर देर वाली किश्त पर ${r(t.lateFee)}।` + (n > 1 ? ` ${n} किश्त देर से, मतलब ${n} बार ${r(t.lateFee)}, यानी ${r(t.lateFee * n)}।` : ""),
      },
      earlyPayoff:
        P > 0
          ? {
              title: "जल्दी चुकाने पर",
              sub: `${W} महीने के बाद कोई charge नहीं`,
              explain: `अगर आप पूरा लोन जल्दी चुकाना चाहें: पहले ${W} ${W === 1 ? "महीने" : "महीनों"} में चुकाया, तो बचे हुए हर ${r(C.per)} पर ${r(C.amount)} charge लगेगा। ${W} महीने के बाद चुकाया, तो कोई charge नहीं।`,
              ask: ({ month = 4 }) => [`अगर आप ${month} महीने बाद पूरा लोन चुका दें, तो क्या कोई charge लगेगा? हाँ या नहीं बोलिए।`],
              re: ({ month = 4 }) =>
                `ध्यान से सुनिए। ${W} महीने से पहले चुकाया, तो बचे हुए हर ${r(C.per)} पर ${r(C.amount)} charge। ${W} महीने के बाद, कोई charge नहीं। ${month} महीने, ${W} से ${month < W ? "पहले" : "बाद"} है, इसलिए charge ${month < W ? "लगेगा" : "नहीं लगेगा"}।`,
            }
          : {
              title: "जल्दी चुकाने पर",
              sub: "कभी भी, कोई charge नहीं",
              explain: "आप जब चाहें पूरा लोन जल्दी चुका सकती हैं। इसके लिए कोई charge नहीं लगेगा।",
              ask: ({ month = 4 }) => [`अगर आप ${month} महीने बाद पूरा लोन चुका दें, तो क्या कोई charge लगेगा? हाँ या नहीं बोलिए।`],
              re: ({ month = 4 }) => `ध्यान से सुनिए। जल्दी चुकाने पर कभी कोई charge नहीं लगता। ${month} महीने बाद भी नहीं।`,
            },
    }
  },
}

const mr: Pack = {
  native: "मराठी",
  bcp: "mr-IN",
  font: "deva",
  name: (n) => n + "ताई",
  ui: {
    start: "सुरू करा",
    startHint: "दाबा, मी बोलून समजावून सांगते",
    next: "पुढे",
    again: "पुन्हा",
    hold: "दाबून ठेवा आणि बोला",
    listening: "ऐकते आहे…",
    speakAfter: "माझ्यानंतर बोला",
    release: "बोलून सोडा",
    yes: "हो",
    no: "नाही",
    yourTurn: "आता तुमची पाळी",
    explainTitle: "तुमच्या कर्जाच्या 5 गोष्टी",
    understood: "तुम्हाला तुमच्या कर्जाच्या सगळ्या महत्त्वाच्या गोष्टी समजल्या",
    understoodSub: "पाचही गोष्टी, तुमच्याच आवाजात",
    copy: "तुमची प्रत घ्या",
    hearAnswers: "तुमचा आवाज ऐका",
    giveOfficer: "फोन अधिकाऱ्यांना द्या",
    pictures: "बरोबर चित्र दाबा",
    youSaid: "तुम्ही म्हणालात",
    typeHere: "इथे लिहा (चाचणीसाठी)",
    yourCopyTitle: "तुमचे कर्ज, तुमचा आवाज",
    verified: "कोड जुळतो",
    listen: "ऐका",
    yourAnswer: "तुमचे उत्तर",
    help: "तक्रार किंवा मदत",
    voiceOff: "इथे आवाज ऐकू येत नाही",
    consentTitle: "मी तुमचा आवाज ऐकू का?",
    consentBody: (keep) => "फक्त तुम्हाला कर्ज समजले आहे का, हे तपासण्यासाठी." + (keep ? " तुमची उत्तरे कर्जाच्या नोंदीत राहतील." : ""),
  },
  v: {
    loan: "कर्ज",
    fee: "फी",
    inHand: "हातात",
    perMonth: "दर महिन्याला",
    months: "महिने",
    got: "हातात आले",
    payBack: "एकूण परतफेड",
    extra: "जास्त",
    perLate: "प्रत्येक उशिराच्या हप्त्यावर",
    before: (w) => `${w} महिन्यांच्या आधी`,
    after: (w) => `${w} महिन्यांनंतर`,
    charge: (a, per) => `प्रत्येक ${r(per)} वर ${r(a)}`,
    noCharge: "शुल्क नाही",
    anyTime: "कधीही",
    month: "महिना",
  },
  say: {
    intro: (n) =>
      `नमस्कार ${n}! मी सखी. मी तुमच्या कर्जाच्या 5 महत्त्वाच्या गोष्टी बोलून सांगते. मग तुम्ही तुमच्या शब्दांत मला सांगा. घाई नाही.`,
    hint: "पुन्हा ऐकायचे असेल तर 'पुन्हा' म्हणा. पुढे जाण्यासाठी 'पुढे' म्हणा किंवा बटण दाबा.",
    consent: (keep) =>
      `सुरू करण्याआधी: तुम्हाला कर्ज समजले आहे का, हे तपासण्यासाठीच मी तुमचा आवाज ऐकेन.${keep ? " तुमची उत्तरे कर्जाच्या नोंदीत ठेवली जातील." : ""} चालेल का? हो किंवा नाही सांगा.`,
    consentNo: "काही हरकत नाही. तुम्ही चित्रे दाबून उत्तर देऊ शकता.",
    teachIntro: (mode) =>
      mode === "hands"
        ? "छान! आता तुमची पाळी. मी 5 प्रश्न विचारते. प्रत्येक प्रश्नानंतर मी ऐकेन, तुम्ही फक्त तुमच्या शब्दांत बोला."
        : mode === "hold"
          ? "छान! आता तुमची पाळी. मी 5 प्रश्न विचारते. बटण दाबून ठेवा आणि तुमच्या शब्दांत उत्तर द्या."
          : "छान! आता तुमची पाळी. मी 5 प्रश्न विचारते. प्रत्येक प्रश्नासाठी बरोबर चित्र दाबा.",
    confirm: (a) => `तुम्ही ${r(a)} म्हणालात. बरोबर आहे का?`,
    correct: ["अगदी बरोबर!", "शाब्बास! एकदम बरोबर.", "बरोबर उत्तर!"],
    wrong: "काही हरकत नाही. पुन्हा एकदा समजावून सांगते.",
    louder: "मला नीट ऐकू आले नाही. थोडं मोठ्याने बोला आणि फोन जवळ धरा.",
    noSpeech: "मी ऐकते आहे. तयार असाल तेव्हा बटण दाबून बोला.",
    waiting: "मी ऐकते आहे. सावकाश बोला.",
    yesNoOnly: "फक्त 'हो' किंवा 'नाही' म्हणा.",
    sayAgain: "ठीक आहे, पुन्हा सांगा.",
    pictures: "काही हरकत नाही. तुमचा आवाज नीट ऐकू येत नाही. यातलं बरोबर चित्र निवडा.",
    tapInstead: "काही हरकत नाही. यातलं बरोबर चित्र दाबा.",
    needsOfficer: "ही गोष्ट कर्ज देणारे अधिकारी तुम्हाला स्वतः समजावून सांगतील.",
    handback: "आता फोन अधिकाऱ्यांना द्या.",
    allDone: (n) =>
      `खूप छान, ${n}! तुम्ही तुमच्या कर्जाच्या पाचही गोष्टी समजून घेतल्या. तुमची उत्तरं नोंदीत आहेत. त्याची प्रत तुमच्या फोनवर राहील.`,
    copyIntro: "हे तुमचे कर्ज आहे. तुम्ही ते समजून घेतले आहे. हवे तेव्हा पुन्हा ऐकू शकता.",
    retryIntro: "चला, या गोष्टी पुन्हा एकदा पाहू.",
  },
  facts: (t) => {
    const W = t.foreclosure.withinMonths
    const P = t.foreclosure.pct
    const C = t.charge
    return {
      inHand:
        t.processingFee > 0
          ? {
              title: "हातात किती",
              sub: `${r(t.amount)} कर्ज − ${r(t.processingFee)} फी`,
              explain: `तुम्ही ${r(t.amount)} कर्ज घेत आहात. त्यातून ${r(t.processingFee)} फी आधीच कापली जाईल. त्यामुळे तुमच्या हातात ${r(t.inHand)} येतील.`,
              ask: () => ["कर्ज मिळाल्यावर तुमच्या हातात किती रुपये येतील?", "फी कापल्यानंतर तुम्हाला किती पैसे मिळतील?"],
              re: () =>
                `नीट ऐका. कर्ज ${r(t.amount)} चे आहे, पण ${r(t.processingFee)} फी आधी कापली जाते. ${r(t.amount)} मधून ${r(t.processingFee)} गेले, तर हातात ${r(t.inHand)}.`,
            }
          : {
              title: "हातात किती",
              sub: "कोणतीही फी नाही",
              explain: `तुम्ही ${r(t.amount)} कर्ज घेत आहात. यातून कोणतीही फी कापली जाणार नाही, त्यामुळे पूर्ण ${r(t.inHand)} तुमच्या हातात येतील.`,
              ask: () => ["कर्ज मिळाल्यावर तुमच्या हातात किती रुपये येतील?", "कर्ज मिळाल्यावर तुम्हाला एकूण किती पैसे मिळतील?"],
              re: () => `नीट ऐका. कर्ज ${r(t.amount)} चे आहे आणि कोणतीही फी कापली जात नाही. म्हणून हातात पूर्ण ${r(t.inHand)}.`,
            },
      monthly: {
        title: "दर महिन्याचा हप्ता",
        sub: `${t.months} महिने`,
        explain: `तुम्हाला दर महिन्याला ${r(t.emi)} चा हप्ता भरावा लागेल. असे ${t.months} महिने.`,
        ask: () => ["दर महिन्याला तुम्हाला किती हप्ता भरायचा आहे?", "एका महिन्याचा हप्ता किती रुपयांचा आहे?"],
        re: () => `नीट ऐका. दर महिन्याला एक हप्ता, ${r(t.emi)} चा. ${t.months} महिने, दर महिन्याला हीच रक्कम.`,
      },
      total: {
        title: "एकूण परतफेड",
        sub: `हातात आलेल्यापेक्षा ${r(t.cost)} जास्त`,
        explain: `${t.months} महिन्यांत तुम्ही एकूण ${r(t.total)} परत कराल. म्हणजे हातात आलेल्या पैशांपेक्षा ${r(t.cost)} जास्त. हाच या कर्जाचा खरा खर्च आहे.`,
        ask: () => [`पूर्ण ${t.months} महिन्यांत तुम्ही एकूण किती रुपये परत कराल?`, "सगळे हप्ते मिळून एकूण किती परत करायचे आहेत?"],
        re: () => `नीट ऐका. दर महिन्याला ${r(t.emi)}, ${t.months} महिने. सगळे मिळून ${r(t.total)}.`,
      },
      lateFee: {
        title: "उशिरा भरल्यास",
        sub: "प्रत्येक उशिराच्या हप्त्यावर",
        explain: `एखादा हप्ता उशिरा भरला, तर त्या प्रत्येक हप्त्यासाठी ${r(t.lateFee)} जास्त द्यावे लागतील.`,
        ask: ({ n = 2 }) => [
          n === 1 ? "तुम्ही 1 हप्ता उशिरा भरला, तर किती रुपये जास्त द्यावे लागतील?" : `तुम्ही ${n} हप्ते उशिरा भरले, तर किती रुपये जास्त द्यावे लागतील?`,
        ],
        re: ({ n = 2 }) => `नीट ऐका. प्रत्येक उशिराच्या हप्त्यासाठी ${r(t.lateFee)}.` + (n > 1 ? ` ${n} हप्ते उशिरा, म्हणजे ${n} वेळा ${r(t.lateFee)}, म्हणजे ${r(t.lateFee * n)}.` : ""),
      },
      earlyPayoff:
        P > 0
          ? {
              title: "लवकर फेडल्यास",
              sub: `${W} महिन्यांनंतर शुल्क नाही`,
              explain: `पूर्ण कर्ज लवकर फेडायचे असेल, तर पहिल्या ${W} महिन्यांच्या आत फेडल्यास उरलेल्या प्रत्येक ${r(C.per)} वर ${r(C.amount)} शुल्क लागेल. पण ${W} महिन्यांनंतर कोणतेही शुल्क लागणार नाही.`,
              ask: ({ month = 4 }) => [`तुम्ही ${month} महिन्यांनी पूर्ण कर्ज फेडले, तर काही शुल्क भरावे लागेल का? हो किंवा नाही सांगा.`],
              re: ({ month = 4 }) =>
                `नीट ऐका. ${W} महिन्यांच्या आधी फेडले तर उरलेल्या प्रत्येक ${r(C.per)} वर ${r(C.amount)} शुल्क. ${W} महिन्यांनंतर, शुल्क नाही. ${month} महिने हे ${W} च्या ${month < W ? "आधी" : "नंतर"} आहेत, म्हणून शुल्क ${month < W ? "लागेल" : "लागणार नाही"}.`,
            }
          : {
              title: "लवकर फेडल्यास",
              sub: "कधीही, शुल्क नाही",
              explain: "तुम्ही हवे तेव्हा पूर्ण कर्ज लवकर फेडू शकता. त्यासाठी कोणतेही शुल्क लागणार नाही.",
              ask: ({ month = 4 }) => [`तुम्ही ${month} महिन्यांनी पूर्ण कर्ज फेडले, तर काही शुल्क भरावे लागेल का? हो किंवा नाही सांगा.`],
              re: ({ month = 4 }) => `नीट ऐका. लवकर फेडल्यास कधीच शुल्क लागत नाही. ${month} महिन्यांनी सुद्धा नाही.`,
            },
    }
  },
}

const ta: Pack = {
  native: "தமிழ்",
  bcp: "ta-IN",
  font: "tamil",
  name: (n) => n,
  ui: {
    start: "தொடங்குங்கள்",
    startHint: "அழுத்துங்கள், நான் பேசி விளக்குகிறேன்",
    next: "அடுத்து",
    again: "மறுபடியும்",
    hold: "அழுத்தி பிடிச்சு பேசுங்க",
    listening: "கேட்கிறேன்…",
    speakAfter: "நான் முடிச்சதும் சொல்லுங்க",
    release: "பேசிவிட்டு விடுங்கள்",
    yes: "ஆம்",
    no: "இல்லை",
    yourTurn: "இப்போது உங்கள் முறை",
    explainTitle: "உங்கள் கடனின் 5 விஷயங்கள்",
    understood: "உங்க கடனை புரிஞ்சுக்கிட்டீங்க",
    understoodSub: "ஐந்தும், உங்கள் சொந்தக் குரலில்",
    copy: "உங்கள் நகலைப் பெறுங்கள்",
    hearAnswers: "உங்கள் குரலைக் கேளுங்கள்",
    giveOfficer: "போனை அதிகாரியிடம் கொடுங்கள்",
    pictures: "சரியான படத்தைத் தொடுங்கள்",
    youSaid: "நீங்கள் சொன்னது",
    typeHere: "இங்கே எழுதுங்கள் (சோதனைக்கு)",
    yourCopyTitle: "உங்கள் கடன், உங்கள் குரல்",
    verified: "குறியீடு பொருந்துகிறது",
    listen: "கேளுங்கள்",
    yourAnswer: "உங்கள் பதில்",
    help: "புகார் அல்லது உதவி",
    voiceOff: "இங்கே குரல் கேட்காது",
    consentTitle: "உங்க குரலை நான் கேட்கலாமா?",
    consentBody: (keep) => "நீங்க கடனை புரிஞ்சுக்கிட்டீங்களான்னு பார்க்க மட்டும்." + (keep ? " உங்க பதில்கள் கடன் பதிவுல இருக்கும்." : ""),
  },
  v: {
    loan: "கடன்",
    fee: "கட்டணம்",
    inHand: "கையில்",
    perMonth: "மாதம்தோறும்",
    months: "மாதங்கள்",
    got: "கையில் கிடைத்தது",
    payBack: "மொத்தம் திருப்பி",
    extra: "அதிகம்",
    perLate: "ஒவ்வொரு தாமதத் தவணைக்கும்",
    before: (w) => `${w} மாதத்திற்கு முன்`,
    after: (w) => `${w} மாதத்திற்குப் பின்`,
    charge: (a, per) => `ஒவ்வொரு ${r(per)}-க்கும் ${r(a)}`,
    noCharge: "கட்டணம் இல்லை",
    anyTime: "எப்போதும்",
    month: "மாதம்",
  },
  say: {
    intro: (n) =>
      `வணக்கம் ${n}! நான் சகி. உங்க கடனோட 5 முக்கியமான விஷயங்களை பேசி சொல்லுறேன். அப்புறம் உங்க சொந்த வார்த்தைல எனக்கு சொல்லுங்க. அவசரம் இல்ல.`,
    hint: "மறுபடி கேட்கணும்னா 'மறுபடி'ன்னு சொல்லுங்க. அடுத்ததுக்கு 'அடுத்து'ன்னு சொல்லுங்க இல்லனா பொத்தான அழுத்துங்க.",
    consent: (keep) =>
      `ஆரம்பிக்கிறதுக்கு முன்னாடி: நீங்க கடனை புரிஞ்சுக்கிட்டீங்களான்னு பார்க்க மட்டும் தான் உங்க குரலை கேட்பேன்.${keep ? " உங்க பதில்கள் கடன் பதிவுல வைக்கப்படும்." : ""} சரியா? 'ஆமா' இல்லனா 'இல்ல'ன்னு சொல்லுங்க.`,
    consentNo: "பரவாயில்லை. படங்களை தொட்டு பதில் சொல்லலாம்.",
    teachIntro: (mode) =>
      mode === "hands"
        ? "சூப்பர்! இப்போ உங்க முறை. நான் 5 கேள்வி கேக்கிறேன். ஒவ்வொரு கேள்விக்கும் அப்புறம் நான் கேட்பேன், நீங்க உங்க வார்த்தைல சொல்லுங்க."
        : mode === "hold"
          ? "சூப்பர்! இப்போ உங்க முறை. நான் 5 கேள்வி கேக்கிறேன். பொத்தான அழுத்தி பிடிச்சு உங்க வார்த்தைல பதில் சொல்லுங்க."
          : "சூப்பர்! இப்போ உங்க முறை. நான் 5 கேள்வி கேக்கிறேன். ஒவ்வொரு கேள்விக்கும் சரியான படத்த தொடுங்க.",
    confirm: (a) => `நீங்க ${r(a)}ன்னு சொன்னீங்க. சரியா?`,
    correct: ["ரொம்ப சரி!", "சபாஷ்! சரியான பதில்.", "சரி!"],
    wrong: "பரவாயில்லை. இன்னொரு தடவை சொல்லுறேன்.",
    louder: "எனக்கு சரியா கேக்கல. கொஞ்சம் சத்தமா பேசுங்க, போனை அருகில் வையுங்க.",
    noSpeech: "நான் கேட்டுக்கிட்டு இருக்கேன். தயாரானதும் பொத்தான அழுத்தி பேசுங்க.",
    waiting: "நான் கேட்டுக்கிட்டு இருக்கேன். நிதானமா சொல்லுங்க.",
    yesNoOnly: "'ஆமா' இல்லனா 'இல்ல'ன்னு மட்டும் சொல்லுங்க.",
    sayAgain: "சரி, மறுபடி சொல்லுங்க.",
    pictures: "பரவாயில்லை, ஒலியில பிரச்சனை. இதுல சரியான படத்த தொடுங்க.",
    tapInstead: "பரவாயில்லை. இதுல சரியான படத்த தொடுங்க.",
    needsOfficer: "இத அதிகாரி உங்களுக்கு நேரா விளக்குவார்.",
    handback: "இப்போ போனை அதிகாரிகிட்ட கொடுங்க.",
    allDone: (n) =>
      `ரொம்ப சூப்பர், ${n}! உங்க கடனோட அஞ்சு விஷயங்களையும் புரிஞ்சுக்கிட்டீங்க. உங்க பதில்கள் பதிவுல இருக்கு, உங்க நகல் உங்க போன்ல இருக்கும்.`,
    copyIntro: "இது உங்க கடன். நீங்க இத புரிஞ்சுக்கிட்டீங்க. எப்போ வேணும்னாலும் மறுபடி கேக்கலாம்.",
    retryIntro: "வாங்க, இதை இன்னொரு தடவை பார்க்கலாம்.",
  },
  facts: (t) => {
    const W = t.foreclosure.withinMonths
    const P = t.foreclosure.pct
    const C = t.charge
    return {
      inHand:
        t.processingFee > 0
          ? {
              title: "கையில் எவ்வளவு",
              sub: `${r(t.amount)} கடன் − ${r(t.processingFee)} கட்டணம்`,
              explain: `உங்க கடன் ${r(t.amount)}. இதுல ${r(t.processingFee)} கட்டணம் முதல்லே பிடிக்கும். அதனால உங்க கையில ${r(t.inHand)} கிடைக்கும்.`,
              ask: () => ["கடன் கிடைச்சதும் உங்க கையில எவ்வளவு ரூபாய் கிடைக்கும்?", "கட்டணம் பிடிச்ச அப்புறம் உங்களுக்கு எவ்வளவு பணம் கிடைக்கும்?"],
              re: () => `கவனமா கேளுங்க. கடன் ${r(t.amount)}, ஆனா ${r(t.processingFee)} கட்டணம் முதல்லே பிடிக்கும். அதனால கையில ${r(t.inHand)}.`,
            }
          : {
              title: "கையில் எவ்வளவு",
              sub: "கட்டணம் எதுவும் இல்லை",
              explain: `உங்க கடன் ${r(t.amount)}. இதுல எந்த கட்டணமும் பிடிக்காது, அதனால முழு ${r(t.inHand)} உங்க கையில கிடைக்கும்.`,
              ask: () => ["கடன் கிடைச்சதும் உங்க கையில எவ்வளவு ரூபாய் கிடைக்கும்?", "கடன் கிடைச்சதும் மொத்தம் எவ்வளவு பணம் கிடைக்கும்?"],
              re: () => `கவனமா கேளுங்க. கடன் ${r(t.amount)}, கட்டணம் எதுவும் பிடிக்காது. அதனால கையில முழு ${r(t.inHand)}.`,
            },
      monthly: {
        title: "மாசத் தவணை",
        sub: `${t.months} மாசம்`,
        explain: `ஒவ்வொரு மாசமும் ${r(t.emi)} தவணை கட்டணும். இப்படி ${t.months} மாசம்.`,
        ask: () => ["ஒவ்வொரு மாசமும் எவ்வளவு தவணை கட்டணும்?", "ஒரு மாச தவணை எத்தனை ரூபாய்?"],
        re: () => `கவனமா கேளுங்க. ஒவ்வொரு மாசமும் ஒரு தவணை, ${r(t.emi)}. ${t.months} மாசமும் இதே தொகை.`,
      },
      total: {
        title: "மொத்தம் திருப்பி கட்டுவது",
        sub: `கையில கிடைச்சத விட ${r(t.cost)} அதிகம்`,
        explain: `${t.months} மாசத்துல மொத்தம் ${r(t.total)} திருப்பி கட்டுவீங்க. அதாவது கையில கிடைச்சத விட ${r(t.cost)} அதிகம். இதுதான் இந்த கடனோட உண்மையான செலவு.`,
        ask: () => [`${t.months} மாசத்துல மொத்தம் எவ்வளவு ரூபாய் திருப்பி கட்டுவீங்க?`, "எல்லா தவணையும் சேர்த்து மொத்தம் எவ்வளவு?"],
        re: () => `கவனமா கேளுங்க. மாசம் ${r(t.emi)}, ${t.months} மாசம். எல்லாம் சேர்த்தா ${r(t.total)}.`,
      },
      lateFee: {
        title: "தாமதமானா",
        sub: "ஒவ்வொரு தாமத தவணைக்கும்",
        explain: `ஒரு தவணை தாமதமானா, ஒவ்வொரு தாமத தவணைக்கும் ${r(t.lateFee)} கூடுதலா கட்டணும்.`,
        ask: ({ n = 2 }) => [n === 1 ? "ஒரு தவணை தாமதமானா, எவ்வளவு ரூபாய் கூடுதலா கட்டணும்?" : `${n} தவணை தாமதமானா, எவ்வளவு ரூபாய் கூடுதலா கட்டணும்?`],
        re: ({ n = 2 }) => `கவனமா கேளுங்க. ஒவ்வொரு தாமத தவணைக்கும் ${r(t.lateFee)}.` + (n > 1 ? ` ${n} தவணை தாமதம்னா, ${n} தடவை ${r(t.lateFee)}, அதாவது ${r(t.lateFee * n)}.` : ""),
      },
      earlyPayoff:
        P > 0
          ? {
              title: "முன்னாடியே அடைச்சா",
              sub: `${W} மாசத்துக்கு அப்புறம் கட்டணம் இல்ல`,
              explain: `கடனை முழுசா முன்னாடியே அடைக்கணும்னா: முதல் ${W} மாசத்துக்குள்ள அடைச்சா மீதி தொகையில ஒவ்வொரு ${r(C.per)}-க்கும் ${r(C.amount)} கட்டணம். ${W} மாசத்துக்கு அப்புறம் கட்டணம் இல்ல.`,
              ask: ({ month = 4 }) => [`${month} மாசத்துக்கு அப்புறம் முழு கடனையும் அடைச்சா, ஏதாவது கட்டணம் உண்டா? 'ஆமா' இல்லனா 'இல்ல'ன்னு சொல்லுங்க.`],
              re: ({ month = 4 }) =>
                `கவனமா கேளுங்க. ${W} மாசத்துக்கு முன்னாடி அடைச்சா மீதியில ஒவ்வொரு ${r(C.per)}-க்கும் ${r(C.amount)} கட்டணம். ${W} மாசத்துக்கு அப்புறம் கட்டணம் இல்ல. ${month} மாசம் ${W}-க்கு ${month < W ? "முன்னாடி" : "அப்புறம்"}, அதனால கட்டணம் ${month < W ? "உண்டு" : "இல்ல"}.`,
            }
          : {
              title: "முன்னாடியே அடைச்சா",
              sub: "எப்போ வேணும்னாலும், கட்டணம் இல்ல",
              explain: "எப்போ வேணும்னாலும் கடனை முழுசா முன்னாடியே அடைக்கலாம். அதுக்கு எந்த கட்டணமும் இல்ல.",
              ask: ({ month = 4 }) => [`${month} மாசத்துக்கு அப்புறம் முழு கடனையும் அடைச்சா, ஏதாவது கட்டணம் உண்டா? 'ஆமா' இல்லனா 'இல்ல'ன்னு சொல்லுங்க.`],
              re: ({ month = 4 }) => `கவனமா கேளுங்க. முன்னாடியே அடைச்சா எப்பவுமே கட்டணம் இல்ல. ${month} மாசத்துக்கு அப்புறமும் இல்ல.`,
            },
    }
  },
}

const kn: Pack = {
  native: "ಕನ್ನಡ",
  bcp: "kn-IN",
  font: "kannada",
  name: (n) => n,
  ui: {
    start: "ಶುರು ಮಾಡಿ",
    startHint: "ಒತ್ತಿ, ನಾನು ಮಾತಾಡಿ ವಿವರಿಸುತ್ತೇನೆ",
    next: "ಮುಂದೆ",
    again: "ಮತ್ತೊಮ್ಮೆ",
    hold: "ಒತ್ತಿ ಹಿಡಿದು ಮಾತಾಡಿ",
    listening: "ಕೇಳುತ್ತಿದ್ದೇನೆ…",
    speakAfter: "ನಾನು ಮುಗಿಸಿದ ಮೇಲೆ ಹೇಳಿ",
    release: "ಮಾತಾಡಿ, ನಂತರ ಬಿಡಿ",
    yes: "ಹೌದು",
    no: "ಇಲ್ಲ",
    yourTurn: "ಈಗ ನಿಮ್ಮ ಸರದಿ",
    explainTitle: "ನಿಮ್ಮ ಸಾಲದ 5 ವಿಷಯಗಳು",
    understood: "ನಿಮ್ಮ ಸಾಲ ನಿಮಗೆ ಅರ್ಥವಾಯಿತು",
    understoodSub: "ಐದೂ, ನಿಮ್ಮದೇ ಧ್ವನಿಯಲ್ಲಿ",
    copy: "ನಿಮ್ಮ ಪ್ರತಿ ಪಡೆಯಿರಿ",
    hearAnswers: "ನಿಮ್ಮ ಧ್ವನಿ ಕೇಳಿ",
    giveOfficer: "ಫೋನ್ ಅಧಿಕಾರಿಗೆ ಕೊಡಿ",
    pictures: "ಸರಿಯಾದ ಚಿತ್ರ ಮುಟ್ಟಿ",
    youSaid: "ನೀವು ಹೇಳಿದ್ದು",
    typeHere: "ಇಲ್ಲಿ ಬರೆಯಿರಿ (ಪರೀಕ್ಷೆಗೆ)",
    yourCopyTitle: "ನಿಮ್ಮ ಸಾಲ, ನಿಮ್ಮ ಧ್ವನಿ",
    verified: "ಕೋಡ್ ಹೊಂದುತ್ತದೆ",
    listen: "ಕೇಳಿ",
    yourAnswer: "ನಿಮ್ಮ ಉತ್ತರ",
    help: "ದೂರು ಅಥವಾ ಸಹಾಯ",
    voiceOff: "ಇಲ್ಲಿ ಧ್ವನಿ ಕೇಳಿಸುವುದಿಲ್ಲ",
    consentTitle: "ನಾನು ನಿಮ್ಮ ಧ್ವನಿ ಕೇಳಬಹುದಾ?",
    consentBody: (keep) => "ನಿಮಗೆ ಸಾಲ ಅರ್ಥವಾಗಿದೆಯಾ ಅಂತ ನೋಡೋಕೆ ಮಾತ್ರ." + (keep ? " ನಿಮ್ಮ ಉತ್ತರಗಳು ಸಾಲದ ದಾಖಲೆಯಲ್ಲಿ ಇರುತ್ತವೆ." : ""),
  },
  v: {
    loan: "ಸಾಲ",
    fee: "ಶುಲ್ಕ",
    inHand: "ಕೈಗೆ",
    perMonth: "ಪ್ರತಿ ತಿಂಗಳು",
    months: "ತಿಂಗಳು",
    got: "ಕೈಗೆ ಸಿಕ್ಕಿದ್ದು",
    payBack: "ಒಟ್ಟು ವಾಪಸ್",
    extra: "ಹೆಚ್ಚು",
    perLate: "ಪ್ರತಿ ತಡವಾದ ಕಂತಿಗೆ",
    before: (w) => `${w} ತಿಂಗಳ ಮೊದಲು`,
    after: (w) => `${w} ತಿಂಗಳ ನಂತರ`,
    charge: (a, per) => `ಪ್ರತಿ ${r(per)}ಗೆ ${r(a)}`,
    noCharge: "ಶುಲ್ಕ ಇಲ್ಲ",
    anyTime: "ಯಾವಾಗ ಬೇಕಾದರೂ",
    month: "ತಿಂಗಳು",
  },
  say: {
    intro: (n) =>
      `ನಮಸ್ಕಾರ ${n}! ನಾನು ಸಖಿ. ನಿಮ್ಮ ಸಾಲದ 5 ಮುಖ್ಯ ವಿಷಯಗಳನ್ನು ಮಾತಾಡಿ ಹೇಳುತ್ತೇನೆ. ಆಮೇಲೆ ನಿಮ್ಮದೇ ಮಾತಿನಲ್ಲಿ ನನಗೆ ಹೇಳಿ. ಅವಸರ ಇಲ್ಲ.`,
    hint: "ಮತ್ತೆ ಕೇಳಬೇಕಾದರೆ 'ಮತ್ತೊಮ್ಮೆ' ಅನ್ನಿ. ಮುಂದಿನದಕ್ಕೆ 'ಮುಂದೆ' ಅನ್ನಿ, ಅಥವಾ ಬಟನ್ ಒತ್ತಿ.",
    consent: (keep) =>
      `ಶುರು ಮಾಡುವ ಮೊದಲು: ನಿಮಗೆ ಸಾಲ ಅರ್ಥವಾಗಿದೆಯಾ ಅಂತ ನೋಡೋಕೆ ಮಾತ್ರ ನಿಮ್ಮ ಧ್ವನಿ ಕೇಳುತ್ತೇನೆ.${keep ? " ನಿಮ್ಮ ಉತ್ತರಗಳನ್ನು ಸಾಲದ ದಾಖಲೆಯಲ್ಲಿ ಇಡಲಾಗುತ್ತದೆ." : ""} ಸರಿನಾ? 'ಹೌದು' ಅಥವಾ 'ಇಲ್ಲ' ಅನ್ನಿ.`,
    consentNo: "ಪರವಾಗಿಲ್ಲ. ಚಿತ್ರಗಳನ್ನು ಮುಟ್ಟಿ ಉತ್ತರ ಕೊಡಬಹುದು.",
    teachIntro: (mode) =>
      mode === "hands"
        ? "ಸೂಪರ್! ಈಗ ನಿಮ್ಮ ಸರದಿ. ನಾನು 5 ಪ್ರಶ್ನೆ ಕೇಳುತ್ತೇನೆ. ಪ್ರತಿ ಪ್ರಶ್ನೆಯ ನಂತರ ನಾನು ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತೇನೆ, ನೀವು ನಿಮ್ಮದೇ ಮಾತಿನಲ್ಲಿ ಹೇಳಿ."
        : mode === "hold"
          ? "ಸೂಪರ್! ಈಗ ನಿಮ್ಮ ಸರದಿ. ನಾನು 5 ಪ್ರಶ್ನೆ ಕೇಳುತ್ತೇನೆ. ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ನಿಮ್ಮದೇ ಮಾತಿನಲ್ಲಿ ಉತ್ತರ ಹೇಳಿ."
          : "ಸೂಪರ್! ಈಗ ನಿಮ್ಮ ಸರದಿ. ನಾನು 5 ಪ್ರಶ್ನೆ ಕೇಳುತ್ತೇನೆ. ಪ್ರತಿ ಪ್ರಶ್ನೆಗೆ ಸರಿಯಾದ ಚಿತ್ರ ಮುಟ್ಟಿ.",
    confirm: (a) => `ನೀವು ${r(a)} ಅಂತ ಹೇಳಿದಿರಿ. ಸರಿನಾ?`,
    correct: ["ತುಂಬಾ ಸರಿ!", "ಶಭಾಷ್! ಸರಿಯಾದ ಉತ್ತರ.", "ಸರಿ!"],
    wrong: "ಪರವಾಗಿಲ್ಲ. ಇನ್ನೊಮ್ಮೆ ಹೇಳುತ್ತೇನೆ.",
    louder: "ನನಗೆ ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಜೋರಾಗಿ ಮಾತಾಡಿ, ಫೋನ್ ಹತ್ತಿರ ಇಟ್ಟುಕೊಳ್ಳಿ.",
    noSpeech: "ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ತಯಾರಾದಾಗ ಬಟನ್ ಒತ್ತಿ ಮಾತಾಡಿ.",
    waiting: "ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ನಿಧಾನವಾಗಿ ಹೇಳಿ.",
    yesNoOnly: "'ಹೌದು' ಅಥವಾ 'ಇಲ್ಲ' ಅಂತ ಮಾತ್ರ ಹೇಳಿ.",
    sayAgain: "ಸರಿ, ಮತ್ತೆ ಹೇಳಿ.",
    pictures: "ಪರವಾಗಿಲ್ಲ, ಧ್ವನಿಯಲ್ಲಿ ತೊಂದರೆ ಇದೆ. ಇಲ್ಲಿ ಸರಿಯಾದ ಚಿತ್ರ ಮುಟ್ಟಿ.",
    tapInstead: "ಪರವಾಗಿಲ್ಲ. ಇಲ್ಲಿ ಸರಿಯಾದ ಚಿತ್ರ ಮುಟ್ಟಿ.",
    needsOfficer: "ಇದನ್ನು ಅಧಿಕಾರಿಗಳು ನಿಮಗೆ ನೇರವಾಗಿ ವಿವರಿಸುತ್ತಾರೆ.",
    handback: "ಈಗ ಫೋನ್ ಅಧಿಕಾರಿಗೆ ಕೊಡಿ.",
    allDone: (n) =>
      `ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ, ${n}! ನಿಮ್ಮ ಸಾಲದ ಐದೂ ವಿಷಯಗಳು ನಿಮಗೆ ಅರ್ಥವಾಗಿವೆ. ನಿಮ್ಮ ಉತ್ತರಗಳು ದಾಖಲೆಯಲ್ಲಿವೆ, ನಿಮ್ಮ ಪ್ರತಿ ನಿಮ್ಮ ಫೋನಿನಲ್ಲಿ ಇರುತ್ತದೆ.`,
    copyIntro: "ಇದು ನಿಮ್ಮ ಸಾಲ. ಇದು ನಿಮಗೆ ಅರ್ಥವಾಗಿದೆ. ಯಾವಾಗ ಬೇಕಾದರೂ ಮತ್ತೆ ಕೇಳಬಹುದು.",
    retryIntro: "ಬನ್ನಿ, ಇದನ್ನು ಇನ್ನೊಮ್ಮೆ ನೋಡೋಣ.",
  },
  facts: (t) => {
    const W = t.foreclosure.withinMonths
    const P = t.foreclosure.pct
    const C = t.charge
    return {
      inHand:
        t.processingFee > 0
          ? {
              title: "ಕೈಗೆ ಎಷ್ಟು",
              sub: `${r(t.amount)} ಸಾಲ − ${r(t.processingFee)} ಶುಲ್ಕ`,
              explain: `ನಿಮ್ಮ ಸಾಲ ${r(t.amount)}. ಇದರಲ್ಲಿ ${r(t.processingFee)} ಶುಲ್ಕ ಮೊದಲೇ ಕಡಿತವಾಗುತ್ತದೆ. ಹಾಗಾಗಿ ನಿಮ್ಮ ಕೈಗೆ ${r(t.inHand)} ಸಿಗುತ್ತದೆ.`,
              ask: () => ["ಸಾಲ ಸಿಕ್ಕಾಗ ನಿಮ್ಮ ಕೈಗೆ ಎಷ್ಟು ರೂಪಾಯಿ ಸಿಗುತ್ತದೆ?", "ಶುಲ್ಕ ಕಡಿತವಾದ ಮೇಲೆ ನಿಮಗೆ ಎಷ್ಟು ಹಣ ಸಿಗುತ್ತದೆ?"],
              re: () => `ಗಮನವಿಟ್ಟು ಕೇಳಿ. ಸಾಲ ${r(t.amount)}, ಆದರೆ ${r(t.processingFee)} ಶುಲ್ಕ ಮೊದಲೇ ಕಡಿತವಾಗುತ್ತದೆ. ಹಾಗಾಗಿ ಕೈಗೆ ${r(t.inHand)}.`,
            }
          : {
              title: "ಕೈಗೆ ಎಷ್ಟು",
              sub: "ಯಾವ ಶುಲ್ಕವೂ ಇಲ್ಲ",
              explain: `ನಿಮ್ಮ ಸಾಲ ${r(t.amount)}. ಇದರಲ್ಲಿ ಯಾವ ಶುಲ್ಕವೂ ಕಡಿತವಾಗುವುದಿಲ್ಲ, ಹಾಗಾಗಿ ಪೂರ್ತಿ ${r(t.inHand)} ನಿಮ್ಮ ಕೈಗೆ ಸಿಗುತ್ತದೆ.`,
              ask: () => ["ಸಾಲ ಸಿಕ್ಕಾಗ ನಿಮ್ಮ ಕೈಗೆ ಎಷ್ಟು ರೂಪಾಯಿ ಸಿಗುತ್ತದೆ?", "ಸಾಲ ಸಿಕ್ಕಾಗ ಒಟ್ಟು ಎಷ್ಟು ಹಣ ಸಿಗುತ್ತದೆ?"],
              re: () => `ಗಮನವಿಟ್ಟು ಕೇಳಿ. ಸಾಲ ${r(t.amount)}, ಯಾವ ಶುಲ್ಕವೂ ಕಡಿತವಾಗುವುದಿಲ್ಲ. ಹಾಗಾಗಿ ಕೈಗೆ ಪೂರ್ತಿ ${r(t.inHand)}.`,
            },
      monthly: {
        title: "ತಿಂಗಳ ಕಂತು",
        sub: `${t.months} ತಿಂಗಳು`,
        explain: `ಪ್ರತಿ ತಿಂಗಳು ${r(t.emi)} ಕಂತು ಕಟ್ಟಬೇಕು. ಹೀಗೆ ${t.months} ತಿಂಗಳು.`,
        ask: () => ["ಪ್ರತಿ ತಿಂಗಳು ಎಷ್ಟು ಕಂತು ಕಟ್ಟಬೇಕು?", "ಒಂದು ತಿಂಗಳ ಕಂತು ಎಷ್ಟು ರೂಪಾಯಿ?"],
        re: () => `ಗಮನವಿಟ್ಟು ಕೇಳಿ. ಪ್ರತಿ ತಿಂಗಳು ಒಂದು ಕಂತು, ${r(t.emi)}. ${t.months} ತಿಂಗಳೂ ಇದೇ ಮೊತ್ತ.`,
      },
      total: {
        title: "ಒಟ್ಟು ವಾಪಸ್ ಕಟ್ಟುವುದು",
        sub: `ಕೈಗೆ ಸಿಕ್ಕಿದ್ದಕ್ಕಿಂತ ${r(t.cost)} ಹೆಚ್ಚು`,
        explain: `${t.months} ತಿಂಗಳಲ್ಲಿ ಒಟ್ಟು ${r(t.total)} ವಾಪಸ್ ಕಟ್ಟುತ್ತೀರಿ. ಅಂದರೆ ಕೈಗೆ ಸಿಕ್ಕಿದ್ದಕ್ಕಿಂತ ${r(t.cost)} ಹೆಚ್ಚು. ಇದೇ ಈ ಸಾಲದ ನಿಜವಾದ ಖರ್ಚು.`,
        ask: () => [`${t.months} ತಿಂಗಳಲ್ಲಿ ಒಟ್ಟು ಎಷ್ಟು ರೂಪಾಯಿ ವಾಪಸ್ ಕಟ್ಟುತ್ತೀರಿ?`, "ಎಲ್ಲಾ ಕಂತುಗಳು ಸೇರಿ ಒಟ್ಟು ಎಷ್ಟು?"],
        re: () => `ಗಮನವಿಟ್ಟು ಕೇಳಿ. ತಿಂಗಳಿಗೆ ${r(t.emi)}, ${t.months} ತಿಂಗಳು. ಎಲ್ಲಾ ಸೇರಿದರೆ ${r(t.total)}.`,
      },
      lateFee: {
        title: "ತಡವಾದರೆ",
        sub: "ಪ್ರತಿ ತಡವಾದ ಕಂತಿಗೆ",
        explain: `ಒಂದು ಕಂತು ತಡವಾದರೆ, ಪ್ರತಿ ತಡವಾದ ಕಂತಿಗೆ ${r(t.lateFee)} ಹೆಚ್ಚು ಕಟ್ಟಬೇಕು.`,
        ask: ({ n = 2 }) => [n === 1 ? "ಒಂದು ಕಂತು ತಡವಾದರೆ, ಎಷ್ಟು ರೂಪಾಯಿ ಹೆಚ್ಚು ಕಟ್ಟಬೇಕು?" : `${n} ಕಂತು ತಡವಾದರೆ, ಎಷ್ಟು ರೂಪಾಯಿ ಹೆಚ್ಚು ಕಟ್ಟಬೇಕು?`],
        re: ({ n = 2 }) => `ಗಮನವಿಟ್ಟು ಕೇಳಿ. ಪ್ರತಿ ತಡವಾದ ಕಂತಿಗೆ ${r(t.lateFee)}.` + (n > 1 ? ` ${n} ಕಂತು ತಡವಾದರೆ, ${n} ಸಲ ${r(t.lateFee)}, ಅಂದರೆ ${r(t.lateFee * n)}.` : ""),
      },
      earlyPayoff:
        P > 0
          ? {
              title: "ಮೊದಲೇ ತೀರಿಸಿದರೆ",
              sub: `${W} ತಿಂಗಳ ನಂತರ ಶುಲ್ಕ ಇಲ್ಲ`,
              explain: `ಸಾಲವನ್ನು ಪೂರ್ತಿ ಮೊದಲೇ ತೀರಿಸಬೇಕಾದರೆ: ಮೊದಲ ${W} ತಿಂಗಳೊಳಗೆ ತೀರಿಸಿದರೆ ಉಳಿದ ಮೊತ್ತದ ಪ್ರತಿ ${r(C.per)}ಗೆ ${r(C.amount)} ಶುಲ್ಕ. ${W} ತಿಂಗಳ ನಂತರ ಶುಲ್ಕ ಇಲ್ಲ.`,
              ask: ({ month = 4 }) => [`${month} ತಿಂಗಳ ನಂತರ ಪೂರ್ತಿ ಸಾಲ ತೀರಿಸಿದರೆ, ಏನಾದರೂ ಶುಲ್ಕ ಇದೆಯಾ? 'ಹೌದು' ಅಥವಾ 'ಇಲ್ಲ' ಅಂತ ಹೇಳಿ.`],
              re: ({ month = 4 }) =>
                `ಗಮನವಿಟ್ಟು ಕೇಳಿ. ${W} ತಿಂಗಳ ಮೊದಲು ತೀರಿಸಿದರೆ ಉಳಿದ ಮೊತ್ತದ ಪ್ರತಿ ${r(C.per)}ಗೆ ${r(C.amount)} ಶುಲ್ಕ. ${W} ತಿಂಗಳ ನಂತರ ಶುಲ್ಕ ಇಲ್ಲ. ${month} ತಿಂಗಳು ${W} ತಿಂಗಳ ${month < W ? "ಮೊದಲು" : "ನಂತರ"}, ಹಾಗಾಗಿ ಶುಲ್ಕ ${month < W ? "ಇದೆ" : "ಇಲ್ಲ"}.`,
            }
          : {
              title: "ಮೊದಲೇ ತೀರಿಸಿದರೆ",
              sub: "ಯಾವಾಗ ಬೇಕಾದರೂ, ಶುಲ್ಕ ಇಲ್ಲ",
              explain: "ಯಾವಾಗ ಬೇಕಾದರೂ ಸಾಲವನ್ನು ಪೂರ್ತಿ ಮೊದಲೇ ತೀರಿಸಬಹುದು. ಅದಕ್ಕೆ ಯಾವ ಶುಲ್ಕವೂ ಇಲ್ಲ.",
              ask: ({ month = 4 }) => [`${month} ತಿಂಗಳ ನಂತರ ಪೂರ್ತಿ ಸಾಲ ತೀರಿಸಿದರೆ, ಏನಾದರೂ ಶುಲ್ಕ ಇದೆಯಾ? 'ಹೌದು' ಅಥವಾ 'ಇಲ್ಲ' ಅಂತ ಹೇಳಿ.`],
              re: ({ month = 4 }) => `ಗಮನವಿಟ್ಟು ಕೇಳಿ. ಮೊದಲೇ ತೀರಿಸಿದರೆ ಯಾವಾಗಲೂ ಶುಲ್ಕ ಇಲ್ಲ. ${month} ತಿಂಗಳ ನಂತರವೂ ಇಲ್ಲ.`,
            },
    }
  },
}

const months = (n: number) => `${n} ${n === 1 ? "month" : "months"}`

const en: Pack = {
  native: "English",
  bcp: "en-IN",
  font: "latin",
  name: (n) => n,
  ui: {
    start: "Start",
    startHint: "Tap and I'll explain out loud",
    next: "Next",
    again: "Again",
    hold: "Hold and speak",
    listening: "Listening…",
    speakAfter: "Speak after me",
    release: "Let go when done",
    yes: "Yes",
    no: "No",
    yourTurn: "Your turn",
    explainTitle: "5 things about your loan",
    understood: "You understood your loan",
    understoodSub: "All five, in your own voice",
    copy: "Take your copy",
    hearAnswers: "Hear your answers",
    giveOfficer: "Please hand the phone to the officer",
    pictures: "Tap the right picture",
    youSaid: "You said",
    typeHere: "Type here (for testing)",
    yourCopyTitle: "Your loan, your voice",
    verified: "Integrity code matches",
    listen: "Listen",
    yourAnswer: "Your answer",
    help: "Complaints or help",
    voiceOff: "Voice can't be heard here",
    consentTitle: "May I listen to your voice?",
    consentBody: (keep) => "Only to check that you understood your loan." + (keep ? " Your answers stay in the loan record." : ""),
  },
  v: {
    loan: "Loan",
    fee: "Fee",
    inHand: "In your hand",
    perMonth: "Every month",
    months: "months",
    got: "In hand",
    payBack: "Pay back",
    extra: "more",
    perLate: "per late instalment",
    before: (w) => `Before ${months(w)}`,
    after: (w) => `After ${months(w)}`,
    charge: (a, per) => `${r(a)} on every ${r(per)}`,
    noCharge: "No charge",
    anyTime: "Any time",
    month: "month",
  },
  say: {
    intro: (n) =>
      `Hello ${n}! I'm Sakhi. I'll explain the 5 most important things about your loan, out loud. Then you tell them back to me in your own words. There's no hurry.`,
    hint: "To hear it again, say 'again'. To move on, say 'next' or tap the button.",
    consent: (keep) =>
      `Before we start: I'll listen to your voice only to check that you understood your loan.${keep ? " Your answers will be kept in the loan record." : ""} Is that okay? Say yes or no.`,
    consentNo: "That's fine. You can answer by tapping pictures instead.",
    teachIntro: (mode) =>
      mode === "hands"
        ? "Wonderful! Now it's your turn. I'll ask 5 questions. After each one I'll listen, so just answer in your own words."
        : mode === "hold"
          ? "Wonderful! Now it's your turn. I'll ask 5 questions. Hold the button and answer in your own words."
          : "Wonderful! Now it's your turn. I'll ask 5 questions. For each one, tap the right picture.",
    confirm: (a) => `You said ${r(a)}. Is that right?`,
    correct: ["Exactly right!", "Well done, that's right.", "Correct!"],
    wrong: "That's okay. Let me explain it once more.",
    louder: "I couldn't hear that clearly. Please speak a little louder and bring the phone closer.",
    noSpeech: "I'm listening. When you're ready, hold the button and speak.",
    waiting: "I'm listening. Take your time.",
    yesNoOnly: "Just say 'yes' or 'no'.",
    sayAgain: "Okay, please say it again.",
    pictures: "No problem, the sound isn't coming through. Tap the right picture.",
    tapInstead: "No problem. Tap the right picture.",
    needsOfficer: "The officer will explain this one to you in person.",
    handback: "Now please hand the phone to the officer.",
    allDone: (n) =>
      `Wonderful, ${n}! You've understood all five things about your loan. Your answers are on record, and your copy stays on your phone.`,
    copyIntro: "This is your loan. You understood it. You can listen again whenever you want.",
    retryIntro: "Let's go over these once more.",
  },
  facts: (t) => {
    const W = t.foreclosure.withinMonths
    const P = t.foreclosure.pct
    const C = t.charge
    return {
      inHand:
        t.processingFee > 0
          ? {
              title: "Money in your hand",
              sub: `${r(t.amount)} loan − ${r(t.processingFee)} fee`,
              explain: `Your loan is ${r(t.amount)}. A ${r(t.processingFee)} fee is taken out at the start. So ${r(t.inHand)} comes into your hand.`,
              ask: () => ["When you get the loan, how much money comes into your hand?", "After the fee is taken out, how much do you get?"],
              re: () =>
                `Listen carefully. The loan is ${r(t.amount)}, but the ${r(t.processingFee)} fee is taken out first. ${r(t.amount)} minus ${r(t.processingFee)} leaves ${r(t.inHand)} in your hand.`,
            }
          : {
              title: "Money in your hand",
              sub: "No fee taken out",
              explain: `Your loan is ${r(t.amount)}. No fee is taken out, so the full ${r(t.inHand)} comes into your hand.`,
              ask: () => ["When you get the loan, how much money comes into your hand?", "How much money do you receive in total?"],
              re: () => `Listen carefully. The loan is ${r(t.amount)} and no fee is taken out. So the full ${r(t.inHand)} is in your hand.`,
            },
      monthly: {
        title: "Every month",
        sub: `for ${months(t.months)}`,
        explain: `You pay ${r(t.emi)} every month, for ${months(t.months)}.`,
        ask: () => ["How much do you pay every month?", "How much is one monthly instalment?"],
        re: () => `Listen carefully. One instalment every month: ${r(t.emi)}. The same amount, every month, for ${months(t.months)}.`,
      },
      total: {
        title: "Total you pay back",
        sub: `${r(t.cost)} more than you received`,
        explain: `Over ${months(t.months)} you pay back ${r(t.total)} in total. That's ${r(t.cost)} more than the money in your hand. That is the real cost of this loan.`,
        ask: () => [`Over all ${months(t.months)}, how much do you pay back in total?`, "Adding up every instalment, how much do you return?"],
        re: () => `Listen carefully. ${r(t.emi)} every month for ${months(t.months)}. Add it all up and it's ${r(t.total)}.`,
      },
      lateFee: {
        title: "If you pay late",
        sub: "for every late instalment",
        explain: `If an instalment is late, you pay ${r(t.lateFee)} extra for every late instalment.`,
        ask: ({ n = 2 }) => [n === 1 ? "If 1 instalment is late, how much extra will you pay?" : `If ${n} instalments are late, how much extra will you pay?`],
        re: ({ n = 2 }) => `Listen carefully. ${r(t.lateFee)} for every late instalment.` + (n > 1 ? ` ${n} late means ${n} times ${r(t.lateFee)}, so ${r(t.lateFee * n)}.` : ""),
      },
      earlyPayoff:
        P > 0
          ? {
              title: "Paying off early",
              sub: `No charge after ${months(W)}`,
              explain: `If you want to pay off the whole loan early: in the first ${months(W)} there's a charge of ${r(C.amount)} on every ${r(C.per)} still left. After ${months(W)}, no charge.`,
              ask: ({ month = 4 }) => [`If you pay off the whole loan after ${months(month)}, will there be any charge? Say yes or no.`],
              re: ({ month = 4 }) =>
                `Listen carefully. Before ${months(W)}, ${r(C.amount)} on every ${r(C.per)} still left. After ${months(W)}, no charge. ${months(month)} is ${month < W ? "before" : "after"} ${W}, so there ${month < W ? "is a" : "is no"} charge.`,
            }
          : {
              title: "Paying off early",
              sub: "No charge, any time",
              explain: "You can pay off the whole loan early whenever you want. There is no charge for that.",
              ask: ({ month = 4 }) => [`If you pay off the whole loan after ${months(month)}, will there be any charge? Say yes or no.`],
              re: ({ month = 4 }) => `Listen carefully. Paying early never has a charge. Not after ${months(month)} either.`,
            },
    }
  },
}

export const PACKS: Record<Lang, Pack> = { hi, mr, ta, kn, bn, te, gu, pa, ml, or, en }
export const LANGS: Lang[] = ["hi", "mr", "ta", "kn", "bn", "te", "gu", "pa", "ml", "or", "en"]

/** The demo borrower's name in each script (Mohana; Sunita before 12 Dec 2026); any other name is said as the officer typed it. */
const NATIVE_NAMES: Record<string, Record<Lang, string>> = {
  mohana: { hi: "मोहना", mr: "मोहना", ta: "மோகனா", kn: "ಮೋಹನಾ", bn: "মোহনা", te: "మోహన", gu: "મોહના", pa: "ਮੋਹਨਾ", ml: "മോഹന", or: "ମୋହନା", en: "Mohana" },
  // the earlier demo borrower: copies and saved loans made before the rename still say her name right
  sunita: { hi: "सुनीता", mr: "सुनीता", ta: "சுனிதா", kn: "ಸುನೀತಾ", bn: "সুনীতা", te: "సునీత", gu: "સુનીતા", pa: "ਸੁਨੀਤਾ", ml: "സുനിത", or: "ସୁନୀତା", en: "Sunita" },
}
export function herName(fullName: string, lang: Lang) {
  const first = firstNameOf(fullName)
  return NATIVE_NAMES[first.toLowerCase()]?.[lang] ?? first
}
