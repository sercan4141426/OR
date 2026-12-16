# CLINICAL_VALIDATION_PLAN – Klinik doğrulama planı (taslak)

> OrthoRehab AI klinik validasyonu tamamlanana kadar **araştırma prototipidir**. Bu plan bir etik kurul
> başvurusu değildir; uzman ekip tarafından gözden geçirilmesi gereken bir taslaktır.
> Gerçek hasta verisi geliştirme/test ortamına yüklenmemelidir.

## 1. Amaçlar
1. **Ölçüm geçerliliği:** kamera tabanlı diz fleksiyon/ekstansiyon, kalça fleksiyon/abdüksiyon/ekstansiyon ve ayak bileği açılarının referans ölçümle uyumu.
2. **Tekrar sayımı ve hatalı tekrar sınıflaması:** doğru/hatalı tekrar etiketlerinin uzman fizyoterapist değerlendirmesiyle uyumu.
3. **Sabit ekstremite tespiti:** karşı ekstremitenin hareket ettiği/etmediği durumların doğru ayrımı.
4. **Kullanılabilirlik ve güvenlik:** yaşlı hastalar dahil uygulamanın evde güvenle kullanılabilmesi.
5. **İzometrik modül (deneysel):** patella bölgesi mikro-hareket sinyalinin yüzeyel EMG ile ilişkisi.

## 2. Aşamalar

| Aşama | Katılımcı | Referans | Çıktı |
|---|---|---|---|
| 0 – Laboratuvar (hasta dışı) | Sağlıklı gönüllüler (n≈10), ekip üyeleri | Elektrogoniometre / IMU, uzman gözlemi | Filtre parametrelerinin gerçek kayıtlarla yeniden ayarlanması |
| 1 – Teknik doğrulama | Sağlıklı gönüllüler (n≈20) | 3B hareket analizi (optik) veya IMU + gonyometre | Açı doğruluğu (Bland-Altman), titreşim, sabit ekstremite doğruluğu |
| 2 – Klinik doğrulama | ÖÇB rekonstrüksiyonu sonrası hastalar (n≈30–40), etik kurul onayıyla | Fizyoterapist gonyometre ölçümü + video ile uzman puanlaması | Açı uyumu, tekrar/hatalı tekrar uyumu, kullanılabilirlik |
| 3 – Uyum ve sonuç | Randomize pilot | Standart ev programı vs uygulama | Egzersiz uyumu, ROM kazanımı, hasta memnuniyeti, istenmeyen olaylar |

## 3. Protokol taslağı (Aşama 1–2)
- **Egzersizler:** topuk kaydırma, düz bacak kaldırma, short/long arc quad, ayakta diz fleksiyonu, mini squat, oturup kalkma, ayakta kalça abdüksiyonu/fleksiyonu/ekstansiyonu.
- **Koşullar:** iki kamera yönü (önden/yandan), iki ışık düzeyi, iki mesafe, Android ve iPhone (en az 2'şer model), ön/arka kamera.
- **Referans:** her tekrarın tepe açısı; manuel gonyometre (iki değerlendirici, değerlendiriciler arası güvenilirlik raporlanır) ve mümkünse optik sistem.
- **Örneklem gerekçesi:** ±5° uyum sınırı ve beklenen fark SD ≈ 5° için Bland-Altman tabanlı hesap (istatistikçi ile netleştirilecek).

## 4. Birincil ve ikincil sonlanımlar
- Birincil: tepe diz fleksiyon açısında ortalama fark ve %95 uyum sınırları (hedef: |fark| ≤ 5°, LoA ≤ ±10°); ICC(2,1).
- İkincil: tekrar sayım doğruluğu; hatalı tekrar sınıflamasında duyarlılık/özgüllük; sabit ekstremite yanlış hareket oranı; "ölçüm güvenilir değil" durumunun oranı ve uygunluğu; SUS kullanılabilirlik skoru (≥ 65 yaş alt grubu ayrıca).

## 5. Güvenlik ve etik
- Yerel etik kurul onayı, aydınlatılmış onam; KVKK uyumu (açık rıza, veri minimizasyonu).
- Görüntü cihaz üzerinde işlenir; araştırma için gerekli **yalnızca anatomik nokta koordinatları** ve uzman puanları, anonim kimliklerle saklanır. Video kaydı yalnızca uzman puanlaması için, ayrı onamla, şifreli ve süreli tutulur.
- Hekim tarafından belirlenen hareket sınırları uygulama tarafından otomatik değiştirilmez; protokol şablonları uzman onayı olmadan etkinleştirilmez.
- Ağrı ≥ 6/10 veya şişlik artışında egzersizin durdurulması talimatı; istenmeyen olay bildirimi.
- Uygulama, doğrulama tamamlanana kadar tanı/tedavi kararında kullanılmaz.

## 6. İzometrik modül – EMG senkronizasyonu (Aşama 0–1)
- Yüzeyel EMG (vastus medialis/lateralis, hamstring) ile eş zamanlı kayıt; uygulama dışa aktarımı `performance.timeOrigin + t` zaman damgalarını içerir.
- Analiz: patella bölgesi dikey kayma ve mikro-hareket enerjisi ile RMS-EMG arasında çapraz korelasyon, gecikme, istemli kasılma/gevşeme sınıflama başarısı.
- Sonuç ne olursa olsun, kamera sinyali **kas kuvveti ölçümü olarak** sunulmayacaktır.

## 7. Yazılım hazırlığı (bu depoda mevcut)
- Geliştirici ekranı (`#/debug`): ham/filtreli nokta kaydı, CSV/JSON dışa aktarma (görüntüsüz).
- `scripts/tune-filters.ts`, `scripts/compare-v1-v2.ts`, `tests/bench/run-model-bench.mjs`: kayıtlar üzerinde yeniden ayarlama ve karşılaştırma.
- Animasyonlar "uzman onayı bekliyor" olarak işaretli; uzman onayı sonrası etiket kaldırılmalı.
