/**
 * Turkish intent recognition for the rehabilitation assistant (offline, rule based, no paid
 * service). Robust to typical speech-to-text output: missing Turkish characters, no
 * punctuation, extra filler words. Pure and unit tested.
 *
 * Order matters: SAFETY (red flags) is always checked first, so "dizim çok ağrıyor, durdur"
 * is handled as a safety event, not as a simple pause.
 */

export type CommandIntent =
  | 'start'
  | 'pause'
  | 'resume'
  | 'finish'
  | 'show_demo'
  | 'next_exercise'
  | 'prev_exercise'
  | 'rest'
  | 'mute'
  | 'unmute'
  | 'show_report'
  | 'help';

export type QuestionIntent =
  | 'how_to'
  | 'reps_total'
  | 'reps_left'
  | 'target_angle'
  | 'current_angle'
  | 'am_i_correct'
  | 'lift_foot'
  | 'today_goal'
  | 'my_exercises'
  | 'done_today'
  | 'restrictions'
  | 'weight_bearing'
  | 'week_info'
  | 'can_rest'
  | 'pain'
  | 'medication'
  | 'diagnosis'
  | 'new_exercise'
  | 'greeting'
  | 'thanks'
  | 'who_are_you'
  | 'return_to_activity';

export type SafetyIntent = 'emergency' | 'red_flag';

export type Intent = CommandIntent | QuestionIntent | SafetyIntent | 'unknown';

export interface IntentResult {
  intent: Intent;
  kind: 'command' | 'question' | 'safety' | 'unknown';
  /** Pain score 0–10 if the patient said one. */
  painScore?: number;
  /** Which red flag matched (for the doctor alert). */
  flag?: string;
  normalized: string;
}

/** Lower-case, Turkish-aware, punctuation stripped, plus an ASCII-folded copy. */
export function normalize(text: string): { tr: string; ascii: string } {
  const tr = ' ' + text.toLocaleLowerCase('tr').replace(/[.,!?;:"'’()]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const ascii = tr.replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/î/g, 'i');
  return { tr, ascii };
}

/** Patterns are written in ASCII-folded form and matched against the folded text. */
type Rule = [Intent, RegExp[]];

// Emergencies: advise calling 112 immediately.
const EMERGENCY: [string, RegExp][] = [
  ['nefes darlığı', /nefes (alamiyorum|darligi|daraliyor|alamadim|almakta zorlan)|nefesim (daraliyor|kesiliyor|yetmiyor)/],
  ['göğüs ağrısı', /gogsum(de)? (agri|sanci|sikisma|batma)|gogus agrisi|gogsum agriyor|gogsumde baski/],
  ['bilinç / bayılma', /bayil(dim|acak|iyorum)|bayginlik|gozum karariyor|bilincim/],
  ['yoğun kanama', /cok kan(iyor|ama)|kanama durmuyor|kan (akiyor|geliyor)/],
];

// Red flags: stop the exercise, contact the doctor today; doctor is alerted.
const RED_FLAG: [string, RegExp][] = [
  ['düşme', /dustum|duserek|yere dus|kaydim dustum|dusme/],
  ['baldır ağrısı / şişliği', /baldir(im)?(da)? (agri|sis|sert|hassas|kizar)|baldirim (agriyor|sisti|sislik)|bacak arkas(i|im) (agri|sis)/],
  ['şişlik ve kızarıklık', /(bacag|diz|ayag|baldir|kol|omuz|omz|kalca|bilek|ameliyat yeri)[a-z]* .*(sisti|sisiyor|sislik|kizardi|kizarik|kizariyor|morardi|sicak|sertlesti)/],
  ['ani / artan şişlik', /(cok|asiri|birden|ani|giderek) sis(ti|lik|iyor|kinlik)|sisligi? art|sislik artti|morardi/],
  ['yara sorunu', /yara(m|mdan|dan|da|mda)? .*(akinti|akiyor|kizar|acildi|iltihap|kotu koku|sicak)|dikis(ler)? (acildi|patladi)|irin/],
  ['ateş', /\bates(im)? (var|cikti|yukseldi)|atesim|titreme(m)? (var|nobet)/],
  ['uyuşma / his kaybı', /uyus(tu|ma|uyor)|his(sizlik| kaybi)|hissetmiyorum|karinca(lanma|laniyor)/],
  ['kopma / boşalma hissi', /(bir sey|bisey) (koptu|atti)|cit sesi|kop(tu|ma) hissi|dizim (bosaldi|kaydi|cikti)|omzum cikti|yerinden cikti/],
  ['şiddetli ağrı', /(cok|asiri|dayanilmaz|siddetli|korkunc|berbat|feci) (agri|aci|agriyor|aciyor)|agrim (cok|dayanilmaz)|agridan (duramiyorum|olu)|cok kotu agri/],
];

const RULES: Rule[] = [
  // ---- refusals (must win over "how/what" questions) ----
  ['medication', [/ilac|agri kesici|parol|majezik|aspirin|antibiyotik|hap (al|ic)|krem sur|igne|dozu?/]],
  ['diagnosis', [/(neyim var|hastaligim ne|enfeksiyon mu|kirik mi|koptu mu|normal mi bu (sislik|agri)|tani)/]],
  ['new_exercise', [/(baska|yeni|ekstra|ek) (bir )?egzersiz (ver|oner|yapayim|yapabilir)|(hangi|ne) egzersiz(i)? (eklemeliyim|yapmaliyim ekstra)|kosabilir miyim|spor yapabilir miyim|agirlik kaldirabilir/]],

  // ---- commands ----
  ['mute', [/sesi? (kapat|kis|sustur)|sessiz(e al)?|sus\b|konusma(yi)? (kes|birak)/]],
  ['unmute', [/sesi? (ac|geri ac|yukselt)|tekrar konus/]],
  ['show_report', [/rapor(um|umu|u)?|sonuclarim(i)?|ilerlememi? goster|gelisimim/]],
  ['show_demo', [/(tekrar|bir daha|yeniden) goster|nasil yapildigini goster|ornegi? goster|videoyu? (goster|ac|oynat)|egzersizi goster/]],
  ['prev_exercise', [/onceki (egzersiz|harekete?)|geri (don|git)|bir onceki/]],
  ['next_exercise', [/sonraki (egzersiz|hareket)|siradaki|diger egzersiz|(egzersize|harekete) gec|\bgec\b|atla/]],
  ['finish', [/\bbitir|sonlandir|egzersizi kapat|cikis yap|bitti\b/]],
  ['rest', [/dinlenmek istiyorum|mola ver|biraz dinlen(eyim|ecegim)|yoruldum/]],
  ['can_rest', [/dinlenebilir miyim|mola verebilir miyim|ara verebilir miyim|dinlensem olur mu/]],
  ['resume', [/devam( et|edelim|ediyorum)?\b|kaldigimiz yerden/]],
  ['pause', [/\bdur\b|durdur|duraklat|bekle\b|ara ver\b/]],
  ['start', [/\bbasla|baslat|hadi baslayalim|egzersize basla/]],
  ['help', [/yardim|komutlar|ne sorabilirim|neler yapabilirsin/]],

  // ---- questions ----
  ['reps_left', [/kac (tekrar|tane)(im)? kaldi|ne kadar kaldi|daha kac|kalan tekrar|kac tekrar daha/]],
  ['reps_total', [/kac (tekrar|kere|kez|defa|set)|tekrar sayisi|kac tane yap/]],
  ['current_angle', [/(su an|simdi|suanki|su anki) (kac derece|acim|acisi)|acim kac|kac dereceye? (geldim|ulastim|buktum)|ne kadar buk(tum|ebildim)/]],
  ['target_angle', [/kac derece|hedef aci|ne kadar buk(meliyim|ecegim|mem)|ne kadar (kaldir|ac)(mali|acak)|aci hedef/]],
  ['am_i_correct', [/dogru (yapiyor|mu yap|muyum)|dogru mu|yanlis mi yap|hareket(im)? (dogru|nasil)|iyi gidiyor mu|nasil gidiyor/]],
  ['lift_foot', [/ayag(imi|im) (kaldir|yerden|yerde)|topug(umu|um) (kaldir|yerden)|bacag(imi|im) (kaldir|yerden)|ayak (yerde|kalk)/]],
  ['restrictions', [/sinir(im|lar)?|kisitla|en fazla|asmamam|yasak|yapmamam gereken|dikkat etmem gereken/]],
  ['weight_bearing', [/yuk ver|basabilir miyim|ust(u|une) bas|koltuk degnegi|yurume/]],
  ['week_info', [/kacinci (hafta|gun)|ameliyattan (beri|sonra) kac|hangi (hafta|donem|asama)/]],
  ['done_today', [/(bugun(ku)?|bugunun) .*(tamamla|bitir)|tamamladim mi|bitirdim mi|hepsini yaptim mi/]],
  ['my_exercises', [/hangi egzersiz|egzersizlerim (ne|neler)|programim(da)? (ne|neler)|doktorum .*(egzersiz|verdi)|bugun ne yapacagim/]],
  ['today_goal', [/bugunku hedef|hedefim (ne|nedir)|bu haftaki hedef|hedef(im)?\b/]],
  ['how_to', [/nasil yap|nasil yapacag|nasil yapilir|ne yapmam gerek|anlat|acikla|tarif et|hareketi? (nasil|ne)/]],
  ['pain', [/agri|aci(yor|di)|sizl|zonkl|bat(iyor|ma)|rahatsiz/]],
  ['who_are_you', [/sen kimsin|kimsin|adin ne|sen ne(sin)?\b/]],
  ['thanks', [/tesekkur|sagol|eyvallah|cok iyi/]],
  ['greeting', [/merhaba|selam|gunaydin|iyi aksamlar|iyi gunler/]],
];

const KIND: Record<string, IntentResult['kind']> = {
  start: 'command', pause: 'command', resume: 'command', finish: 'command', show_demo: 'command', next_exercise: 'command', prev_exercise: 'command', rest: 'command', mute: 'command', unmute: 'command', show_report: 'command', help: 'command',
  emergency: 'safety', red_flag: 'safety', unknown: 'unknown',
};

const NUM_WORDS: Record<string, number> = { sifir: 0, bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10 };

/** Pain score from "ağrım 7", "10 üzerinden 8", "ağrım yedi" (0–10), if present. */
export function painScoreOf(ascii: string): number | undefined {
  if (!/agri|aci|puan|uzerinden/.test(ascii)) return undefined;
  const m = ascii.match(/\b(10|[0-9])\b(?! derece)/g);
  if (m) {
    const vals = m.map(Number).filter((v) => v >= 0 && v <= 10);
    // "10 üzerinden 7" -> 7
    if (/10 uzerinden/.test(ascii) && vals.length > 1) return vals.find((v, i) => !(v === 10 && i === vals.indexOf(10))) ?? vals[vals.length - 1];
    if (vals.length) return vals[vals.length - 1];
  }
  for (const [w, v] of Object.entries(NUM_WORDS)) if (new RegExp(`(agri(m|si)?|puan(im)?|aci(m)?) ${w}\\b|\\b${w} (puan|uzerinden)`).test(ascii)) return v;
  return undefined;
}

/** Turkish question markers: such sentences are never executed as commands. */
const QUESTION = /\b(mi|mı|mu|mü|miyim|miyiz|misin|musun|mıyım|muyum)\b|\b(ne zaman|nasil|neden|niye|kac|hangi|ne kadar)\b|\?/;
/** Commands that change or end the session; harmless ones (pause, show demo, mute) are not gated. */
const COMMAND_INTENTS = new Set(['start', 'resume', 'finish', 'next_exercise', 'prev_exercise', 'show_report']);
/** Commands that change the session must be short imperative phrases (≤ 5 words). */
const MAX_COMMAND_WORDS = 5;
/** Symptom words: an unrecognised sentence containing them is not ignored (safety fallback). */
export const SYMPTOM_WORD = /sis|kizar|morar|agri|aci|uyus|kanam|ates|nefes|dus(tum|me)|bayil|akinti|iltihap|sanci|zonk|sertles/;

export function detectIntent(text: string): IntentResult {
  const { ascii } = normalize(text);
  const base = { normalized: ascii.trim() };
  for (const [flag, re] of EMERGENCY) if (re.test(ascii)) return { ...base, intent: 'emergency', kind: 'safety', flag };
  const painScore = painScoreOf(ascii);
  for (const [flag, re] of RED_FLAG) if (re.test(ascii)) return { ...base, intent: 'red_flag', kind: 'safety', flag, painScore };
  if (painScore !== undefined && painScore >= 7) return { ...base, intent: 'red_flag', kind: 'safety', flag: `ağrı ${painScore}/10`, painScore };
  const isQuestion = QUESTION.test(normalize(text).tr) || QUESTION.test(ascii);
  const words = ascii.trim().split(' ').filter(Boolean).length;
  if (/(kos|spor|araba|arac kullan|ise don|ise basla|merdiven|yuzme|bisiklet|futbol|maca|antrenman|yuruyuse|seyahat)/.test(ascii) && (isQuestion || /ne zaman|zaman|ne vakit/.test(ascii)))
    return { ...base, intent: 'return_to_activity', kind: 'question' };
  for (const [intent, res] of RULES) {
    if (!res.some((re) => re.test(ascii))) continue;
    // a question that merely contains a command word ("ne zaman başlayabilirim?") is not a command
    if (COMMAND_INTENTS.has(intent) && (isQuestion || words > MAX_COMMAND_WORDS)) continue;
    return { ...base, intent, kind: KIND[intent] ?? 'question', painScore };
  }
  return { ...base, intent: 'unknown', kind: 'unknown' };
}
