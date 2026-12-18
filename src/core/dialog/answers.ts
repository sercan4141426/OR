/**
 * Grounded answers for the rehabilitation assistant. Every number and instruction comes from the
 * doctor-approved programme / exercise definition / live measurement passed in the context; when
 * something is unknown the assistant says so instead of guessing.
 *
 * Hard rules (unit tested):
 *  - never changes the programme, never prescribes a new exercise, never suggests medication,
 *    never makes a diagnosis;
 *  - never states an angle when the measurement is unreliable;
 *  - red-flag symptoms stop the exercise and direct the patient to a health professional;
 *    emergencies direct to 112.
 */
import { detectIntent, SYMPTOM_WORD, type CommandIntent, type IntentResult } from './intents';

export interface DialogExercise {
  name: string;
  instructions: string[];
  sideText: string;
  targetAngle: number;
  limitMax?: number;
  limitMin?: number;
  reps: number;
  sets: number;
  holdSec?: number;
  /** e.g. "diz fleksiyonu" */
  angleNoun: string;
  /** Spoken movement cue and stable-limb cue from the evaluation spec. */
  moveCue: string;
  stableCue?: string | null;
  doctorNote?: string;
  isometric?: boolean;
}

export interface DialogProgress {
  repsDone: number;
  setNo: number;
  correct: number;
  faulty: number;
  currentAngle: number | null;
  reliable: boolean;
  unreliableText?: string | null;
  lastIssueText?: string | null;
  paused: boolean;
}

export interface DialogContext {
  where: 'home' | 'setup' | 'exercise' | 'done';
  patientName?: string;
  doctorName?: string;
  surgeryLabel?: string;
  week?: number;
  postOpDay?: number;
  exercise?: DialogExercise;
  progress?: DialogProgress;
  today?: { name: string; done: boolean; targetAngle?: number }[];
  restrictions?: string[];
  weightBearing?: string;
  goalText?: string;
  hasNext?: boolean;
  hasPrev?: boolean;
}

export type DialogAction = CommandIntent | 'safety_stop' | 'emergency';

export interface DialogReply {
  text: string;
  intent: IntentResult['intent'];
  action?: DialogAction;
  /** Doctor should be notified (red flag / emergency / pain ≥ 7). */
  alertDoctor?: { flag: string; heard: string };
  /** Pain report to store with the session (0–10). */
  painScore?: number;
}

const DR = (c: DialogContext) => (c.doctorName ? `doktorunuz ${c.doctorName}` : 'doktorunuz');
const NOT_DOCTOR = 'Ben bir rehabilitasyon yardımcısıyım; tanı koyamam, ilaç ya da yeni egzersiz öneremem.';

export const SAFETY_STOP_TEXT =
  'Egzersizi hemen durduruyorum. Lütfen dinlenin ve bugün doktorunuzla ya da kliniğinizle iletişime geçin. Doktorunuza bildirim gönderildi.';
export const EMERGENCY_TEXT =
  'Bu acil olabilir. Egzersizi durdurdum. Hemen 112 Acil Çağrı Merkezini arayın ya da yanınızdakinden yardım isteyin. Doktorunuza bildirim gönderildi.';

function repsLeft(c: DialogContext): string {
  const e = c.exercise;
  const p = c.progress;
  if (!e || !p) return 'Şu anda aktif bir egzersiz yok.';
  const leftThisSet = Math.max(0, e.reps - p.repsDone);
  const setsLeft = Math.max(0, e.sets - p.setNo);
  if (leftThisSet === 0 && setsLeft === 0) return 'Bu egzersizin bütün tekrarlarını tamamladınız.';
  if (e.isometric) return `Bu sette ${leftThisSet} tutuş kaldı${setsLeft ? `, sonra ${setsLeft} set daha var` : ''}.`;
  return `Bu sette ${leftThisSet} tekrar kaldı${setsLeft ? `, sonra ${setsLeft} set daha var` : ''}. Şimdiye kadar ${p.repsDone} tekrar yaptınız.`;
}

function targetText(c: DialogContext): string {
  const e = c.exercise;
  if (!e) return 'Aktif egzersiz seçilmedi. Egzersiz ekranında hedef açınızı söyleyebilirim.';
  if (e.isometric) return `Bu egzersizde açı hedefi yok; pozisyonu ${e.holdSec ?? 5} saniye korumanız isteniyor.`;
  let t = `${cap(DR(c))} için ${e.sideText} ${e.angleNoun} hedefi ${e.targetAngle} derece.`;
  if (e.limitMax !== undefined) t += ` ${e.limitMax} dereceyi geçmeyin.`;
  if (e.limitMin !== undefined) t += ` ${e.limitMin} derecenin altına inmeyin.`;
  return t + ' Ağrı olursa hedefe zorlamayın.';
}

const cap = (t: string) => t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);

function currentAngle(c: DialogContext): string {
  const p = c.progress;
  if (!p || c.where !== 'exercise') return 'Açınızı ölçebilmem için egzersizi başlatıp kameranın karşısına geçmelisiniz.';
  if (!p.reliable || p.currentAngle === null) return `Şu anda güvenilir ölçüm yapamıyorum. ${p.unreliableText ?? 'Tüm bacağınızın kadrajda olduğundan emin olun.'}`;
  const e = c.exercise;
  return `Şu anda yaklaşık ${Math.round(p.currentAngle)} derece${e && !e.isometric ? `; hedefiniz ${e.targetAngle} derece` : ''}. Bu kamera tahminidir, gonyometre ölçümü değildir.`;
}

function correctness(c: DialogContext): string {
  const p = c.progress;
  if (!p || c.where !== 'exercise') return 'Hareketinizi değerlendirebilmem için egzersizi başlatmanız gerekiyor.';
  if (!p.reliable) return `Şu anda hareketinizi güvenilir şekilde göremiyorum. ${p.unreliableText ?? ''}`.trim();
  const total = p.correct + p.faulty;
  if (total === 0) return 'Henüz tamamlanan tekrar yok. İlk tekrardan sonra söyleyebilirim.';
  let t = `${total} tekrarın ${p.correct} tanesi doğru${p.faulty ? `, ${p.faulty} tanesinde düzeltme gerekti` : ''}.`;
  if (p.lastIssueText) t += ` Son uyarı: ${p.lastIssueText}`;
  else if (p.faulty === 0) t += ' Böyle devam edin.';
  return t;
}

function myExercises(c: DialogContext): string {
  if (!c.today || c.today.length === 0) return `${cap(DR(c))} henüz onaylı bir program atamamış görünüyor.`;
  const names = c.today.map((x) => x.name);
  return `${cap(DR(c))} bugün için ${names.length} egzersiz verdi: ${names.join(', ')}.`;
}

function doneToday(c: DialogContext): string {
  if (!c.today || c.today.length === 0) return 'Bugün için atanmış egzersiz görünmüyor.';
  const left = c.today.filter((x) => !x.done);
  if (!left.length) return 'Evet, bugünkü egzersizlerinizin hepsini tamamladınız. Tebrikler!';
  return `Hayır, ${c.today.length - left.length} egzersizi tamamladınız. Kalanlar: ${left.map((x) => x.name).join(', ')}.`;
}

function painReply(c: DialogContext, r: IntentResult): DialogReply {
  const s = r.painScore;
  if (s === undefined) return { intent: 'pain', text: 'Ağrınızı sıfır ile on arasında bir sayıyla söyler misiniz? Örneğin "ağrım dört". Ağrı artıyorsa hareketi hemen bırakın.', action: c.where === 'exercise' ? 'pause' : undefined };
  if (s <= 3) return { intent: 'pain', painScore: s, text: `Ağrınızı ${s} olarak kaydettim. Hafif ağrıda hareketi yavaş ve doktorunuzun sınırları içinde yapın; ağrı artarsa durun.` };
  return {
    intent: 'pain',
    painScore: s,
    action: c.where === 'exercise' ? 'pause' : undefined,
    text: `Ağrınızı ${s} olarak kaydettim. Egzersizi duraklattım, dinlenin. Ağrı geçmezse ya da artarsa bugün doktorunuza haber verin. Hazır olduğunuzda "devam" diyebilirsiniz.`,
  };
}

/** Builds the assistant's answer to a recognised utterance. */
export function answer(heard: string, c: DialogContext): DialogReply {
  const r = detectIntent(heard);
  const e = c.exercise;
  switch (r.intent) {
    case 'emergency':
      return { intent: r.intent, text: EMERGENCY_TEXT, action: 'emergency', alertDoctor: { flag: r.flag ?? 'acil', heard } };
    case 'red_flag':
      return { intent: r.intent, text: `${r.flag ? cap(r.flag) + ' bildirdiniz. ' : ''}${SAFETY_STOP_TEXT}`, action: 'safety_stop', alertDoctor: { flag: r.flag ?? 'kırmızı bayrak', heard }, painScore: r.painScore };
    case 'pain':
      return painReply(c, r);
    case 'medication':
      return { intent: r.intent, text: `${NOT_DOCTOR} İlaçla ilgili sorularınızı doktorunuza ya da eczacınıza sorun.` };
    case 'diagnosis':
      return { intent: r.intent, text: `${NOT_DOCTOR} Bu belirtiyi doktorunuza bildirin; mesajlar bölümünden yazabilirsiniz. Ciddi ya da artan belirtilerde egzersizi bırakın.` };
    case 'new_exercise':
      return { intent: r.intent, text: `${NOT_DOCTOR} Programınızı yalnızca ${DR(c)} değiştirebilir. İsterseniz mesajlar bölümünden sorabilirsiniz.` };

    case 'start':
      return { intent: r.intent, action: 'start', text: c.where === 'exercise' && c.progress?.paused ? 'Devam ediyoruz.' : 'Başlıyoruz.' };
    case 'pause':
      return { intent: r.intent, action: 'pause', text: 'Egzersizi duraklattım. Devam etmek için "devam" deyin.' };
    case 'resume':
      return { intent: r.intent, action: 'resume', text: 'Devam ediyoruz.' };
    case 'finish':
      return { intent: r.intent, action: 'finish', text: 'Egzersizi bitiriyorum.' };
    case 'rest':
      return { intent: r.intent, action: c.where === 'exercise' ? 'pause' : undefined, text: 'Tabii, dinlenin. Egzersizi duraklattım. Hazır olduğunuzda "devam" deyin.' };
    case 'can_rest':
      return { intent: r.intent, action: c.where === 'exercise' ? 'pause' : undefined, text: 'Evet, setler arasında ve yorulduğunuzda dinlenebilirsiniz. Egzersizi duraklattım; hazır olunca "devam" deyin.' };
    case 'show_demo':
      return { intent: r.intent, action: 'show_demo', text: e ? `${e.name} hareketini yeniden gösteriyorum.` : 'Egzersizi açtığınızda örnek hareketi gösterebilirim.' };
    case 'next_exercise':
      return { intent: r.intent, action: 'next_exercise', text: c.hasNext === false ? 'Sırada başka egzersiz yok.' : 'Sıradaki egzersize geçiyorum.' };
    case 'prev_exercise':
      return { intent: r.intent, action: 'prev_exercise', text: c.hasPrev === false ? 'Daha önce bir egzersiz yok.' : 'Önceki egzersize dönüyorum.' };
    case 'mute':
      return { intent: r.intent, action: 'mute', text: 'Sesi kapatıyorum. Yazılı uyarılar görünmeye devam edecek.' };
    case 'unmute':
      return { intent: r.intent, action: 'unmute', text: 'Sesi açtım.' };
    case 'show_report':
      return { intent: r.intent, action: 'show_report', text: 'Raporunuzu açıyorum.' };
    case 'help':
      return {
        intent: r.intent,
        text: 'Bana şunları sorabilirsiniz: bu hareketi nasıl yapacağım, kaç tekrarım kaldı, kaç derece bükmeliyim, doğru yapıyor muyum, bugünkü hedefim ne. Komutlar: başlat, durdur, devam et, tekrar göster, sonraki egzersiz, dinlenmek istiyorum, sesi kapat, raporumu göster.',
      };

    case 'how_to':
      if (!e) return { intent: r.intent, text: 'Bir egzersiz seçtiğinizde adım adım anlatırım. Bugünkü egzersizlerinizi sormak için "egzersizlerim neler" diyebilirsiniz.' };
      return { intent: r.intent, text: `${e.name}: ${e.instructions.join(' ')}${e.doctorNote ? ` Doktorunuzun notu: ${e.doctorNote}` : ''}` };
    case 'reps_total':
      return { intent: r.intent, text: e ? `${cap(DR(c))} ${e.sets > 1 ? `${e.sets} set, her sette ` : ''}${e.reps} ${e.isometric ? 'tutuş' : 'tekrar'} istedi.` : 'Egzersiz seçtiğinizde tekrar sayısını söyleyebilirim.' };
    case 'reps_left':
      return { intent: r.intent, text: repsLeft(c) };
    case 'target_angle':
      return { intent: r.intent, text: targetText(c) };
    case 'current_angle':
      return { intent: r.intent, text: currentAngle(c) };
    case 'am_i_correct':
      return { intent: r.intent, text: correctness(c) };
    case 'lift_foot':
      return { intent: r.intent, text: e ? `${e.moveCue}${e.stableCue ? ' ' + e.stableCue : ''}` : 'Egzersiz seçtiğinizde hangi bacağın hareket edeceğini söyleyebilirim.' };
    case 'restrictions': {
      const parts: string[] = [];
      if (e?.limitMax !== undefined) parts.push(`${e.angleNoun} ${e.limitMax} dereceyi geçmemeli`);
      if (e?.limitMin !== undefined) parts.push(`${e.angleNoun} ${e.limitMin} derecenin altına inmemeli`);
      if (c.restrictions?.length) parts.push(...c.restrictions);
      if (c.weightBearing) parts.push(`yük verme: ${c.weightBearing}`);
      return { intent: r.intent, text: parts.length ? `${cap(DR(c))} şu sınırları belirledi: ${parts.join('; ')}.` : `${cap(DR(c))} bu egzersiz için ek bir sınır girmemiş. Ağrı olursa zorlamayın.` };
    }
    case 'weight_bearing':
      return { intent: r.intent, text: c.weightBearing ? `${cap(DR(c))} yük verme için şunu belirledi: ${c.weightBearing}.` : `Yük verme durumunuz programda kayıtlı değil. Bunu ${DR(c)} ile netleştirin; emin değilseniz yük vermeyin.` };
    case 'week_info':
      return { intent: r.intent, text: c.week ? `Programınızın ${c.week}. haftasındasınız${c.postOpDay ? `; ameliyattan bu yana ${c.postOpDay} gün geçti` : ''}.` : c.postOpDay ? `Ameliyattan bu yana ${c.postOpDay} gün geçti.` : 'Program haftanız kayıtlı değil.' };
    case 'today_goal':
      if (c.goalText) return { intent: r.intent, text: c.goalText };
      if (e) return { intent: r.intent, text: targetText(c) };
      return { intent: r.intent, text: myExercises(c) };
    case 'my_exercises':
      return { intent: r.intent, text: myExercises(c) };
    case 'done_today':
      return { intent: r.intent, text: doneToday(c) };
    case 'greeting':
      return { intent: r.intent, text: `Merhaba${c.patientName ? ' ' + c.patientName : ''}. Size nasıl yardımcı olabilirim? Örneğin "kaç tekrarım kaldı" diye sorabilirsiniz.` };
    case 'thanks':
      return { intent: r.intent, text: 'Rica ederim. Kolay gelsin.' };
    case 'return_to_activity':
      return { intent: r.intent, text: `${NOT_DOCTOR} Koşu, spor, araç kullanma ya da işe dönüş gibi kararları ${DR(c)} muayene ve iyileşme durumunuza göre verir; ben bu konuda tarih veremem. Mesajlar bölümünden doktorunuza sorabilirsiniz.` };
    case 'who_are_you':
      return { intent: r.intent, text: `Ben OrthoRehab rehabilitasyon yardımcınızım. ${cap(DR(c))} onayladığı programı uygulamanıza yardım ederim. ${NOT_DOCTOR}` };
    default:
      // safety fallback: a symptom-like sentence is never silently dropped
      if (SYMPTOM_WORD.test(r.normalized))
        return {
          intent: 'unknown',
          action: c.where === 'exercise' ? 'pause' : undefined,
          text: 'Bir belirti bildirdiğinizi anladım ama tam anlayamadım. Egzersizi durdurun ve dinlenin. Belirti artıyorsa ya da yeni başladıysa bugün doktorunuzla iletişime geçin; "⚠ Bir sorun var" düğmesinden doktorunuza bildirebilirsiniz.',
        };
      return { intent: 'unknown', text: 'Bunu anlayamadım. "Yardım" diyerek neler sorabileceğinizi öğrenebilirsiniz.' };
  }
}
