/*
  Lines that explain *why* and check *meaning*, not memory:
  - feeWhy: why less money reaches her hand than the loan amount (the processing fee).
  - totalMore / totalOnly: the total is checked as a yes/no about what it means (she pays back
    more than she borrowed), not by asking her to repeat the number she just heard. Neither has a
    second negative ("…and not a rupee more?"), where a "no" could mean either answer.
  The yearly cost (APR) is not said to her: she hears the loan's cost in rupees on the total card,
  and the officer sees the APR.
  Every amount comes from her own Key Facts Statement. Languages other than Hindi and English are
  machine-drafted and need review by a native speaker before real use.
*/
import type { Lang } from "./numbers"
import { rupees as r } from "./utils"

export type MeaningLines = {
  feeWhy: (fee: number, amount: number, inHand: number) => string
  /** expected answer: yes */
  totalMore: (amount: number) => string
  /** expected answer: no */
  totalOnly: (amount: number) => string
}

export const MEANING: Record<Lang, MeaningLines> = {
  hi: {
    feeWhy: (f, a, i) => `कम क्यों? लोन ${r(a)} का है। संस्था ${r(f)} प्रोसेसिंग फीस रखती है, यह लोन बनाने का खर्च है। इसलिए आपके हाथ में ${r(i)} आते हैं।`,
    totalMore: (a) => `कुल मिलाकर, क्या आप ${r(a)} के लोन से ज़्यादा पैसे लौटाएँगी?`,
    totalOnly: (a) => `कुल मिलाकर, क्या आप सिर्फ़ ${r(a)} ही लौटाएँगी?`,
  },
  mr: {
    feeWhy: (f, a, i) => `कमी का? कर्ज ${r(a)} चे आहे. संस्था ${r(f)} प्रोसेसिंग फी ठेवते, हा कर्ज तयार करण्याचा खर्च आहे. म्हणून तुमच्या हातात ${r(i)} येतात.`,
    totalMore: (a) => `एकूण पाहता, तुम्ही ${r(a)} च्या कर्जापेक्षा जास्त पैसे परत कराल का?`,
    totalOnly: (a) => `एकूण पाहता, तुम्ही फक्त ${r(a)} च परत कराल का?`,
  },
  ta: {
    feeWhy: (f, a, i) => `ஏன் குறைவு? கடன் ${r(a)}. நிறுவனம் ${r(f)} ப்ராசஸிங் கட்டணமா எடுத்துக்கும், இது கடனை ஏற்பாடு பண்ற செலவு. அதனால உங்க கையில ${r(i)} வரும்.`,
    totalMore: (a) => `மொத்தமா பார்த்தா, நீங்க வாங்கின ${r(a)} விட அதிகமா திருப்பி கட்டுவீங்களா?`,
    totalOnly: (a) => `மொத்தமா பார்த்தா, நீங்க வாங்கின ${r(a)} மட்டும்தான் திருப்பி கட்டுவீங்களா?`,
  },
  kn: {
    feeWhy: (f, a, i) => `ಯಾಕೆ ಕಡಿಮೆ? ಸಾಲ ${r(a)}. ಸಂಸ್ಥೆ ${r(f)} ಪ್ರೊಸೆಸಿಂಗ್ ಶುಲ್ಕ ಇಟ್ಟುಕೊಳ್ಳುತ್ತದೆ, ಇದು ಸಾಲ ಮಾಡಿಕೊಡುವ ಖರ್ಚು. ಅದಕ್ಕೇ ನಿಮ್ಮ ಕೈಗೆ ${r(i)} ಬರುತ್ತದೆ.`,
    totalMore: (a) => `ಒಟ್ಟಾರೆ, ನೀವು ತೆಗೆದುಕೊಂಡ ${r(a)} ಗಿಂತ ಹೆಚ್ಚು ವಾಪಸ್ ಕಟ್ಟುತ್ತೀರಾ?`,
    totalOnly: (a) => `ಒಟ್ಟಾರೆ, ನೀವು ತೆಗೆದುಕೊಂಡ ${r(a)} ಮಾತ್ರ ವಾಪಸ್ ಕಟ್ಟುತ್ತೀರಾ?`,
  },
  bn: {
    feeWhy: (f, a, i) => `কম কেন? লোন ${r(a)} এর। প্রতিষ্ঠান ${r(f)} প্রসেসিং ফি রাখে, এটা লোন তৈরির খরচ। তাই আপনার হাতে ${r(i)} আসে।`,
    totalMore: (a) => `সব মিলিয়ে, আপনি কি ${r(a)} লোনের চেয়ে বেশি টাকা ফেরত দেবেন?`,
    totalOnly: (a) => `সব মিলিয়ে, আপনি কি শুধু ${r(a)} ফেরত দেবেন?`,
  },
  te: {
    feeWhy: (f, a, i) => `ఎందుకు తక్కువ? లోన్ ${r(a)}. సంస్థ ${r(f)} ప్రాసెసింగ్ ఫీజు ఉంచుకుంటుంది, ఇది లోన్ ఏర్పాటు చేసే ఖర్చు. అందుకే మీ చేతికి ${r(i)} వస్తుంది.`,
    totalMore: (a) => `మొత్తం మీద, మీరు తీసుకున్న ${r(a)} కంటే ఎక్కువ తిరిగి కడతారా?`,
    totalOnly: (a) => `మొత్తం మీద, మీరు తీసుకున్న ${r(a)} మాత్రమే తిరిగి కడతారా?`,
  },
  gu: {
    feeWhy: (f, a, i) => `ઓછા કેમ? લોન ${r(a)} ની છે. સંસ્થા ${r(f)} પ્રોસેસિંગ ફી રાખે છે, આ લોન બનાવવાનો ખર્ચ છે. એટલે તમારા હાથમાં ${r(i)} આવે છે.`,
    totalMore: (a) => `કુલ મળીને, શું તમે ${r(a)} ની લોન કરતાં વધારે પૈસા પાછા આપશો?`,
    totalOnly: (a) => `કુલ મળીને, શું તમે ફક્ત ${r(a)} જ પાછા આપશો?`,
  },
  pa: {
    feeWhy: (f, a, i) => `ਘੱਟ ਕਿਉਂ? ਲੋਨ ${r(a)} ਦਾ ਹੈ। ਸੰਸਥਾ ${r(f)} ਪ੍ਰੋਸੈਸਿੰਗ ਫੀਸ ਰੱਖਦੀ ਹੈ, ਇਹ ਲੋਨ ਬਣਾਉਣ ਦਾ ਖਰਚਾ ਹੈ। ਇਸ ਲਈ ਤੁਹਾਡੇ ਹੱਥ ਵਿੱਚ ${r(i)} ਆਉਂਦੇ ਹਨ।`,
    totalMore: (a) => `ਕੁੱਲ ਮਿਲਾ ਕੇ, ਕੀ ਤੁਸੀਂ ${r(a)} ਦੇ ਲੋਨ ਤੋਂ ਵੱਧ ਪੈਸੇ ਵਾਪਸ ਕਰੋਗੇ?`,
    totalOnly: (a) => `ਕੁੱਲ ਮਿਲਾ ਕੇ, ਕੀ ਤੁਸੀਂ ਸਿਰਫ਼ ${r(a)} ਹੀ ਵਾਪਸ ਕਰੋਗੇ?`,
  },
  ml: {
    feeWhy: (f, a, i) => `എന്തുകൊണ്ട് കുറവ്? ലോൺ ${r(a)} ആണ്. സ്ഥാപനം ${r(f)} പ്രോസസ്സിംഗ് ഫീസ് എടുക്കും, ഇത് ലോൺ തയ്യാറാക്കുന്നതിന്റെ ചെലവാണ്. അതുകൊണ്ട് നിങ്ങളുടെ കയ്യിൽ ${r(i)} കിട്ടും.`,
    totalMore: (a) => `ആകെ നോക്കിയാൽ, നിങ്ങൾ എടുത്ത ${r(a)} നേക്കാൾ കൂടുതൽ തിരിച്ചടയ്ക്കുമോ?`,
    totalOnly: (a) => `ആകെ നോക്കിയാൽ, നിങ്ങൾ എടുത്ത ${r(a)} മാത്രമേ തിരിച്ചടയ്ക്കൂ?`,
  },
  or: {
    feeWhy: (f, a, i) => `କମ୍ କାହିଁକି? ଲୋନ ${r(a)} ର। ସଂସ୍ଥା ${r(f)} ପ୍ରୋସେସିଂ ଫି ରଖେ, ଏହା ଲୋନ ତିଆରି କରିବାର ଖର୍ଚ୍ଚ। ସେଥିପାଇଁ ଆପଣଙ୍କ ହାତକୁ ${r(i)} ଆସେ।`,
    totalMore: (a) => `ସବୁ ମିଶାଇ, ଆପଣ କ'ଣ ${r(a)} ଲୋନଠାରୁ ଅଧିକ ଟଙ୍କା ଫେରସ୍ତ ଦେବେ?`,
    totalOnly: (a) => `ସବୁ ମିଶାଇ, ଆପଣ କ'ଣ କେବଳ ${r(a)} ହିଁ ଫେରସ୍ତ ଦେବେ?`,
  },
  en: {
    feeWhy: (f, a, i) => `Why less? The loan is ${r(a)}. The lender keeps ${r(f)} as a processing fee, the charge for setting up your loan. So ${r(i)} comes to your hand.`,
    totalMore: (a) => `Altogether, will you pay back more than the ${r(a)} you borrowed?`,
    totalOnly: (a) => `Altogether, will you pay back only the ${r(a)} you borrowed?`,
  },
}
