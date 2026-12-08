/*
  The six languages added from Sarvam's voice list: Bengali, Telugu, Gujarati, Punjabi, Malayalam, Odia.
  HEARD is what Sarvam's recogniser (Saaras) wrote when Sarvam's own voice said each amount:
  the real spellings the number grammar has to read, not textbook ones.
*/
import { describe, expect, it } from "vitest"
import { pickFromAlternatives, extractNumbers, type Lang } from "./numbers"
import { parseDictation } from "./dictation"
import { command, yesNo } from "./intent"
import { answerFor, matchIntent, EXTRA } from "./ask"
import { DEMO_LOAN, FACTS, terms } from "./kfs"
import { PACKS, LANGS } from "./i18n"

type New = "bn" | "te" | "gu" | "pa" | "ml" | "or"

const HEARD: Record<New, Array<[string, number]>> = {
  bn: [
    ["পঁচিশ টাকা", 25],
    ["সাতচল্লিশ টাকা", 47],
    ["আটষট্টি টাকা", 68],
    ["নিরানব্বই টাকা", 99],
    ["চারশো পঞ্চাশ টাকা", 450],
    ["এক হাজার দুশো টাকা", 1200],
    ["দুই হাজার পাঁচশো টাকা", 2500],
    ["দুই হাজার আটশো ষাট টাকা", 2860],
    ["চার হাজার নশো বিশ টাকা", 4920],
    ["ঊনত্রিশ হাজার চারশো টাকা", 29400],
    ["চৌত্রিশ হাজার তিনশো বিশ টাকা", 34320],
    ["সাতচল্লিশ হাজার পাঁচশো টাকা", 47500],
    ["এক লাখ বিশ হাজার টাকা", 120000],
  ],
  te: [
    ["నలభై ఏడు రూపాయలు", 47],
    ["అరవై ఎనిమిది రూపాయలు", 68],
    ["తొంభై తొమ్మిది రూపాయలు", 99],
    ["రెండు వందల యాభై రూపాయలు", 250],
    ["నాలుగు వందల యాభై రూపాయలు", 450],
    ["ఏడు వందల యాభై రూపాయలు", 750],
    ["ఒక వెయ్యి రెండు వందలు రూపాయలు", 1200],
    ["రెండు వేల ఐదు వందల రూపాయలు", 2500],
    ["రెండు వేల ఎనిమిది వందల అరవై రూపాయలు", 2860],
    ["నాలుగు వేల తొమ్మిది వందల ఇరవై రూపాయలు", 4920],
    ["ఇరవై తొమ్మిది వేల నాలుగు వందలు రూపాయలు", 29400],
    ["ముప్పై నాలుగు వేల మూడు వందల ఇరవై రూపాయలు", 34320],
    ["నలభై ఏడు వేల ఐదు వందలు రూపాయలు", 47500],
    ["ఒక లక్షా ఇరవై వేలు రూపాయలు", 120000],
  ],
  gu: [
    ["પચ્ચીસ રૂપિયા", 25],
    ["અડસઠ રૂપિયા", 68],
    ["નવ્વાણું રૂપિયા", 99],
    ["બસો પચાસ રૂપિયા", 250],
    ["સાતસો પચાસ રૂપિયા", 750],
    ["એક હજાર બસો રૂપિયા", 1200],
    ["બે હજાર પાંચ સો રૂપિયા", 2500],
    ["બે હજાર આઠસો સાઠ રૂપિયા", 2860],
    ["ચોત્રીસ હજાર ત્રણ સો વીસ રૂપિયા", 34320],
    ["સુડતાલીસ હજાર પાંચ સો રૂપિયા", 47500],
    ["એક લાખ વીસ હજાર રૂપિયા", 120000],
  ],
  pa: [
    ["ਪੱਚੀ ਰੁਪਏ", 25],
    ["ਸੰਤਾਲੀ ਰੁਪਏ", 47],
    ["ਅਠਾਹਠ ਰੁਪਏ", 68],
    ["ਨੜਿਨਵੇਂ ਰੁਪਏ", 99],
    ["ਚਾਰ ਸੌ ਪੰਜਾਹ ਰੁਪਏ", 450],
    ["ਸੱਤ ਸੌ ਪੰਜਾਹ ਰੁਪਏ", 750],
    ["ਇੱਕ ਹਜ਼ਾਰ ਦੋ ਸੌ ਰੁਪਏ", 1200],
    ["ਦੋ ਹਜ਼ਾਰ ਪੰਜ ਸੌ ਰੁਪਏ", 2500],
    ["ਦੋ ਹਜ਼ਾਰ ਅੱਠ ਸੌ ਸੱਠ ਰੁਪਏ", 2860],
    ["ਉਨੱਤੀ ਹਜ਼ਾਰ ਚਾਰ ਸੌ ਰੁਪਏ", 29400],
    ["ਚੌਂਤੀ ਹਜ਼ਾਰ ਤਿੰਨ ਸੌ ਵੀਹ ਰੁਪਏ", 34320],
  ],
  ml: [
    ["ഇരുപത്തിയഞ്ച് രൂപ", 25],
    ["നാല്പത്തിയേഴ് രൂപ", 47],
    ["അറുപത്തിയെട്ട് രൂപ", 68],
    ["തൊണ്ണൂറ്റി ഒമ്പത് രൂപ", 99],
    ["എഴുന്നൂറ്റമ്പത് രൂപ", 750],
    ["ആയിരത്തി ഇരുന്നൂറ് രൂപ", 1200],
    ["രണ്ടായിരത്തി അഞ്ഞൂറ് രൂപ", 2500],
    ["നാലായിരത്തി തൊള്ളായിരത്തി ഇരുപത് രൂപ", 4920],
    ["ഇരുപത്തി ഒൻപതായിരത്തി നാനൂറ് രൂപ", 29400],
    ["മുപ്പത്തിനാലായിരത്തി മുന്നൂറ്റി ഇരുപത് രൂപ", 34320],
    ["നാൽപ്പത്തിയേഴായിരത്തി അഞ്ഞൂറ് രൂപ", 47500],
    ["ഒരു ലക്ഷത്തി ഇരുപതിനായിരം രൂപ", 120000],
  ],
  or: [
    ["ପଚିଶ ଟଙ୍କା", 25],
    ["ସତଚାଳିଶ ଟଙ୍କା", 47],
    ["ଅଠଷଠି ଟଙ୍କା", 68],
    ["ଅନେଶତ ଟଙ୍କା", 99],
    ["ଦୁଇଶହ ପଚାଶ ଟଙ୍କା", 250],
    ["ଚାରିଶହ ପଚାଶ ଟଙ୍କା", 450],
    ["ସାତଶହ ପଚାଶ ଟଙ୍କା", 750],
    ["ଏକ ହଜାର ଦୁଇ ଶହ ଟଙ୍କା", 1200],
    ["ଦୁଇ ହଜାର ପାଞ୍ଚ ଶହ ଟଙ୍କା", 2500],
    ["ଚାରି ହଜାର ନଅଶହ କୋଡ଼ିଏ ଟଙ୍କା", 4920],
    ["ଅଣତିରିଶ ହଜାର ଚାରିଶହ ଟଙ୍କା", 29400],
    ["ଚଉତିରିଶ ହଜାର ତିନି ଶହ କୋଡ଼ିଏ ଟଙ୍କା", 34320],
    ["ସତଚାଳିଶ ହଜାର ପାଞ୍ଚ ଶହ ଟଙ୍କା", 47500],
    ["ଏକ ଲକ୍ଷ କୋଡ଼ିଏ ହଜାର ଟଙ୍କା", 120000],
  ],
}

describe("Sarvam's own transcripts of spoken amounts", () => {
  for (const [lang, cases] of Object.entries(HEARD) as Array<[New, Array<[string, number]>]>) {
    it.each(cases)(`${lang}: %s → %i`, (said, n) => {
      expect(pickFromAlternatives([said], lang)?.value).toBe(n)
    })
  }
})

describe("numbers said in other ways", () => {
  const cases: Array<[string, New, number]> = [
    ["আড়াইশো", "bn", 250],
    ["সাড়ে সাতশো টাকা", "bn", 750],
    ["দেড় হাজার", "bn", 1500],
    ["২,৮৬০ টাকা", "bn", 2860],
    ["అయిదు వందలు", "te", 500],
    ["పదివేలు రూపాయలు", "te", 10000],
    ["અઢીસો રૂપિયા", "gu", 250],
    ["સાડા સાત હજાર", "gu", 7500],
    ["ਢਾਈ ਸੌ ਰੁਪਏ", "pa", 250],
    ["ਸਾਢੇ ਸੱਤ ਸੌ", "pa", 750],
    ["ഇരുന്നൂറ്റമ്പത്", "ml", 250],
    ["രണ്ടായിരത്തി എണ്ണൂറ്റി അറുപത് രൂപ", "ml", 2860],
    ["ഇരുപത്തിയൊമ്പതിനായിരത്തി നാനൂറ്", "ml", 29400],
    ["മുപ്പതിനായിരം", "ml", 30000],
    ["ଅଢ଼େଇଶହ ଟଙ୍କା", "or", 250],
    ["ଦୁଇ ହଜାର ଆଠଶହ ଷାଠିଏ", "or", 2860],
  ]
  it.each(cases)("%s (%s) → %i", (said, lang, n) => {
    expect(extractNumbers(said, lang)[0]?.value).toBe(n)
  })
})

describe("the agent reads the loan paper aloud", () => {
  const paper: Record<New, string> = {
    bn: "ত্রিশ হাজার লোন, ছশো ফি, বারো মাস, দুই হাজার আটশো ষাট কিস্তি, দেরিতে আড়াইশো, ছয় মাসের আগে দুই শতাংশ",
    te: "ముప్పై వేలు లోన్, ఆరు వందలు ఫీజు, పన్నెండు నెలలు, రెండు వేల ఎనిమిది వందల అరవై వాయిదా, ఆలస్యమైతే రెండు వందల యాభై, ఆరు నెలల ముందు రెండు శాతం",
    gu: "ત્રીસ હજાર લોન, છસો ફી, બાર મહિના, બે હજાર આઠસો સાઠ હપ્તો, મોડું થાય તો અઢીસો, છ મહિના પહેલાં બે ટકા",
    pa: "ਤੀਹ ਹਜ਼ਾਰ ਲੋਨ, ਛੇ ਸੌ ਫੀਸ, ਬਾਰਾਂ ਮਹੀਨੇ, ਦੋ ਹਜ਼ਾਰ ਅੱਠ ਸੌ ਸੱਠ ਕਿਸ਼ਤ, ਲੇਟ ਫੀਸ ਢਾਈ ਸੌ, ਛੇ ਮਹੀਨੇ ਤੋਂ ਪਹਿਲਾਂ ਦੋ ਪ੍ਰਤੀਸ਼ਤ",
    ml: "മുപ്പതിനായിരം ലോൺ, അറുനൂറ് ഫീസ്, പന്ത്രണ്ട് മാസം, രണ്ടായിരത്തി എണ്ണൂറ്റി അറുപത് തവണ, വൈകിയാൽ ഇരുന്നൂറ്റമ്പത്, ആറ് മാസത്തിന് മുൻപ് രണ്ട് ശതമാനം",
    or: "ତିରିଶ ହଜାର ଲୋନ, ଛଅଶହ ଫି, ବାର ମାସ, ଦୁଇ ହଜାର ଆଠଶହ ଷାଠିଏ କିସ୍ତି, ବିଳମ୍ବ ହେଲେ ଦୁଇଶହ ପଚାଶ, ଛଅ ମାସ ପୂର୍ବରୁ ଦୁଇ ପ୍ରତିଶତ",
  }
  it.each(Object.entries(paper))("%s", (lang, said) => {
    expect(parseDictation(said, lang as Lang)).toEqual({ amount: 30000, fee: 600, months: 12, emi: 2860, lateFee: 250, pct: 2, within: 6 })
  })
})

describe("yes, no and commands", () => {
  const yn: Array<[string, boolean]> = [
    ["হ্যাঁ", true], ["না, লাগবে না", false], ["అవును", true], ["లేదు", false], ["હા", true], ["ના", false],
    ["ਹਾਂ ਜੀ", true], ["ਨਹੀਂ", false], ["അതെ", true], ["ചാർജ് ഉണ്ടാവില്ല", false], ["ହଁ", true], ["ଲାଗିବ ନାହିଁ", false],
  ]
  it.each(yn)("%s → %s", (said, want) => expect(yesNo(said)).toBe(want))
  it("I don't know is not a no", () => {
    for (const s of ["জানি না", "తెలియదు", "ખબર નથી", "ਪਤਾ ਨਹੀਂ", "അറിയില്ല", "ଜାଣିନାହିଁ"]) expect(yesNo(s)).toBeNull()
  })
  it("again, didn't understand, and switching language", () => {
    expect(command("আবার বলুন")?.cmd).toBe("repeat")
    expect(command("మళ్ళీ చెప్పండి")?.cmd).toBe("repeat")
    expect(command("ਸਮਝ ਨਹੀਂ ਆਇਆ")?.cmd).toBe("notUnderstood")
    expect(command("മലയാളം")).toEqual({ cmd: "switchLang", lang: "ml" })
    expect(command("ଓଡ଼ିଆରେ କୁହନ୍ତୁ")).toEqual({ cmd: "switchLang", lang: "or" })
  })
})

describe("every language is complete", () => {
  const t = terms(DEMO_LOAN)
  it("has a pack, five facts, Ask answers and labels", () => {
    expect(LANGS).toHaveLength(11)
    for (const lang of LANGS) {
      const facts = PACKS[lang].facts(t)
      for (const f of FACTS) expect(facts[f].explain.length).toBeGreaterThan(10)
      expect(EXTRA[lang].chips.fee).toBeTruthy()
      expect(answerFor("totalCost", lang, t)).toContain("₹")
    }
  })
  it("Ask hears the question", () => {
    expect(matchIntent("মোট খরচ কত?")).toBe("totalCost")
    expect(matchIntent("ఫిర్యాదు ఎక్కడ చేయాలి")).toBe("complaint")
    expect(matchIntent("વહેલા ચૂકવી શકું?")).toBe("repayEarly")
    expect(matchIntent("ਕਿਸ਼ਤ ਲੇਟ ਹੋ ਜਾਵੇ ਤਾਂ")).toBe("missPayment")
    expect(matchIntent("ഫീസ് എന്തിന് കുറച്ചു")).toBe("fee")
    expect(matchIntent("ଅଭିଯୋଗ କେଉଁଠି କରିବି")).toBe("complaint")
  })
})
