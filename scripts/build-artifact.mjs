// Assembles dist-artifact/index.html: a single self-contained, camera-less preview page.
import { readFileSync, writeFileSync } from 'node:fs';
const js = readFileSync('dist-artifact/app.js', 'utf8').replace(/<\/script/gi, '<\\/script');
const css = readFileSync('dist-artifact/style.css', 'utf8');
const html = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>OrthoRehab AI</title>
<meta name="claude:search" content="Ortopedik rehabilitasyon uygulamasının önizlemesi: hasta egzersiz ekranı ve doktor paneli. Sentetik iskelet animasyonuyla eklem açısı ölçümü, tekrar sayımı ve hatalı form uyarıları denenir; doktor hasta ekler, egzersiz programı yazar, ilerleme grafiklerini izler. Fizik tedavi ve egzersiz takip uygulaması.">
<style>${css}</style>
</head>
<body>
<div id="root"><p style="font-family:system-ui;padding:24px">OrthoRehab AI yükleniyor…</p></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script>
${js}
</script>
</body>
</html>
`;
writeFileSync('dist-artifact/index.html', html);
console.log('dist-artifact/index.html', html.length, 'bytes');
