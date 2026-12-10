/*
  What Sakhi says for the instalment as a day's money, "not sure", and a printed APR that doesn't match. Every
  amount comes from her own Key Facts Statement. Samjha no longer asks her household's income here: an
  affordability verdict is not Samjha's to give (domains.ts), and a question whose answer is used for
  nothing she gets back is friction. Hindi and English were written for this;
  the other nine languages are machine-drafted and need review by a native speaker before real use.
*/
import type { Lang } from "./numbers"
import { rupees as r } from "./utils"

export type CheckLines = {
  /** she chose not to answer: nothing is asked again */
  skipped: string
  perDay: (emi: number, perDay: number) => string
  notSure: string
  /** the printed APR doesn't match the loan's own numbers: said without numbers, as something the officer must check */
  aprGap: string
  ui: { notSure: string }
}

export const CHECK_LINES: Record<Lang, CheckLines> = {
  en: {
    skipped: "That's fine. Let's go on.",
    perDay: (e, d) => `${r(e)} every month is about ${r(d)} every day.`,
    notSure: "Thank you for saying so. That is better than guessing. Let me explain again.",
    aprGap: "One thing on your paper does not match this loan: the cost written there. Ask the officer to check it before you sign.",
    ui: { notSure: "Not sure" },
  },
  hi: {
    skipped: "कोई बात नहीं। आगे चलते हैं।",
    perDay: (e, d) => `हर महीने ${r(e)}, यानी रोज़ लगभग ${r(d)}।`,
    notSure: "बताने के लिए धन्यवाद। अंदाज़ा लगाने से यह अच्छा है। फिर से समझाती हूँ।",
    aprGap: "आपके कागज़ पर एक बात इस लोन से मेल नहीं खाती: वहाँ लिखा खर्च। साइन करने से पहले अधिकारी से इसे जाँचने को कहिए।",
    ui: { notSure: "पता नहीं" },
  },
  mr: {
    skipped: "काही हरकत नाही. पुढे जाऊया.",
    perDay: (e, d) => `दर महिन्याला ${r(e)}, म्हणजे रोज साधारण ${r(d)}.`,
    notSure: "सांगितल्याबद्दल धन्यवाद. अंदाज लावण्यापेक्षा हे चांगलं. पुन्हा समजावते.",
    aprGap: "तुमच्या कागदावरची एक गोष्ट या कर्जाशी जुळत नाही: तिथे लिहिलेला खर्च. सही करण्यापूर्वी अधिकाऱ्यांना तो तपासायला सांगा.",
    ui: { notSure: "माहीत नाही" },
  },
  ta: {
    skipped: "பரவாயில்ல. மேல போகலாம்.",
    perDay: (e, d) => `மாசம் ${r(e)}, அதாவது தினமும் சுமார் ${r(d)}.`,
    notSure: "சொன்னதுக்கு நன்றி. ஊகிக்கிறதை விட இது நல்லது. மறுபடியும் விளக்குறேன்.",
    aprGap: "உங்க பேப்பர்ல ஒரு விஷயம் இந்த கடனோட பொருந்தல: அதுல எழுதியிருக்கிற செலவு. கையெழுத்து போடுறதுக்கு முன்னாடி, அதை சரிபார்க்க அதிகாரிகிட்ட சொல்லுங்க.",
    ui: { notSure: "தெரியல" },
  },
  kn: {
    skipped: "ಪರವಾಗಿಲ್ಲ. ಮುಂದೆ ಹೋಗೋಣ.",
    perDay: (e, d) => `ತಿಂಗಳಿಗೆ ${r(e)}, ಅಂದರೆ ದಿನಕ್ಕೆ ಸುಮಾರು ${r(d)}.`,
    notSure: "ಹೇಳಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ. ಊಹಿಸುವುದಕ್ಕಿಂತ ಇದು ಒಳ್ಳೆಯದು. ಮತ್ತೆ ವಿವರಿಸುತ್ತೇನೆ.",
    aprGap: "ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿ ಒಂದು ವಿಷಯ ಈ ಸಾಲಕ್ಕೆ ಹೊಂದುತ್ತಿಲ್ಲ: ಅಲ್ಲಿ ಬರೆದಿರುವ ಖರ್ಚು. ಸಹಿ ಮಾಡುವ ಮೊದಲು ಅದನ್ನು ಪರಿಶೀಲಿಸಲು ಅಧಿಕಾರಿಗೆ ಹೇಳಿ.",
    ui: { notSure: "ಗೊತ್ತಿಲ್ಲ" },
  },
  bn: {
    skipped: "কোনো অসুবিধা নেই। এগিয়ে যাই।",
    perDay: (e, d) => `প্রতি মাসে ${r(e)}, মানে রোজ প্রায় ${r(d)}।`,
    notSure: "বলার জন্য ধন্যবাদ। আন্দাজ করার চেয়ে এটা ভালো। আবার বুঝিয়ে বলি।",
    aprGap: "আপনার কাগজে একটা জিনিস এই লোনের সঙ্গে মিলছে না: সেখানে লেখা খরচ। সই করার আগে অফিসারকে সেটা মিলিয়ে দেখতে বলুন।",
    ui: { notSure: "জানি না" },
  },
  te: {
    skipped: "పర్వాలేదు. ముందుకు వెళ్దాం.",
    perDay: (e, d) => `నెలకు ${r(e)}, అంటే రోజుకు సుమారు ${r(d)}.`,
    notSure: "చెప్పినందుకు ధన్యవాదాలు. ఊహించడం కంటే ఇది మంచిది. మళ్ళీ వివరిస్తాను.",
    aprGap: "మీ కాగితంలో ఒక విషయం ఈ లోన్‌తో సరిపోలడం లేదు: అందులో రాసిన ఖర్చు. సంతకం చేసే ముందు దాన్ని సరిచూడమని అధికారిని అడగండి.",
    ui: { notSure: "తెలియదు" },
  },
  gu: {
    skipped: "કંઈ વાંધો નહીં. આગળ વધીએ.",
    perDay: (e, d) => `દર મહિને ${r(e)}, એટલે રોજના આશરે ${r(d)}.`,
    notSure: "કહેવા બદલ આભાર. અંદાજ લગાવવા કરતાં આ સારું છે. ફરી સમજાવું.",
    aprGap: "તમારા કાગળ પરની એક વાત આ લોન સાથે મેળ ખાતી નથી: ત્યાં લખેલો ખર્ચ. સહી કરતાં પહેલાં અધિકારીને તે તપાસવા કહો.",
    ui: { notSure: "ખબર નથી" },
  },
  pa: {
    skipped: "ਕੋਈ ਗੱਲ ਨਹੀਂ। ਅੱਗੇ ਚੱਲਦੇ ਹਾਂ।",
    perDay: (e, d) => `ਹਰ ਮਹੀਨੇ ${r(e)}, ਯਾਨੀ ਰੋਜ਼ ਲਗਭਗ ${r(d)}।`,
    notSure: "ਦੱਸਣ ਲਈ ਧੰਨਵਾਦ। ਅੰਦਾਜ਼ਾ ਲਾਉਣ ਨਾਲੋਂ ਇਹ ਚੰਗਾ ਹੈ। ਫਿਰ ਸਮਝਾਉਂਦੀ ਹਾਂ।",
    aprGap: "ਤੁਹਾਡੇ ਕਾਗਜ਼ ਉੱਤੇ ਇੱਕ ਗੱਲ ਇਸ ਲੋਨ ਨਾਲ ਮੇਲ ਨਹੀਂ ਖਾਂਦੀ: ਉੱਥੇ ਲਿਖਿਆ ਖਰਚਾ। ਦਸਤਖਤ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਅਧਿਕਾਰੀ ਨੂੰ ਇਹ ਜਾਂਚਣ ਲਈ ਕਹੋ।",
    ui: { notSure: "ਪਤਾ ਨਹੀਂ" },
  },
  ml: {
    skipped: "കുഴപ്പമില്ല. മുന്നോട്ട് പോകാം.",
    perDay: (e, d) => `മാസം ${r(e)}, അതായത് ദിവസം ഏകദേശം ${r(d)}.`,
    notSure: "പറഞ്ഞതിന് നന്ദി. ഊഹിക്കുന്നതിനേക്കാൾ ഇത് നല്ലതാണ്. വീണ്ടും വിശദീകരിക്കാം.",
    aprGap: "നിങ്ങളുടെ പേപ്പറിലെ ഒരു കാര്യം ഈ ലോണുമായി ഒത്തുപോകുന്നില്ല: അതിൽ എഴുതിയ ചെലവ്. ഒപ്പിടുന്നതിന് മുമ്പ് അത് പരിശോധിക്കാൻ ഓഫീസറോട് പറയൂ.",
    ui: { notSure: "അറിയില്ല" },
  },
  or: {
    skipped: "କିଛି ଅସୁବିଧା ନାହିଁ। ଆଗକୁ ଯିବା।",
    perDay: (e, d) => `ମାସକୁ ${r(e)}, ଅର୍ଥାତ୍ ଦିନକୁ ପ୍ରାୟ ${r(d)}।`,
    notSure: "କହିଥିବାରୁ ଧନ୍ୟବାଦ। ଆନ୍ଦାଜ କରିବାଠାରୁ ଏହା ଭଲ। ପୁଣି ବୁଝାଉଛି।",
    aprGap: "ଆପଣଙ୍କ କାଗଜରେ ଗୋଟିଏ କଥା ଏହି ଲୋନ ସହ ମେଳ ଖାଉନାହିଁ: ସେଠାରେ ଲେଖାଥିବା ଖର୍ଚ୍ଚ। ଦସ୍ତଖତ କରିବା ପୂର୍ବରୁ ଅଧିକାରୀଙ୍କୁ ଏହା ଯାଞ୍ଚ କରିବାକୁ କୁହନ୍ତୁ।",
    ui: { notSure: "ଜାଣିନାହିଁ" },
  },
}

/** "Skip" / "I don't want to say", in every language: the income question is never forced. */
export const SKIP_WORDS = [
  "छोड़ो", "छोड़ें", "छोड़िए", "छोडो", "रहने दो", "नहीं बताना", "skip", "pass", "सोडा", "राहू द्या", "விடுங்க", "விடுங்கள்", "ಬಿಡಿ", "বাদ দিন", "বাদ", "వదిలేయండి", "వద్దు",
  "રહેવા દો", "ਛੱਡੋ", "വേണ്ട", "ଛାଡନ୍ତୁ",
]
