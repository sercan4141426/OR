/**
 * DRAFT post-operative / post-fracture rehabilitation protocol outlines.
 *
 * TASLAK – doktor onayı gerekir. These are literature-informed outlines prepared for clinician
 * review. They are NOT clinical recommendations, are not used by any patient-facing code path
 * and must never be shown to a patient before the treating surgeon has edited and approved them.
 * Every numeric value (weeks, degrees, weight-bearing) varies with the surgical technique,
 * fixation, bone/tissue quality, concomitant procedures and the surgeon's preference.
 *
 * Exercise ids are restricted to the existing library (src/core/exercises.ts). When no existing
 * exercise fits a phase (e.g. wrist ROM after distal radius fracture) the list is left empty or
 * only contains adjacent-joint exercises; missing exercises are listed in DOCTOR_AGENT_REPORT.md.
 */
import type { ExerciseId } from '../exercises';

export type DraftStatus = 'TASLAK – doktor onayı gerekir';

export interface RomTarget {
  joint: string;
  motion: string;
  /** Goal to reach by the end of the phase (deg). */
  targetDeg?: number;
  /** Safety ceiling that must not be exceeded during the phase (deg). */
  maxDeg?: number;
}

export interface ProtocolPhase {
  name: string;
  /** [fromWeek, toWeek) after surgery / injury. */
  weeks: [number, number];
  goals: string[];
  romTargets?: RomTarget[];
  weightBearing: string;
  exercises: ExerciseId[];
  avoid: string[];
  progressionCriteria: string[];
}

export interface ProtocolDraft {
  id: string;
  surgery: string;
  label: string;
  phases: ProtocolPhase[];
  redFlags: string[];
  sources: string[];
  status: DraftStatus;
}

const STATUS: DraftStatus = 'TASLAK – doktor onayı gerekir';

/** Red flags common to all lower-limb surgery / fracture patients. */
const LOWER_LIMB_RED_FLAGS = [
  'Baldırda tek taraflı ağrı, şişlik, kızarıklık veya ısı artışı (DVT şüphesi)',
  'Ani nefes darlığı, göğüs ağrısı, çarpıntı (pulmoner emboli şüphesi – acil)',
  'Ateş > 38 °C, yarada kızarıklık, akıntı, kötü koku veya yara ayrışması (enfeksiyon şüphesi)',
  'Ayakta yeni gelişen uyuşma, karıncalanma, soğukluk, renk değişikliği veya ayağı oynatamama (nörovasküler)',
  'Egzersizle geçmeyen, giderek artan veya istirahatte ağrı (NRS ≥ 7/10)',
  'Ani hareket açıklığı kaybı, eklemde kilitlenme, boşalma hissi veya duyulan "pop" sesi',
];

const UPPER_LIMB_RED_FLAGS = [
  'Ateş > 38 °C, yarada kızarıklık, akıntı veya yara ayrışması (enfeksiyon şüphesi)',
  'Elde/parmaklarda yeni gelişen uyuşma, soğukluk, renk değişikliği veya parmakları oynatamama',
  'Alçı/atel içinde giderek artan, istirahatle geçmeyen ağrı (kompartman sendromu şüphesi – acil)',
  'Orantısız ağrı, ciltte renk/ısı/terleme değişikliği, parlak ödem (kompleks bölgesel ağrı sendromu şüphesi)',
  'Ani güç kaybı veya kolu kaldıramama (onarım yetmezliği şüphesi)',
];

export const PROTOCOL_DRAFTS: ProtocolDraft[] = [
  // ---------------------------------------------------------------- Total knee arthroplasty
  {
    id: 'tka',
    surgery: 'tka',
    label: 'Total diz protezi (TKA)',
    phases: [
      {
        name: 'Faz 1 · Erken postoperatif',
        weeks: [0, 2],
        goals: ['Tam pasif ekstansiyon (0°)', 'Diz fleksiyonu ≥ 90°', 'Kuadriseps aktivasyonu (ekstansiyon kaybı olmadan SLR)', 'Yardımcı cihazla bağımsız transfer ve yürüme', 'Ödem ve ağrı kontrolü'],
        romTargets: [
          { joint: 'diz', motion: 'ekstansiyon', targetDeg: 0 },
          { joint: 'diz', motion: 'fleksiyon', targetDeg: 90 },
        ],
        weightBearing: 'Genellikle yürüteç/koltuk değneği ile tolere edildiği kadar tam yük (WBAT) – cerraha göre değişir',
        exercises: ['ankle_pumps', 'quad_set', 'heel_prop', 'heel_slide', 'straight_leg_raise', 'short_arc_quad'],
        avoid: ['Diz altına yastık koyarak uzun süre yatmak (fleksiyon kontraktürü)', 'Ağrıya rağmen zorlayıcı pasif germe', 'Yara iyileşmeden diz çökmek'],
        progressionCriteria: ['Ekstansiyon kaybı ≤ 5°', 'Fleksiyon ≥ 90°', 'Ekstansiyon kaybı olmadan SLR', 'Ağrı ≤ 4/10, ödem kontrol altında'],
      },
      {
        name: 'Faz 2 · Hareket ve fonksiyon',
        weeks: [2, 6],
        goals: ['Fleksiyon ≥ 110°', 'Yardımcı cihazı azaltma', 'Merdiven çıkıp inme', 'Kapalı kinetik zincir kuvvetlendirme'],
        romTargets: [
          { joint: 'diz', motion: 'ekstansiyon', targetDeg: 0 },
          { joint: 'diz', motion: 'fleksiyon', targetDeg: 110 },
        ],
        weightBearing: 'Tolere edildiği kadar tam yük; yürüme paterni düzeldikçe destek azaltılır',
        exercises: ['heel_slide', 'knee_extension_seated', 'straight_leg_raise', 'sit_to_stand', 'mini_squat', 'heel_raise', 'hip_abduction_standing', 'knee_flexion_standing'],
        avoid: ['Derin çömelme', 'Ani dönme/pivot', 'Koşma ve sıçrama'],
        progressionCriteria: ['Fleksiyon ≥ 105–110°', 'Topallamadan yürüme', 'Kollar desteksiz oturup kalkma'],
      },
      {
        name: 'Faz 3 · Kuvvet ve dayanıklılık',
        weeks: [6, 12],
        goals: ['Fonksiyonel ROM (≥ 115–120°)', 'Kuadriseps kuvvetinde artış', 'Denge ve basamak kontrolü'],
        romTargets: [{ joint: 'diz', motion: 'fleksiyon', targetDeg: 120 }],
        weightBearing: 'Tam yük',
        exercises: ['mini_squat', 'step_up', 'sit_to_stand', 'single_leg_balance', 'heel_raise', 'wall_sit', 'hip_abduction_standing', 'glute_bridge'],
        avoid: ['Yüksek darbeli aktiviteler (koşu, sıçrama) – cerrah onayı olmadan'],
        progressionCriteria: ['Simetrik yürüme', 'Tek ayak denge ≥ 10 sn', 'Cerrah kontrolü'],
      },
    ],
    redFlags: [...LOWER_LIMB_RED_FLAGS, 'Haftalar içinde fleksiyonda ilerleme olmaması veya geriye gidiş (artrofibrozis – manipülasyon zamanlaması için cerraha bildirin)'],
    sources: ['AAOS Clinical Practice Guideline: Surgical Management of Osteoarthritis of the Knee (kaynak sürümü doğrulanmalı)', 'Kurum içi TKA rehabilitasyon protokolü (doktor tarafından eklenmeli)'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Total hip arthroplasty
  {
    id: 'tha',
    surgery: 'tha',
    label: 'Total kalça protezi (THA) – cerrahi yaklaşım mutlaka belirtilmeli',
    phases: [
      {
        name: 'Faz 1 · Koruma ve erken mobilizasyon',
        weeks: [0, 6],
        goals: ['Kalça önlemlerine uyumla bağımsız transfer', 'Yardımcı cihazla güvenli yürüme', 'Gluteal ve kuadriseps aktivasyonu'],
        romTargets: [
          { joint: 'kalça', motion: 'fleksiyon', maxDeg: 90 },
          { joint: 'kalça', motion: 'abdüksiyon', targetDeg: 20 },
        ],
        weightBearing: 'Çoğu protezde tolere edildiği kadar tam yük; çimentosuz/revizyon/kemik greftinde kısıtlı olabilir – cerrah belirler',
        exercises: ['ankle_pumps', 'quad_set', 'abdominal_bracing', 'heel_slide', 'hip_abduction_standing', 'sit_to_stand'],
        avoid: [
          'Posterior yaklaşım: kalça fleksiyonu > 90°, orta hattı geçen addüksiyon (bacak bacak üstüne atma), iç rotasyon',
          'Anterior yaklaşım: aşırı kalça ekstansiyonu ve dış rotasyon kombinasyonu (cerraha göre)',
          'Alçak sandalye/klozet (yükseltici kullanılmalı)',
        ],
        progressionCriteria: ['Önlemlere uyumlu bağımsız günlük yaşam aktiviteleri', 'Ağrı ≤ 4/10', 'Cerrah kontrolü (önlemlerin kaldırılması)'],
      },
      {
        name: 'Faz 2 · Kuvvet ve yürüme',
        weeks: [6, 12],
        goals: ['Destek olmadan topallamasız yürüme', 'Abdüktör kuvveti (Trendelenburg negatif)', 'Denge'],
        romTargets: [{ joint: 'kalça', motion: 'fleksiyon', targetDeg: 100 }],
        weightBearing: 'Tam yük',
        exercises: ['hip_abduction_standing', 'hip_extension_standing', 'hip_flexion_standing', 'glute_bridge', 'mini_squat', 'step_up', 'single_leg_balance', 'heel_raise'],
        avoid: ['Önlemler cerrah tarafından kaldırılmadıysa Faz 1 kısıtlamaları sürer', 'Koşma, sıçrama'],
        progressionCriteria: ['Trendelenburg negatif', 'Tek ayak denge ≥ 10 sn', 'Merdiveni alternatif adımla çıkma'],
      },
    ],
    redFlags: [...LOWER_LIMB_RED_FLAGS, 'Ani bacak kısalığı, bacağın dışa/içe dönmüş durması ve yük verememe (çıkık şüphesi – acil)'],
    sources: ['AAOS Clinical Practice Guideline: Management of Osteoarthritis of the Hip (kaynak sürümü doğrulanmalı)', 'Kalça önlemlerinin kapsamı cerrahi yaklaşıma ve cerraha göre değişir – kaynak doğrulanmalı'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- ACL reconstruction
  {
    id: 'acl',
    surgery: 'acl',
    label: 'Ön çapraz bağ (ÖÇB) rekonstrüksiyonu – greft tipine ve eşlik eden menisküs onarımına göre düzenlenmeli',
    phases: [
      {
        name: 'Faz 1 · Erken koruma',
        weeks: [0, 2],
        goals: ['Tam ekstansiyon (simetrik)', 'Fleksiyon ≥ 90°', 'Ekstansiyon kaybı olmadan SLR', 'Efüzyon kontrolü'],
        romTargets: [
          { joint: 'diz', motion: 'ekstansiyon', targetDeg: 0 },
          { joint: 'diz', motion: 'fleksiyon', targetDeg: 90 },
        ],
        weightBearing: 'İzole ÖÇB: koltuk değneği ile tolere edildiği kadar yük; eşlik eden menisküs onarımında cerraha göre kısıtlı',
        exercises: ['ankle_pumps', 'quad_set', 'heel_prop', 'heel_slide', 'straight_leg_raise', 'abdominal_bracing'],
        avoid: ['Açık zincir diz ekstansiyonu (90°→45° dışı)', 'Hamstring grefti: dirençli hamstring kasılması', 'Pivot, dönme'],
        progressionCriteria: ['Ekstansiyon kaybı ≤ 5° (ideal simetrik)', 'Fleksiyon ≥ 90°', 'SLR ekstansiyon kaybı yok', 'Minimal efüzyon'],
      },
      {
        name: 'Faz 2 · Kontrollü yükleme',
        weeks: [2, 6],
        goals: ['Fleksiyon ≥ 120°', 'Desteksiz normal yürüyüş', 'Kapalı zincir kuvvetlendirme', 'Tek ayak denge'],
        romTargets: [{ joint: 'diz', motion: 'fleksiyon', targetDeg: 120 }],
        weightBearing: 'Tolere edildiği kadar tam yük; yürüme paterni normalleşince destek bırakılır',
        exercises: ['heel_slide', 'straight_leg_raise', 'glute_bridge', 'heel_raise', 'hip_abduction_standing', 'single_leg_balance', 'mini_squat', 'knee_flexion_standing', 'knee_extension_seated'],
        avoid: ['Açık zincir diz ekstansiyonu yalnızca 90°→45° aralığında (greft koruma)', 'Menisküs onarımı: yük altında > 90° fleksiyon', 'Hamstring grefti: ~6. haftadan önce dirençli fleksiyon'],
        progressionCriteria: ['Fleksiyon ≥ 120°', 'Topallamasız yürüme', 'Efüzyon artışı yok'],
      },
      {
        name: 'Faz 3 · Kuvvetlendirme',
        weeks: [6, 12],
        goals: ['Tam ROM', 'Simetrik squat', 'Basamak kontrolü (dinamik valgus olmadan)'],
        romTargets: [{ joint: 'diz', motion: 'fleksiyon', targetDeg: 130 }],
        weightBearing: 'Tam yük',
        exercises: ['mini_squat', 'step_up', 'wall_sit', 'glute_bridge', 'heel_raise', 'knee_flexion_standing', 'knee_extension_seated', 'single_leg_balance', 'hip_abduction_standing'],
        avoid: ['Koşu, sıçrama, kesme hareketleri', 'Açık zincir tam ekstansiyonda yüksek direnç (cerrah/fizyoterapist kararına göre)'],
        progressionCriteria: ['Tam ROM', 'Kuadriseps kuvvet simetrisi ≥ %70–80 (ölçüm dinamometre gerektirir, kamera ölçemez)', 'Ağrısız günlük aktiviteler'],
      },
      {
        name: 'Faz 4 · İleri kuvvet ve koşuya dönüş',
        weeks: [12, 24],
        goals: ['Kuvvet simetrisi artışı', 'Hekim onayıyla düz koşu', 'Nöromusküler kontrol'],
        weightBearing: 'Tam yük',
        exercises: ['mini_squat', 'step_up', 'wall_sit', 'knee_extension_seated', 'knee_flexion_standing', 'heel_raise', 'single_leg_balance', 'glute_bridge'],
        avoid: ['Pivot sporlar', 'Kriterler karşılanmadan sıçrama/kesme'],
        progressionCriteria: ['Kuvvet ve tek bacak sıçrama testlerinde simetri (LSI) hedefleri', 'Hekim/fizyoterapist onayı'],
      },
      {
        name: 'Faz 5 · Spora dönüş',
        weeks: [24, 52],
        goals: ['Spora dönüş test bataryasını geçmek', 'Yeniden yaralanma önleme programı'],
        weightBearing: 'Tam yük',
        exercises: ['mini_squat', 'step_up', 'single_leg_balance', 'heel_raise', 'glute_bridge'],
        avoid: ['Kriterler ve hekim onayı olmadan pivot sporlara dönüş (zaman tek başına kriter değildir)'],
        progressionCriteria: ['LSI ≥ %90 (kuvvet ve sıçrama testleri)', 'Psikolojik hazırlık değerlendirmesi', 'Hekim onayı'],
      },
    ],
    redFlags: [...LOWER_LIMB_RED_FLAGS, 'Artan efüzyon veya ekstansiyon kaybının geri gelmesi (siklops lezyonu / artrofibrozis şüphesi)'],
    sources: ['MOON ACL rehabilitation guideline (Wright ve ark., Sports Health 2015) – künye doğrulanmalı', 'van Melick ve ark., Br J Sports Med 2016 – ACL rehabilitasyonu kanıta dayalı kılavuz', 'Spora dönüş kriterleri: Delaware-Oslo kohortu (Grindem ve ark., Br J Sports Med 2016) – künye doğrulanmalı'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Partial meniscectomy
  {
    id: 'meniscectomy',
    surgery: 'meniscus',
    label: 'Artroskopik parsiyel menisektomi',
    phases: [
      {
        name: 'Faz 1 · Erken dönem',
        weeks: [0, 2],
        goals: ['Efüzyon kontrolü', 'Tam ekstansiyon', 'Fleksiyon ≥ 110–120°', 'Desteksiz yürüme'],
        romTargets: [
          { joint: 'diz', motion: 'ekstansiyon', targetDeg: 0 },
          { joint: 'diz', motion: 'fleksiyon', targetDeg: 120 },
        ],
        weightBearing: 'Genellikle tolere edildiği kadar tam yük',
        exercises: ['ankle_pumps', 'quad_set', 'heel_slide', 'straight_leg_raise', 'short_arc_quad', 'glute_bridge', 'heel_raise'],
        avoid: ['Efüzyon artarken yüklenmeyi artırmak', 'Derin çömelme'],
        progressionCriteria: ['Minimal efüzyon', 'Tam ekstansiyon', 'Topallamasız yürüme'],
      },
      {
        name: 'Faz 2 · Kuvvet ve fonksiyon',
        weeks: [2, 6],
        goals: ['Tam ROM', 'Kuvvet ve denge', 'Aktiviteye kademeli dönüş'],
        romTargets: [{ joint: 'diz', motion: 'fleksiyon', targetDeg: 135 }],
        weightBearing: 'Tam yük',
        exercises: ['mini_squat', 'sit_to_stand', 'step_up', 'wall_sit', 'knee_extension_seated', 'knee_flexion_standing', 'single_leg_balance', 'hip_abduction_standing'],
        avoid: ['Efüzyon varken koşu/sıçrama'],
        progressionCriteria: ['Efüzyon yok', 'Simetrik squat', 'Hekim onayı ile koşu'],
      },
    ],
    redFlags: [...LOWER_LIMB_RED_FLAGS],
    sources: ['Kaynak doğrulanmalı – menisektomi sonrası rehabilitasyon için kurum protokolü eklenmeli'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Meniscus repair
  {
    id: 'meniscus_repair',
    surgery: 'meniscus',
    label: 'Menisküs onarımı (dikiş) – yırtık tipine göre (radyal/kök/kova sapı) cerrah belirler',
    phases: [
      {
        name: 'Faz 1 · Onarım koruma',
        weeks: [0, 6],
        goals: ['Tam ekstansiyon', 'Sınırlı fleksiyon (onarımı koruyarak)', 'Kuadriseps aktivasyonu'],
        romTargets: [
          { joint: 'diz', motion: 'ekstansiyon', targetDeg: 0 },
          { joint: 'diz', motion: 'fleksiyon', targetDeg: 90, maxDeg: 90 },
        ],
        weightBearing: 'Cerraha göre: kısmi yük veya ekstansiyonda kilitli dizlikle tolere edildiği kadar yük',
        exercises: ['ankle_pumps', 'quad_set', 'heel_prop', 'heel_slide', 'straight_leg_raise', 'abdominal_bracing'],
        avoid: ['Fleksiyon > 90°', 'Yük altında diz bükme (squat, çömelme)', 'Dönme/pivot', 'Dirençli hamstring (posterior boynuz onarımı)'],
        progressionCriteria: ['Tam ekstansiyon', 'Fleksiyon 90° (sınır aşılmadan)', 'Cerrah onayı'],
      },
      {
        name: 'Faz 2 · Kontrollü yükleme',
        weeks: [6, 12],
        goals: ['Tam ROM', 'Normal yürüme', 'Kapalı zincir kuvvet (sığ açılarda)'],
        romTargets: [{ joint: 'diz', motion: 'fleksiyon', targetDeg: 130 }],
        weightBearing: 'Tam yük (cerrah onayıyla)',
        exercises: ['heel_slide', 'mini_squat', 'sit_to_stand', 'glute_bridge', 'heel_raise', 'single_leg_balance', 'hip_abduction_standing'],
        avoid: ['Yük altında > 60–90° fleksiyon (cerraha göre)', 'Derin çömelme, pivot'],
        progressionCriteria: ['Ağrısız tam ROM', 'Efüzyon yok', 'Simetrik mini squat'],
      },
    ],
    redFlags: [...LOWER_LIMB_RED_FLAGS, 'Dizde yeni kilitlenme/takılma hissi (onarım yetmezliği şüphesi)'],
    sources: ['Kaynak doğrulanmalı – onarım tipine özgü protokol cerrah tarafından belirlenmeli'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Rotator cuff repair
  {
    id: 'rotator_cuff_repair',
    surgery: 'shoulder_rcr',
    label: 'Rotator cuff tamiri – yırtık boyutu ve doku kalitesine göre cerrah belirler',
    phases: [
      {
        name: 'Faz 1 · Koruma (yalnızca pasif)',
        weeks: [0, 6],
        goals: ['Onarımı korumak (askı)', 'Pasif ROM (terapist/karşı kol yardımı)', 'Dirsek, el bileği, el hareketlerini korumak'],
        romTargets: [
          { joint: 'omuz', motion: 'pasif fleksiyon', maxDeg: 120 },
          { joint: 'omuz', motion: 'pasif dış rotasyon', maxDeg: 30 },
        ],
        weightBearing: 'Ameliyatlı kolla yük taşıma, itme, çekme yok; askı cerrahın belirttiği süre',
        exercises: ['elbow_flexion'],
        avoid: ['AKTİF omuz elevasyonu (kamera ile izlenen omuz fleksiyon/abdüksiyon egzersizleri bu fazda VERİLMEMELİ)', 'Ağırlık kaldırma', 'Kolu arkaya götürme / ani hareket'],
        progressionCriteria: ['Cerrah kontrolü ve onayı', 'Pasif ROM hedeflerine ağrısız ulaşma'],
      },
      {
        name: 'Faz 2 · Aktif-yardımlı → aktif ROM',
        weeks: [6, 12],
        goals: ['Aktif ROM kazanımı', 'Skapular kontrol', 'Omuz kaldırma (shrug) kompansasyonu olmadan elevasyon'],
        romTargets: [
          { joint: 'omuz', motion: 'aktif fleksiyon', targetDeg: 140 },
          { joint: 'omuz', motion: 'aktif abdüksiyon', targetDeg: 120 },
        ],
        weightBearing: 'Hafif günlük kullanım; yük taşıma yok',
        exercises: ['elbow_flexion', 'shoulder_flexion', 'shoulder_abduction'],
        avoid: ['Dirençli kuvvetlendirme (cerrah onayı olmadan)', 'Ağrılı son açıklıkta zorlama'],
        progressionCriteria: ['Shrug olmadan aktif elevasyon', 'Ağrı ≤ 3/10'],
      },
      {
        name: 'Faz 3 · Kuvvetlendirme',
        weeks: [12, 26],
        goals: ['Rotator cuff ve skapular kas kuvveti', 'Fonksiyonel aktivitelere dönüş'],
        weightBearing: 'Kademeli yüklenme (cerrah onayıyla)',
        exercises: ['shoulder_flexion', 'shoulder_abduction', 'elbow_flexion'],
        avoid: ['Ağır baş üstü kaldırma (cerrah onayı olmadan)'],
        progressionCriteria: ['Simetrik aktif ROM', 'Kuvvet testleri (kamera ölçemez)'],
      },
    ],
    redFlags: [...UPPER_LIMB_RED_FLAGS],
    sources: ['ASSET (American Society of Shoulder and Elbow Therapists) rotator cuff tamiri sonrası rehabilitasyon konsensüsü (Thigpen ve ark., JSES 2016) – künye doğrulanmalı', 'AAOS Clinical Practice Guideline: Management of Rotator Cuff Injuries – sürüm doğrulanmalı'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Shoulder arthroscopy (no repair)
  {
    id: 'shoulder_arthroscopy',
    surgery: 'shoulder_scope',
    label: 'Omuz artroskopisi (debridman / subakromiyal dekompresyon, onarım YOK) – Bankart/SLAP onarımı ayrı protokol gerektirir',
    phases: [
      {
        name: 'Faz 1 · Erken hareket',
        weeks: [0, 3],
        goals: ['Tolere edildiği kadar aktif-yardımlı ve aktif ROM', 'Ağrı kontrolü', 'Askıdan erken ayrılma (cerraha göre)'],
        romTargets: [
          { joint: 'omuz', motion: 'fleksiyon', targetDeg: 120 },
          { joint: 'omuz', motion: 'abdüksiyon', targetDeg: 90 },
        ],
        weightBearing: 'Hafif günlük kullanım',
        exercises: ['elbow_flexion', 'shoulder_flexion', 'shoulder_abduction'],
        avoid: ['Ağrılı baş üstü tekrarlı hareketler', 'Ağırlık kaldırma'],
        progressionCriteria: ['Ağrısız aktif fleksiyon ≥ 120°', 'Shrug kompansasyonu yok'],
      },
      {
        name: 'Faz 2 · Tam ROM ve kuvvet',
        weeks: [3, 12],
        goals: ['Tam aktif ROM', 'Skapular ve rotator cuff kuvveti'],
        romTargets: [
          { joint: 'omuz', motion: 'fleksiyon', targetDeg: 165 },
          { joint: 'omuz', motion: 'abdüksiyon', targetDeg: 160 },
        ],
        weightBearing: 'Kademeli normal kullanım',
        exercises: ['shoulder_flexion', 'shoulder_abduction', 'elbow_flexion'],
        avoid: ['Ağrıya rağmen yüklenme'],
        progressionCriteria: ['Simetrik ROM', 'Ağrısız fonksiyon'],
      },
    ],
    redFlags: [...UPPER_LIMB_RED_FLAGS],
    sources: ['Kaynak doğrulanmalı – işlem tipine özgü kurum protokolü eklenmeli'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Distal radius fracture
  {
    id: 'distal_radius_fracture',
    surgery: 'distal_radius',
    label: 'Distal radius kırığı (alçı veya volar plak) – el bileği/parmak egzersizleri kütüphanede YOK',
    phases: [
      {
        name: 'Faz 1 · İmmobilizasyon / erken dönem',
        weeks: [0, 6],
        goals: ['Parmak, dirsek ve omuz hareketlerini korumak (sertliği önlemek)', 'Ödem kontrolü (elevasyon)'],
        romTargets: [{ joint: 'dirsek', motion: 'fleksiyon', targetDeg: 130 }],
        weightBearing: 'El ile yük taşıma yok',
        exercises: ['elbow_flexion', 'shoulder_flexion'],
        avoid: ['El bileğine yük verme', 'Ağır kavrama'],
        progressionCriteria: ['Radyolojik iyileşme ve cerrah onayı', 'Tam parmak yumruk yapabilme (uygulama ölçemiyor)'],
      },
      {
        name: 'Faz 2 · El bileği ROM ve kuvvet',
        weeks: [6, 12],
        goals: ['El bileği fleksiyon/ekstansiyon, ön kol supinasyon/pronasyon ROM', 'Kavrama kuvveti'],
        romTargets: [
          { joint: 'el bileği', motion: 'ekstansiyon', targetDeg: 60 },
          { joint: 'ön kol', motion: 'supinasyon', targetDeg: 80 },
        ],
        weightBearing: 'Kademeli yüklenme (cerrah onayıyla)',
        exercises: [],
        avoid: ['Ağrılı zorlayıcı germe'],
        progressionCriteria: ['Fonksiyonel ROM', 'Kavrama kuvveti (dinamometre – kamera ölçemez)'],
      },
    ],
    redFlags: [...UPPER_LIMB_RED_FLAGS, 'Başparmakta ani ekstansiyon kaybı (EPL tendon rüptürü şüphesi)', 'Median sinir alanında artan uyuşma (karpal tünel)'],
    sources: ['AAOS Clinical Practice Guideline: Management of Distal Radius Fractures – sürüm doğrulanmalı'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Ankle fracture
  {
    id: 'ankle_fracture',
    surgery: 'ankle_fracture',
    label: 'Ayak bileği kırığı (konservatif veya ORIF) – yük verme tespit tipine göre cerrah belirler',
    phases: [
      {
        name: 'Faz 1 · Koruma',
        weeks: [0, 6],
        goals: ['Yara iyileşmesi ve ödem kontrolü', 'Diz/kalça kuvvetini korumak', 'Cerrah izin verirse bot dışında aktif ayak bileği ROM'],
        weightBearing: 'Cerraha göre: yük vermeden (NWB) / kısmi yük / botla tolere edildiği kadar yük',
        exercises: ['quad_set', 'straight_leg_raise', 'glute_bridge', 'abdominal_bracing', 'ankle_pumps'],
        avoid: ['İzin verilen yükün üzerinde basma', 'Sindesmoz tespiti varsa erken zorlamalı dorsifleksiyon (cerraha göre)'],
        progressionCriteria: ['Radyolojik kaynama belirtisi ve cerrah onayı', 'Yara iyileşmesi'],
      },
      {
        name: 'Faz 2 · Yükleme ve ROM',
        weeks: [6, 12],
        goals: ['Dorsifleksiyon ROM', 'Tam yüke geçiş', 'Baldır kuvveti, denge'],
        romTargets: [{ joint: 'ayak bileği', motion: 'dorsifleksiyon', targetDeg: 10 }],
        weightBearing: 'Kademeli tam yük (cerrah onayıyla)',
        exercises: ['ankle_pumps', 'heel_raise', 'mini_squat', 'sit_to_stand', 'single_leg_balance', 'step_up'],
        avoid: ['Sıçrama, koşu'],
        progressionCriteria: ['Topallamasız yürüme', 'Tek ayak topuk yükseltme', 'Tek ayak denge ≥ 10 sn'],
      },
    ],
    redFlags: [...LOWER_LIMB_RED_FLAGS, 'Alçı/bot içinde giderek artan ağrı (kompartman sendromu şüphesi – acil)'],
    sources: ['Kaynak doğrulanmalı – erken yük verme literatürü tespit tipine göre değişir'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Femur / tibia shaft fractures
  {
    id: 'femur_tibia_fracture',
    surgery: 'long_bone_fracture',
    label: 'Femur / tibia kırığı (intramedüller çivi veya plak) – yük verme tespit stabilitesine göre cerrah belirler',
    phases: [
      {
        name: 'Faz 1 · Erken mobilizasyon',
        weeks: [0, 6],
        goals: ['Diz ve kalça ROM', 'Kuadriseps aktivasyonu', 'Yardımcı cihazla güvenli yürüme'],
        romTargets: [
          { joint: 'diz', motion: 'ekstansiyon', targetDeg: 0 },
          { joint: 'diz', motion: 'fleksiyon', targetDeg: 90 },
        ],
        weightBearing: 'Cerraha göre: stabil IM çivide çoğu zaman tolere edildiği kadar yük; plak/parçalı kırıkta kısıtlı',
        exercises: ['ankle_pumps', 'quad_set', 'heel_slide', 'straight_leg_raise', 'short_arc_quad', 'abdominal_bracing'],
        avoid: ['İzin verilen yükün üzerinde basma', 'Kırık hattına rotasyonel/dirençli yükleme'],
        progressionCriteria: ['Fleksiyon ≥ 90°', 'Ekstansiyon kaybı yok', 'Radyolojik kontrol'],
      },
      {
        name: 'Faz 2 · Yükleme ve kuvvet',
        weeks: [6, 16],
        goals: ['Tam yüke geçiş', 'Fonksiyonel kuvvet', 'Normal yürüme'],
        romTargets: [{ joint: 'diz', motion: 'fleksiyon', targetDeg: 120 }],
        weightBearing: 'Radyolojik kaynamaya göre kademeli tam yük',
        exercises: ['sit_to_stand', 'mini_squat', 'glute_bridge', 'hip_abduction_standing', 'heel_raise', 'step_up', 'single_leg_balance'],
        avoid: ['Kaynama doğrulanmadan sıçrama/koşu'],
        progressionCriteria: ['Kallus/kaynama ve cerrah onayı', 'Topallamasız yürüme'],
      },
    ],
    redFlags: [...LOWER_LIMB_RED_FLAGS, 'Bacakta sert, gergin şişlik ve pasif germeyle artan ağrı (kompartman sendromu – acil)', 'Kırık bölgesinde yeni deformite veya ağrılı hareket (tespit yetmezliği şüphesi)'],
    sources: ['Kaynak doğrulanmalı – kırık tipi ve tespit yöntemine özgü cerrah protokolü gerekir'],
    status: STATUS,
  },
  // ---------------------------------------------------------------- Lumbar spine surgery
  {
    id: 'spine_lumbar',
    surgery: 'spine',
    label: 'Lomber omurga cerrahisi (diskektomi / dekompresyon / füzyon) – işlem tipine göre cerrah belirler',
    phases: [
      {
        name: 'Faz 1 · Koruma ve yürüme',
        weeks: [0, 6],
        goals: ['Günlük kısa yürüyüşlerle kademeli artış', 'Nötral omurga ile transfer (log-roll)', 'Derin karın kası aktivasyonu'],
        weightBearing: 'Tam yük; oturma süresi cerraha göre kısıtlı olabilir',
        exercises: ['ankle_pumps', 'abdominal_bracing', 'quad_set'],
        avoid: ['Bel bükme, kaldırma, döndürme (BLT) – füzyonda daha uzun süre', 'Ağır yük kaldırma', 'Uzun süre oturma'],
        progressionCriteria: ['Nörolojik bulgularda kötüleşme yok', 'Yara iyileşmesi', 'Cerrah kontrolü'],
      },
      {
        name: 'Faz 2 · Stabilizasyon ve kuvvet',
        weeks: [6, 12],
        goals: ['Gövde stabilizasyonu', 'Kalça ve bacak kuvveti', 'İşe/aktiviteye kademeli dönüş'],
        weightBearing: 'Tam yük',
        exercises: ['abdominal_bracing', 'glute_bridge', 'sit_to_stand', 'mini_squat', 'hip_abduction_standing', 'single_leg_balance'],
        avoid: ['Füzyonda cerrah onayı olmadan bel fleksiyon/rotasyon egzersizleri'],
        progressionCriteria: ['Ağrısız fonksiyon', 'Cerrah onayı'],
      },
    ],
    redFlags: [
      'Perianal/kasık bölgesinde uyuşma (eyer anestezisi), idrar veya gaita kaçırma ya da yapamama (kauda ekina – ACİL)',
      'Bacakta yeni veya ilerleyen güçsüzlük, düşük ayak',
      'Ateş, yarada akıntı veya kızarıklık (enfeksiyon)',
      'Başağrısı ile birlikte yaradan berrak sıvı gelmesi (BOS kaçağı şüphesi)',
      'Baldırda tek taraflı ağrı/şişlik, ani nefes darlığı (DVT/PE)',
    ],
    sources: ['Kaynak doğrulanmalı – lomber cerrahi sonrası rehabilitasyonda işlem tipine özgü kurum protokolü eklenmeli'],
    status: STATUS,
  },
];

export function protocolDraft(id: string): ProtocolDraft | undefined {
  return PROTOCOL_DRAFTS.find((p) => p.id === id);
}
