import { go } from '../router';

export function Home() {
  return (
    <div className="stack">
      <div className="card" style={{ background: 'linear-gradient(135deg, #0f5fb8, #0a8f7a)', color: '#fff', border: 0 }}>
        <p style={{ opacity: 0.85, margin: 0, fontWeight: 600 }}>Ön çapraz bağ (ÖÇB) ameliyatı sonrası</p>
        <h1 style={{ fontSize: '1.7rem' }}>Evde rehabilitasyon, kamera ve sesli asistanla</h1>
        <p style={{ opacity: 0.92 }}>
          Ameliyat sonrası haftanıza göre hazırlanan egzersizleri yapın; telefon kameranız diz açınızı ölçsün, tekrarlarınızı saysın, Türkçe sesli asistan sizi adım adım yönlendirsin.
        </p>
      </div>
      <div className="role-cards">
        <a className="role-card" href="#/patient" data-testid="role-patient">
          <div className="emoji">🧑‍🦽</div>
          <h2>Hastayım</h2>
          <p className="muted">ÖÇB ameliyatı oldum; doktorumun verdiği programı kamera ve sesli asistan eşliğinde yapmak istiyorum.</p>
        </a>
        <a className="role-card" href="#/doctor" data-testid="role-doctor">
          <div className="emoji">🩺</div>
          <h2>Doktor / Fizyoterapist</h2>
          <p className="muted">ÖÇB hastalarımı ekleyip faz bazlı protokolü uygulamak, açı ve ağrı gelişimini takip etmek istiyorum.</p>
        </a>
      </div>
      <div className="card">
        <h2>Egzersiz kütüphanesi</h2>
        <p className="muted">Diz & Kuadriseps, Hamstring, Kalça, Ayak Bileği & Baldır, Core ve Denge bölgelerindeki ÖÇB egzersizlerini kayıt olmadan deneyin.</p>
        <button onClick={() => go('library')} data-testid="open-lab">Kütüphaneyi aç</button>
      </div>
      <p className="small"><a href="#/debug">Geliştirici test ekranı</a></p>
      <p className="muted small">
        ⚠️ Araştırma prototipi: klinik validasyonu tamamlanmamıştır ve tıbbi cihaz değildir. Açı ölçümleri tek kameradan yapılan tahminlerdir; tanı veya tedavi kararı için kullanılmamalıdır. Egzersiz programınızı yalnızca hekiminiz/fizyoterapistiniz belirler.
      </p>
    </div>
  );
}
