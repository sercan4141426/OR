# COMPETITOR_ANALYSIS – Fizifix (kamuya açık bilgiler)

İncelenen sayfalar (16.12.2026): `https://fizifix.com/tr` (ana sayfa), `https://fizifix.com/tr/blog/egzersiz-videolari-hasta-egitimi`.
Kaynak kod, lisanslı videolar, marka öğeleri ve özgün tasarım **kopyalanmadı**; yalnızca işlevsel özellikler referans alındı.
Demo videosu (`/landing/ai-session/session.mp4`) bu ortamdan izlenemedi; aşağıdaki bilgiler sayfa metinlerinden derlenmiştir.

## 1. Gözlenen ürün yapısı

| Alan | Fizifix (sayfadan) | OrthoRehab AI v2 |
|---|---|---|
| Hedef | Fizyoterapistler için klinik yönetim + hasta ev programı (SaaS, ücretli planlar) | ÖÇB sonrası hasta + hekim/fizyoterapist paneli (araştırma prototipi) |
| Egzersiz içeriği | "1.500+ egzersiz videosu", sesli anlatım, bölge etiketleri (ör. "Core & Karın Bölgesi", "Sırt & Postür", "Omuz & Üst Sırt") | 20 ÖÇB egzersizi (12 kamera ile açı ölçümlü, 8 sesli zamanlayıcılı), 6 anatomik bölge, ön/arka vücut haritası, özgün 3D avatar animasyonları (taslak), sesli anlatım |
| Kamera analizi ("Fizi Motion AI") | Eklem açıları + hareket açıklığı ("geometrik ölçüm"), tekrar sayısı; AI ile duruş bozukluğu gözlemi ("belin aşırı çukurlaşması", "omuzların öne düşmesi") | Eklem açısı, doğru/hatalı tekrar, sabit ekstremite izleme, egzersize özgü kompansasyon kriterleri, ölçüm güvenilirliği |
| Gizlilik | "Görüntünüzü kaydetmeden ve paylaşmadan, analizi cihazınızda" | Aynı ilke: cihaz üzerinde işleme, video kaydı yok |
| Geri bildirim | Görsel işaretler + Türkçe sesli asistan | Renkli iskelet (yeşil/sarı/kırmızı/gri + metin/simge), öncelikli ve tekrarı sınırlanmış Türkçe sesli geri bildirim, sesli komutlar |
| Hedef takibi | Fizyoterapistin belirlediği hedeflerle karşılaştırma, raporlama | Hekim hedef açısı, faz kilometre taşları, ROM/ağrı grafikleri, CSV |
| Klinik yönetim | Randevu takvimi, SMS, finans, şablonlar, anketler, çoklu fizyoterapist | Yok (kapsam dışı): yalnızca hasta-program-seans |
| Platform | Web + mobil | PWA (telefon tarayıcısı) + Capacitor Android/iOS iskeleti |

## 2. Blog yazısından çıkan tasarım ilkeleri → bizdeki karşılığı

| İlke (blog) | Uygulama |
|---|---|
| Hareketi başından sonuna, gerçek hızda göster | Referans panel döngüsel oynatır; 1× gerçek tempo, 0,5× yavaş |
| Başlangıç pozisyonunu net göster | "Başlangıç" ve "Bitiş" dondurma düğmeleri + hedef pozisyon gölgesi |
| Doğru kamera açısını seç (diz hizası → önden, gövde eğimi → yandan) | Her egzersizde kamera yönü tanımlı; kalibrasyonda açı kontrolü |
| Sık yapılan hatayı göster | Hatalı hareket simülasyonu (sentetik demo) ve hatalı tekrar uyarıları; referansta "yaygın hata" gösterimi sonraki adımda |
| Kısa, gündelik dil | "Dizinizi düz tutun", "Sol ayağınızı sabit tutun" gibi sesli ifadeler |
| Güvenlik notu | Faz/greft kısıtları, ağrı ≥ 6 uyarısı, "ağrı artarsa durun" talimatı |
| Videonun sınırı: geri bildirim yok | Kamera analizi geri bildirimi verir; güvenilir değilse bunu açıkça söyler |

## 3. Farklılaşma fırsatları
1. **Ölçüm güvenilirliğinin şeffaflığı:** her karede güvenilirlik yüzdesi, gri "güvenilmez" segmentler, ret nedenleri (geliştirici ekranı).
2. **Sabit ekstremite izleme:** tek bacak egzersizlerinde karşı bacağın hareketi ayrı değerlendirilir.
3. **ÖÇB'ye özgü protokol:** greft tipi/menisküs onarımına göre kısıtlar, faz kriterleri.
4. **Açık doğrulama planı ve ölçülebilir metrikler** (bu depo içinde).

## 4. Eksiklerimiz (rakibe göre)
- Gerçek eğitmen videoları yok (özgün 3D avatar, uzman onayı bekleyen taslak).
- Klinik yönetim (randevu, SMS, faturalama), çoklu kullanıcı/sunucu yok.
- Egzersiz kütüphanesi küçük (ÖÇB odaklı 20 egzersiz).
