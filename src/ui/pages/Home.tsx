import { go } from '../router';

export function Home() {
  return (
    <div className="stack">
      <div className="card" style={{ background: 'linear-gradient(135deg, #0f5fb8, #0a8f7a)', color: '#fff', border: 0 }}>
        <h1>OrthoRehab AI</h1>
        <p style={{ opacity: 0.9 }}>
          Telefon kamerası ile ortopedik rehabilitasyon egzersizlerinizi yapın; eklem açınız, tekrar sayınız ve hareket kaliteniz yapay zekâ ile anlık ölçülsün.
        </p>
      </div>
      <div className="role-cards">
        <a className="role-card" href="#/patient" data-testid="role-patient">
          <div className="emoji">🧑‍🦽</div>
          <h2>Hastayım</h2>
          <p className="muted">Doktorumun verdiği egzersiz programını kamera eşliğinde yapmak istiyorum.</p>
        </a>
        <a className="role-card" href="#/doctor" data-testid="role-doctor">
          <div className="emoji">🩺</div>
          <h2>Doktor / Fizyoterapist</h2>
          <p className="muted">Hasta ekleyip egzersiz programı yazmak ve ilerlemeyi takip etmek istiyorum.</p>
        </a>
      </div>
      <div className="card">
        <h2>Analiz laboratuvarı</h2>
        <p className="muted">Kayıt gerektirmeden herhangi bir egzersizi kamerayla ya da sentetik iskelet verisiyle deneyin.</p>
        <button onClick={() => go('lab')} data-testid="open-lab">Laboratuvarı aç</button>
      </div>
      <p className="muted small">
        ⚠️ Bu uygulama bir prototiptir ve tıbbi cihaz değildir. Ölçümler bilgilendirme amaçlıdır; egzersiz programınızı yalnızca sağlık profesyoneliniz belirlemelidir.
      </p>
    </div>
  );
}
