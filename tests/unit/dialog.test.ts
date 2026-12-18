import { describe, expect, it } from 'vitest';
import { detectIntent, painScoreOf, normalize } from '../../src/core/dialog/intents';
import { answer, type DialogContext } from '../../src/core/dialog/answers';

const ex: DialogContext = {
  where: 'exercise',
  patientName: 'Ayşe',
  doctorName: 'Dr. Sercan Oktar',
  surgeryLabel: 'Total diz protezi',
  week: 3,
  exercise: {
    name: 'Topuk Kaydırma',
    instructions: ['Sırtüstü uzanın.', 'Topuğunuzu kalçanıza doğru kaydırın.'],
    sideText: 'sağ',
    targetAngle: 90,
    limitMax: 100,
    reps: 10,
    sets: 2,
    angleNoun: 'diz fleksiyonu',
    moveCue: 'Sağ topuğunuzu kalçanıza doğru kaydırın.',
    stableCue: 'Sol bacağınızı sabit tutun.',
  },
  progress: { repsDone: 4, setNo: 1, correct: 3, faulty: 1, currentAngle: 72.4, reliable: true, paused: false, lastIssueText: 'Sol bacağınızı sabit tutun.' },
  today: [
    { name: 'Topuk Kaydırma', done: false },
    { name: 'Quadriceps Kasılması', done: true },
  ],
};

// The 12 example questions from the specification, plus STT-style variants without Turkish characters.
const CASES: [string, string][] = [
  ['Bu hareketi nasıl yapacağım?', 'how_to'],
  ['bu hareketi nasil yapacagim', 'how_to'],
  ['Kaç tekrar yapmam gerekiyor?', 'reps_total'],
  ['Dizimi kaç derece bükmeliyim?', 'target_angle'],
  ['Hareketi doğru yapıyor muyum?', 'am_i_correct'],
  ['Ayağımı kaldırmalı mıyım?', 'lift_foot'],
  ['Kaç tekrarım kaldı?', 'reps_left'],
  ['kac tekrarim kaldi', 'reps_left'],
  ['Bugünkü hedefim nedir?', 'today_goal'],
  ['Biraz dinlenebilir miyim?', 'can_rest'],
  ['Egzersizi tekrar gösterir misin?', 'show_demo'],
  ['Dizim ağrıyor, ne yapmalıyım?', 'pain'],
  ['Doktorum bana hangi egzersizleri verdi?', 'my_exercises'],
  ['Bugünkü egzersizlerimi tamamladım mı?', 'done_today'],
  // commands
  ['Başlat', 'start'],
  ['Durdur', 'pause'],
  ['dur', 'pause'],
  ['Devam et', 'resume'],
  ['Tekrar göster', 'show_demo'],
  ['Sonraki egzersize geç', 'next_exercise'],
  ['Önceki egzersize dön', 'prev_exercise'],
  ['Dinlenmek istiyorum', 'rest'],
  ['Sesi kapat', 'mute'],
  ['Bugünkü raporumu göster', 'show_report'],
  ['şu an kaç derece', 'current_angle'],
  ['açım kaç', 'current_angle'],
  ['kaçıncı haftadayım', 'week_info'],
  ['ağrı kesici alabilir miyim', 'medication'],
  ['başka bir egzersiz önerir misin', 'new_exercise'],
  ['merhaba', 'greeting'],
];

describe('intent recognition (Turkish, STT-robust)', () => {
  for (const [q, want] of CASES) it(`"${q}" -> ${want}`, () => expect(detectIntent(q).intent).toBe(want));

  it('folds Turkish characters', () => expect(normalize('Dizimi KAÇ derece büküyorum?').ascii).toContain('dizimi kac derece bukuyorum'));
  it('unknown speech is reported as unknown, not guessed', () => expect(detectIntent('masanın üstündeki bardak').intent).toBe('unknown'));
});

describe('safety first', () => {
  const RED: string[] = ['Dizim çok ağrıyor durdur', 'düştüm', 'baldırım şişti ve ağrıyor', 'yaramdan akıntı geliyor', 'ateşim var', 'ayağım uyuştu', 'dizimde bir şey koptu', 'ağrım 8', 'ağrım on üzerinden dokuz'];
  for (const q of RED) it(`red flag: "${q}"`, () => expect(detectIntent(q).intent).toBe('red_flag'));
  const EMERG = ['nefes alamıyorum', 'göğsüm ağrıyor', 'bayılacak gibiyim'];
  for (const q of EMERG) it(`emergency: "${q}"`, () => expect(detectIntent(q).intent).toBe('emergency'));

  it('red flag stops the exercise and alerts the doctor', () => {
    const r = answer('baldırım şişti', ex);
    expect(r.action).toBe('safety_stop');
    expect(r.alertDoctor?.flag).toMatch(/baldır/);
    expect(r.text).toMatch(/doktor/);
  });
  it('emergency directs to 112', () => {
    const r = answer('nefes alamıyorum', ex);
    expect(r.action).toBe('emergency');
    expect(r.text).toMatch(/112/);
  });
  it('pain without a score asks for 0–10 and pauses', () => {
    const r = answer('dizim ağrıyor', ex);
    expect(r.action).toBe('pause');
    expect(r.text).toMatch(/sıfır ile on/);
  });
  it('mild pain is recorded, no stop', () => {
    const r = answer('ağrım 2', ex);
    expect(r.painScore).toBe(2);
    expect(r.action).toBeUndefined();
  });
  it('never suggests medication, diagnosis or new exercises', () => {
    for (const q of ['ağrı kesici alabilir miyim', 'enfeksiyon mu var', 'başka egzersiz ver', 'koşabilir miyim']) {
      const t = answer(q, ex).text;
      expect(t).toMatch(/tanı koyamam/);
      expect(t).not.toMatch(/\d+ ?mg|parol|majezik|tablet/i);
    }
  });
});

describe('grounded answers', () => {
  it('reps left come from live progress', () => expect(answer('kaç tekrarım kaldı', ex).text).toMatch(/6 tekrar kaldı.*1 set daha/));
  it('target and limit come from the doctor programme', () => {
    const t = answer('dizimi kaç derece bükmeliyim', ex).text;
    expect(t).toMatch(/90 derece/);
    expect(t).toMatch(/100 dereceyi geçmeyin/);
  });
  it('current angle is given only when reliable, and labelled as estimate', () => {
    expect(answer('açım kaç', ex).text).toMatch(/72 derece.*gonyometre/);
    const unrel = answer('açım kaç', { ...ex, progress: { ...ex.progress!, reliable: false, unreliableText: 'Kameraya biraz daha yaklaşın.' } }).text;
    expect(unrel).not.toMatch(/\d+ derece/);
    expect(unrel).toMatch(/yaklaşın/);
  });
  it('correctness summary uses the engine verdicts', () => expect(answer('doğru yapıyor muyum', ex).text).toMatch(/4 tekrarın 3 tanesi doğru/));
  it('done today lists what is left', () => expect(answer('bugünkü egzersizlerimi tamamladım mı', ex).text).toMatch(/Kalanlar: Topuk Kaydırma/));
  it('how to reads the exercise instructions', () => expect(answer('nasıl yapacağım', ex).text).toMatch(/Topuğunuzu kalçanıza/));
  it('lift foot answer names moving and stable limb', () => expect(answer('ayağımı kaldırmalı mıyım', ex).text).toMatch(/Sağ topuğunuzu.*Sol bacağınızı sabit/));
  it('rest pauses', () => expect(answer('dinlenmek istiyorum', ex).action).toBe('pause'));
  it('missing info is admitted, not invented', () => expect(answer('yük verebilir miyim', ex).text).toMatch(/kayıtlı değil/));
  it('pain score parsing', () => {
    expect(painScoreOf(normalize('ağrım 7').ascii)).toBe(7);
    expect(painScoreOf(normalize('10 üzerinden 6 ağrı').ascii)).toBe(6);
    expect(painScoreOf(normalize('ağrım dört').ascii)).toBe(4);
    expect(painScoreOf(normalize('dizimi 90 derece büktüm').ascii)).toBeUndefined();
  });
});

describe('UX review regressions', () => {
  it('a question containing "başla" never starts the session', () => {
    for (const q of ['Koşuya ne zaman başlayabilirim?', 'koşuya ne zaman başlayabilirim', 'işe ne zaman başlarım', 'egzersize ne zaman başlamalıyım']) {
      const r = answer(q, ex);
      expect(r.action, q).toBeUndefined();
    }
    expect(answer('Koşuya ne zaman başlayabilirim?', ex).text).toMatch(/doktorunuz/);
  });
  it('a long sentence or question with "rapor"/"bitir" does not end the session', () => {
    expect(answer('raporumda ne yazıyor acaba bana anlatır mısın', ex).action).toBeUndefined();
    expect(answer('egzersizi ne zaman bitireceğim', ex).action).toBeUndefined();
  });
  it('short imperative commands still work', () => {
    expect(answer('başlat', ex).action).toBe('start');
    expect(answer('bitir', ex).action).toBe('finish');
    expect(answer('raporumu göster', ex).action).toBe('show_report');
  });
  it('limb swelling + redness is a red flag', () => {
    for (const q of ['bacağım şişti ve kızardı', 'dizim kızardı', 'ayağım morardı', 'ameliyat yeri sıcak ve şiş']) expect(detectIntent(q).intent, q).toBe('red_flag');
  });
  it('unrecognised symptom sentence is not dropped: pauses and advises', () => {
    const r = answer('bir tuhaf sertleşme gibi bir şey var', ex);
    expect(r.action).toBe('pause');
    expect(r.text).toMatch(/doktorunuzla/);
  });
});
