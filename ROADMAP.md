# ROADMAP – Ürün yol haritası

Tarih: 18.12.2026. Klinik içerikler **TASLAK – doktor onayı gerekir**. Süreler tahmindir.

## Faz 0 – Bu gece tamamlananlar (prototip)
Konuşan asistan ve güvenlik akışı, klinik şablon düzeltmeleri, program doğrulama, performans ön yüklemesi, doktor kaydı/PIN, hasta erişim kodu kapısı, KVKK onayı, 25 senaryoluk otomatik test paketi. Ayrıntı: ORTHOREHAB_OVERNIGHT_REPORT.md.

## Faz 1 – Gerçek cihaz doğrulaması (1–2 hafta)
1. iPhone (Safari) ve 2 Android (orta/düşük segment) üzerinde `?debug=1` ile ölçüm: kamera fps, çıkarım ms, ilk poz süresi, sesli cevap başlama süresi.
2. 3–5 gönüllüyle (hasta değil) sabit bacak oynaması ve gonyometre karşılaştırması (CLINICAL_VALIDATION_PLAN pilotu).
3. Gerçek Türkçe konuşma tanıma: 12 örnek soru × gürültülü/sessiz ortam × genç/yaşlı ses. Kaçan ifadeleri `intents.ts`'e ekleme.
4. Bulgulara göre: Web Worker çıkarımı, uyarlanabilir çözünürlük.

## Faz 2 – Klinik derinlik (3–6 hafta)
1. Egzersize özel form kontrolleri ve eşikler (B22), önden çekim modu ve dinamik valgus (B23).
2. Kamerayla ölçülebilen 4 zamanlayıcılı egzersizin ölçümlü hale gelmesi (B24).
3. `src/core/protocols/drafts.ts` taslaklarının doktor editöründe "kaynaklı taslak" olarak gösterilmesi. Her ameliyat türü için ayrı `SurgeryType`.
4. Yeni modüller: el bileği/ön kol (distal radius), ayak bileği (dorsifleksiyon, tek ayak topuk kaldırma), kalça (yan yatış abdüksiyon), yürüyüş/adım.
5. Ağrı ve belirti günlüğü, haftalık özet raporu (PDF).

## Faz 3 – Sunucu ve güvenlik (6–12 hafta; ticari ürün için zorunlu)
1. Kimlik doğrulama: doktor için doğrulanmış hesap, hasta için davet kodu ve OTP; rol tabanlı yetkilendirme (B15, B16).
2. Sunucu tarafı veri, şifreli depolama, Türkiye'de barındırma (KVKK), denetim kaydı (B21, B32).
3. İmzalı program dağıtımı ve cihazlar arası senkronizasyon (B18–B20).
4. Bildirimler: kırmızı bayrak uyarılarının doktora anlık iletilmesi (push/SMS), nöbet ve eskalasyon kuralı.

## Faz 4 – Regülasyon ve klinik validasyon
1. Tıbbi cihaz yazılımı sınıflandırması: AB MDR Kural 11 (muhtemelen Sınıf IIa), TİTCK; teknik dosya, risk yönetimi (ISO 14971), yazılım yaşam döngüsü (IEC 62304), kullanılabilirlik (IEC 62366).
2. Etik kurul onaylı validasyon çalışması: gonyometreye karşı Bland–Altman ve ICC; tekrar sayımında F1; sabit ekstremite yapay açı değişimi.
3. Klinik değerlendirme raporu. "Klinik olarak doğrulanmış" ifadesi ancak bu aşamadan sonra kullanılabilir.

## Faz 5 – Gelecek
Yüzeyel EMG entegrasyonu (BLE; arayüz taslağı PHYSIOTHERAPIST_REPORT'ta), gelişmiş biyomekanik analiz (3B, çoklu kamera), çok merkezli yönetim ve araştırma veri platformu (anonimleştirilmiş), Capacitor ile iOS/Android mağaza uygulaması.
