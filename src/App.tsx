import { PatientGuard } from './ui/pages/PatientGuard';
import { useEffect } from 'react';
import { useHashRoute } from './ui/router';
import { Home } from './ui/pages/Home';
import { Lab } from './ui/pages/Lab';
import { PatientLogin } from './ui/pages/PatientLogin';
import { PatientRegister } from './ui/pages/PatientRegister';
import { PatientHome } from './ui/pages/PatientHome';
import { PatientExercise } from './ui/pages/PatientExercise';
import { ImportProgram } from './ui/pages/ImportProgram';
import { DoctorGate } from './ui/pages/DoctorGate';
import { DoctorDashboard } from './ui/pages/DoctorDashboard';
import { DoctorPatient } from './ui/pages/DoctorPatient';
import iconUrl from './assets/icon.svg';
import { DebugPanel } from './ui/pages/DebugPanel';
import { IsometricLab } from './ui/pages/IsometricLab';

function Page({ parts }: { parts: string[] }) {
  const [a, b, c, d] = parts;
  switch (a) {
    case undefined:
      return <Home />;
    case 'lab':
    case 'library':
      return <Lab exerciseId={b} />;
    case 'debug':
      return <DebugPanel />;
    case 'isometric':
      return <IsometricLab />;
    case 'import':
      return <ImportProgram code={b ?? ''} />;
    case 'patient':
      if (!b) return <PatientLogin />;
      if (b === 'register') return <PatientRegister />;
      if (c === 'exercise' && d) return <PatientGuard patientId={b}><PatientExercise patientId={b} assignmentId={d} /></PatientGuard>;
      return <PatientGuard patientId={b}><PatientHome patientId={b} /></PatientGuard>;
    case 'doctor':
      return (
        <DoctorGate>
          {b === 'patient' && c ? <DoctorPatient patientId={c} /> : <DoctorDashboard />}
        </DoctorGate>
      );
    default:
      return <div className="card">Sayfa bulunamadı. <a href="#/">Ana sayfa</a></div>;
  }
}

export function App() {
  const parts = useHashRoute();
  useEffect(() => {
    document.title = parts[0] === 'doctor' ? 'OrthoRehab AI · Doktor' : 'OrthoRehab AI';
  }, [parts]);
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <img src={iconUrl} alt="" />
          <span>OrthoRehab AI</span>
        </a>
        <span className="badge warn" title="Klinik validasyon tamamlanmamıştır">Araştırma prototipi</span>
        <span className="spacer" />
        {parts[0] === 'doctor' && <span className="badge">Doktor paneli</span>}
        {parts[0] === 'patient' && parts[1] && <span className="badge">Hasta</span>}
      </header>
      {import.meta.env.MODE === 'artifact' && (
        <div className="notice warn small" style={{ marginBottom: 12 }}>
          Önizleme sürümü: bu sayfada kamera ve dosya paylaşımı kapalıdır; egzersizleri “Sentetik demo” ile deneyin. Kameralı tam sürüm GitHub Pages üzerinden açılır.
        </div>
      )}
      <main>
        <Page parts={parts} />
      </main>
    </div>
  );
}
