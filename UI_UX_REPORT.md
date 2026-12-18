# UI_UX_REPORT – Arayüz ve tasarım sistemi değerlendirmesi (AGENT 07)

**Tarih:** 2026-12-18 · **Test edilen sürüm:** `claude/v4-overnight` @ `39e4058`
**Yöntem:** Playwright, 390×844 telefon (DPR 1), 844×390 yatay, kök yazı %150 (yaşlı simülasyonu), 1280×900 masaüstü (doktor). Otomatik denetim: görünür her `button/a/input/select` için sınırlayıcı kutu (<44 px işaretlendi), her metin düğümü için hesaplanan yazı boyutu dağılımı. Kontrast oranları WCAG 2.x göreli parlaklık formülüyle hesaplandı. Ekran görüntüleri: `/tmp/claude-0/s/399041218460/scratchpad/ux-shots/` (geçici).
Ayrıntılı hasta akışı bulguları: `PATIENT_AGENT_REPORT.md`.

> Rakip uygulamaların marka, metin veya görsel dili kopyalanmamıştır; öneriler genel erişilebilirlik ve sağlık-UX ilkelerine dayanır.

---

## 1. Ölçülen durum (özet)

| Ekran | Belge yüksekliği | <44 px hedef | Metnin <14 px oranı | Not |
|---|---|---|---|---|
| Açılış | 1 219 px | 2 | %2 | Logo bağlantısı 30 px yüksek, "Geliştirici test ekranı" 17 px |
| Kayıt | 1 095 px | 1 | %13 | |
| Hasta ana sayfası | 4 075–5 528 px | 1 | %18–24 | 5–6,5 ekran kaydırma |
| Egzersiz hazırlık | 1 847–1 857 px | 21 | %18–19 | Örnek kontrolleri 38 px, ağrı 26×42 |
| Kalibrasyon (kamera) | 844 (tam ekran) | 12 | %27–28 | PiP düğmeleri 19–35×26 |
| Egzersiz (çalışıyor) | 844 | 12 | %18 | Bitir 55×40, ⏸ 31×40 |
| Seans özeti | 947–963 px | 13 | %35–37 | KPI etiketleri 13,6 px, grafik 11 px |
| Yatay egzersiz | 390 | 11 | %34 | |

Egzersiz ekranı yerleşimi (v3/v4 başarısı korunmalı): kamera alanı 390×737 px = ekranın **%87'si**; PiP örnek 117×150 px sağ üstte (sahnenin ~%6'sı); kalibrasyon şeridi ve asistan düğmesi altta. Bu, "kamera en büyük alan, referans küçük PiP" hedefini karşılıyor.

### Mevcut renk kontrastları
| Çift | Oran | Durum |
|---|---|---|
| `--text-2` #5c6470 / beyaz | 5,98 | AA ✓ |
| `--text-2` #5c6470 / `--surface-2` #eef2f7 | 5,32 | AA ✓ |
| `--warn` #b26a00 / beyaz | **4,24** | küçük metinde AA ✗ ("Araştırma prototipi", "Taslak" rozetleri 13 px) |
| `--warn` #b26a00 / #eef2f7 | **3,77** | AA ✗ |
| `--good` #0a8a1f / #eef2f7 | **4,00** | AA ✗ (özet "Doğru" KPI'sı büyük yazı olduğundan 3:1 yeterli; küçük kullanımda ✗) |
| Beyaz / `--primary` #0f5fb8 | 6,27 | AA ✓ |

---

## 2. Bulgular (önem sırasına göre)

### Kritik
**UX-K1 · Konuşma arayüzünde komut ile soru ayrılmıyor; soru cümlesi geri dönüşü zor eylem tetikliyor** – "koşuya ne zaman başlayabilirim" kamerayı açıp seansı başlattı (ölçüldü). Seans içinde `show_report` niyeti `finish()` çağırıyor; "rapor" geçen herhangi bir soru seansı bitirebilir (kod incelemesi). Dosyalar: `src/core/dialog/intents.ts`, `src/ui/session/SessionV3.tsx` (`onDialogAction`), `src/ui/pages/PatientHome.tsx`. Öneri: komutlar yalnızca kısa emir cümlelerinde; başlat/bitir/sonraki için görsel + sesli teyit ("Egzersizi bitireyim mi? Evet/Hayır", 5 sn içinde dokunma veya "evet"). Asistan balonunda "Ne anladım: *Egzersizi başlat*" etiketi göster ki hasta yanlış anlamayı görsün.

**UX-K2 · Kırmızı bayrak / belirti bildirimi için görünür bir düğme yok; yalnızca serbest konuşma** – Belirti ifadeleri dar sözlükle eşleşiyor (bkz. PATIENT K-2). Dosya: `src/ui/session/SessionV3.tsx`, `src/ui/pages/PatientHome.tsx`. Öneri: egzersiz ekranında ve ana sayfada sabit "⚠ Bir sorun var" düğmesi → büyük seçenek listesi (Ağrı arttı · Şişlik/kızarıklık · Ateş · Uyuşma · Düştüm · Nefes darlığı/göğüs ağrısı → 112). Konuşma tanımaya bağımlı olmayan güvenlik yolu.

### Yüksek
**UX-Y1 · Dokunma hedefleri** – egzersiz ekranında 12, hazırlıkta 21 hedef <44 px (tam liste `PATIENT_AGENT_REPORT.md` Y-2). Dosyalar: `src/styles.css` (`.s3-top button`, `.s3-bottom button`, `.pip-btns button`, `.ref-controls button`, `.pain-scale button`, `.linkish`), `src/ui/session/PipWindow.tsx`, `src/ui/components/PainScale.tsx`. Öneri: `--tap-min: 48px` tokenı; ikon düğmeleri 48×48, birincil eylemler 56 px yükseklik.

**UX-Y2 · Bilgi mimarisi: hasta ana sayfası tek uzun sayfa** – mesajlar, program, iki asistan kontrolü, istatistikler, vücut haritası, egzersiz listesi, takvim, hatırlatmalar, paylaşım aynı sayfada (`src/ui/pages/PatientHome.tsx`). Öneri: alt sekme çubuğu (Bugün · Programım · İlerleme · Mesajlar) ve "Bugün" ekranında tek birincil eylem.

**UX-Y3 · Asistan kontrolleri dağınık** – `VoiceAssistantControl` (etkinleştir/kapat/ses) ve `AssistantDock` (sor/yaz/eller serbest) ayrı kartlarda; ana sayfada ayrıca "bugünüm" düğmesi. Öneri: tek `Assistant` bileşeni (aşağıdaki tasarım sistemi §3.6).

**UX-Y4 · Uzun bekleme durumlarında ilerleme göstergesi yok** – yavaş ağda 50 sn "Kamera açılıyor…" (`SessionV3.tsx`). Öneri: aşamalı durum (Kamera ✓ → Model %x → Kalibrasyon) ve iptal.

**UX-Y5 · Ses yoksa görsel geri bildirim zayıf** – koç cümleleri ekranda yok; tekrar sayımı yalnızca rakam değişimi. Öneri: altyazı şeridi + sayaç animasyonu + titreşim (§3.7).

**UX-Y6 · Hasta arayüzünde geliştirici seçenekleri** – "Sentetik demo", "Hatalı hareket simülasyonu", "Geliştirici test ekranı", "Taslak · uzman onayı bekliyor" (`SessionV3.tsx`, `ReferencePanel.tsx`, `Home.tsx`). Öneri: `?debug=1` / kütüphane modu arkasına al.

### Orta
- **UX-O1** Özet ekranı "%100 hedefe ulaşan" 1/20 tekrarda; tamamlanma durumunu birincil göster (`SessionV3.tsx` özet).
- **UX-O2** Seans içi "Bitir"/"✕" onaysız (`SessionV3.tsx` `finish`). Basılı tut (600 ms) ya da teyit alt sayfası.
- **UX-O3** Örnek panel kontrolleri 390 px'de kırpılıyor; 8 kontrol (⏸ ⟲ 1× Önden Yandan Başlangıç Bitiş Hedef 🔊) hasta için fazla (`src/ui/reference/ReferencePanel.tsx`). Öneri: ⏸, ½× ve "Açı: Yandan/Önden" birincil; diğerleri "Daha fazla".
- **UX-O4** Üst çubuk açısı ile iskelet açı etiketi farklı değer gösterebiliyor (45° / 54° gözlendi) – tek değer kaynağı (`SessionV3.tsx` HUD, `src/ui/session/drawEngine.ts`).
- **UX-O5** %150 yazıda `.s3-top .name` kesiliyor ve `.s3-bottom` iki satıra kırılıyor (`src/styles.css`).
- **UX-O6** Açılış ve "Hastayım" kartı yalnızca ÖÇB'ye hitap ediyor (`src/ui/pages/Home.tsx`); emoji (🧑‍🦽) yerine nötr ikon.
- **UX-O7** Uyarı rengi kontrastı AA altı (`--warn`, `--good` küçük metinde) – `src/styles.css`.
- **UX-O8** Kalibrasyon kontrol satırı ikon+tik ("💡✓ 👤 …") anlamı belirsiz; metin etiketli adımlar ("Işık ✓ · Görünürlük: kameranın görüş alanına girin") daha anlaşılır (`SessionV3.tsx` `.s3-checks`).

### Düşük
- **UX-D1** Topbar logo bağlantısı 30–40 px yükseklik; "Hasta" rol etiketi 13 px.
- **UX-D2** Grafik eksen yazıları 11 px, Y ekseni −20°'den başlıyor (`src/ui/components/LineChart.tsx`).
- **UX-D3** Kart içi KPI etiketleri 13,6 px (`.kpi .l {font-size:.8rem}`) – 15 px önerilir.
- **UX-D4** Bildirim kartlarında okundu durumu yok; kalıcı yer kaplıyor (`src/ui/components/ProgramCards.tsx`).

---

## 3. Önerilen özgün tasarım sistemi – "Dinginlik" (OrthoRehab DS v1)

İlke: **sakin, güven veren, yüksek kontrastlı, tek ekranda tek görev.** Ortopedi hastası çoğunlukla ağrılı, yaşlı ya da yerde uzanmış durumda; ekran 2–3 m uzaktan okunabilmeli. Klinik soğukluk yerine sıcak-nötr yüzeyler, tek vurgu mavisi, durum renkleri yalnızca anlam taşırken.

### 3.1 Renk tokenları (açık tema)
| Token | Değer | Kullanım | Kontrast (hesaplandı) |
|---|---|---|---|
| `--c-bg` | `#F5F3EE` (sıcak kâğıt) | sayfa zemini | – |
| `--c-surface` | `#FFFFFF` | kart | – |
| `--c-ink` | `#14212E` | ana metin | 16,32 beyaz üzerinde · 14,72 `--c-bg` üzerinde |
| `--c-ink-2` | `#4A5866` | ikincil metin | 7,29 beyaz · 6,58 `--c-bg` |
| `--c-ink-3` | `#6B7785` | yalnızca ≥18 px veya dekoratif | 4,56 beyaz |
| `--c-action` | `#1F5E8C` (derin göl mavisi) | birincil düğme / bağlantı | beyaz metin 6,91 · beyaz üzerinde bağlantı 6,91 |
| `--c-progress` | `#2E6B4F` (çam yeşili) | doğru tekrar, tamamlandı | beyaz metin 6,30 |
| `--c-caution` | `#8A4B00` | dikkat metni | 6,80 beyaz · 6,24 `--c-caution-bg` #FFF4E0 |
| `--c-stop` | `#A3261B` | güvenlik durdurma, kırmızı bayrak | 7,37 beyaz (iki yönde) · 6,44 `--c-stop-bg` #FDECEA |
| `--c-line` | `#D9D4CA` | kenarlık | – |

**Kamera sahnesi (koyu, her zaman):**
| Token | Değer | Kontrast `#0E1318` üzerinde |
|---|---|---|
| `--s-bg` | `#0E1318` | – |
| `--s-ink` | `#F2F5F8` | 17,06 |
| `--s-ink-2` | `#B8C2CC` | 10,33 |
| `--s-good` (hareket eden uzuv, doğru) | `#7FD1A8` | 10,30 |
| `--s-caution` (düzeltme) | `#FFD166` | 12,95 |
| `--s-stop` | `#FF8A7A` | 8,15 |
| sabit uzuv | `--s-ink-2` + 🔒 | 10,33 |

Kural: durum yalnızca renkle iletilmez – her zaman ikon + kelime (renk körlüğü). Koyu tema için açık tokenların koyu karşılıkları aynı oranları (≥7:1 metin) sağlayacak şekilde ayrıca doğrulanmalı.

### 3.2 Yazı ölçeği (kök 17 px korunur, kullanıcı %200'e kadar büyütebilir)
| Token | Boyut / satır | Kullanım |
|---|---|---|
| `--t-display` | 40/44, 800 | egzersiz ekranında tekrar sayacı, açı |
| `--t-h1` | 28/34, 700 | ekran başlığı |
| `--t-h2` | 22/28, 700 | kart başlığı |
| `--t-body` | 18/26, 400 | gövde, talimatlar (yaşlı için 17'den 18'e) |
| `--t-label` | 16/22, 600 | düğme, etiket |
| `--t-caption` | 15/20, 500 | tarih, ikincil bilgi – **en küçük boyut** |
Hasta ekranlarında 15 px altı yazı yok (şu an metnin %18–37'si 14 px altında). Rakamlar `font-variant-numeric: tabular-nums`. Sistem yazı tipi (yükleme maliyeti yok), Türkçe karakter desteği doğrulanmış.

### 3.3 Boşluk ve şekil
- Boşluk ölçeği (4 tabanlı): `--s-1 4` · `--s-2 8` · `--s-3 12` · `--s-4 16` · `--s-5 24` · `--s-6 32` · `--s-7 48`.
- Köşe: `--r-sm 8` (çip), `--r-md 14` (kart, düğme), `--r-lg 22` (alt sayfa). Gölge yerine 1 px `--c-line` kenarlık (düşük donanımda ucuz, sade).

### 3.4 Dokunma hedefleri
- `--tap-min: 48px` (tüm etkileşimli öğeler, WCAG 2.5.5 ile uyumlu, 44 px'in üstü).
- `--tap-primary: 56px` yükseklik, tam genişlik (Başla, Kaydet, Bitir onayı).
- Kamera sahnesinde ikon düğmeleri 52×52, aralarında ≥8 px.
- Ağrı ölçeği: 11 buton yerine 2 satır (0–5 / 6–10) 52 px kareler, seçili değer büyük yazıyla + yüz ikonu değil **sayı + kelime** ("6 – orta-şiddetli").

### 3.5 Bileşenler
1. **TodayCard** – "Bugün · 2/5" ilerleme halkası, "Sıradaki: Topuk Kaydırma · 10×2 · hedef 60°", tek 56 px "Başla". Ana sayfanın ilk ekranı.
2. **ExerciseSheet (hazırlık)** – üstte 16:9 örnek (oynat/½× yalnızca), 3 madde talimat (fazlası "Devamı"), "Telefon yerleşimi" mini çizimi (telefon–hasta–mesafe, egzersiz `view`'üne göre), ağrı öncesi ölçek, yapışkan alt "Başla" düğmesi (kaydırma gerekmez).
3. **CameraStage** – tam ekran video; üst şerit: egzersiz kısa adı + **tek** açı değeri; sağ üst PiP (varsayılan 30 %, S/M/L); alt bar: `Set 1/2 · 3/10` (display), ⏸, 🎤, "Bitir" (basılı tut). En fazla **bir** düzeltme mesajı aynı anda, 3 sn.
4. **CalibrationSteps** – 3 adımlı yatay gösterge (Işık · Görünürlük · Başlangıç pozisyonu), her biri ikon+kelime, aktif adımın talimatı tek cümle.
5. **Assistant** – tek bileşen: büyük 🎤 "Sor" (56 px), ⌨️, öneri çipleri ("Nasıl yapılır?", "Kaç tekrar kaldı?", "Ağrım var"), son cevap balonu ("Ne anladım" etiketiyle), ayarlar menüsünde ses seviyesi/kapat/eller serbest. Ses etkinleştirme ilk dokunuşta otomatik.
6. **ConcernButton** – "⚠ Bir sorun var" (her ekranda, ikincil stil, `--c-stop` kenarlık) → belirti seçim alt sayfası → 112 / doktora bildir.
7. **ConfirmSheet** – geri dönüşü zor eylemler (bitir, kaydetmeden çık, sesli komutla başlat) için alt sayfa, 2 büyük düğme.
8. **Caption** – koç cümlesinin yazılı karşılığı, sahnenin alt üçte birinde, yarı saydam `--s-bg` %80, `--t-body`.
9. **StatusPill** – durum rozeti; yalnızca kalıcı bilgi için (Aktif program, sürüm). Geçici bilgiler toast olarak 3 sn.
10. **ProgressChart** – Y ekseni 0'dan, hedef çizgisi `--c-action` kesikli, eksen yazıları `--t-caption`, "Tablo" geçişi 48 px.

### 3.6 Etkileşim kuralları
- Ekran başına bir birincil eylem.
- Sesle gelen komutlar ekranda "Ne anladım" olarak görünür; başlat/bitir/sonraki teyit ister.
- Durum mesajı önceliği: Güvenlik > Ölçüm güvenilmez > Form düzeltmesi > Bilgi. Aynı anda en fazla bir sahne mesajı; bilgi mesajları sahnede gösterilmez.
- Otomatik gizlenen içerik (asistan balonu 9 sn) acil/kırmızı bayrak içeriğinde gizlenmez (mevcut davranış korunmalı).
- Animasyonlar `prefers-reduced-motion` ile kapatılabilir.

### 3.7 Erişilebilirlik kontrol listesi
- Metin kontrastı ≥7:1 (AAA) gövdede, ≥4,5:1 her yerde.
- %200 yazı büyütmede yatay kaydırma yok, egzersiz adı kısaltılmış biçime geçer.
- Altyazı (ses kapalıysa otomatik açık), tekrar sayıldığında titreşim (`navigator.vibrate`, destekleniyorsa).
- Tüm ikon düğmelerinde `aria-label` (mevcut, korunmalı), canlı bölgeler `aria-live="polite"`; güvenlik `assertive`.

### 3.8 Uygulama yolu (öneri)
1. `src/styles.css` içine yukarıdaki tokenları `:root` olarak ekle, mevcut `--primary/--warn/--good`'u yeni tokenlara eşle (görsel kırılma olmadan geçiş).
2. `.s3-*`, `.pip-*`, `.ref-controls`, `.pain-scale` için `--tap-min` uygula (en hızlı kazanım, UX-Y1).
3. `AssistantDock` + `VoiceAssistantControl` birleştir; `ConcernButton` ve `ConfirmSheet` ekle (UX-K1, UX-K2).
4. `PatientHome` → sekmeli yapı + `TodayCard` (UX-Y2).
5. Her adımda mevcut E2E (`tests/e2e/run-e2e.mjs`, `run-v4.mjs`) ve bu rapordaki dokunma/yazı denetimi tekrar çalıştırılmalı.
