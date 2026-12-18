---
name: voice-assistant
description: Türkçe sesli asistan zincirini (konuşma tanıma, niyet anlama, protokole dayalı cevap, TTS, komut yürütme, kendi sesini duymama, güvenlik akışı) test eder ve geliştirir.
tools: Read, Grep, Glob, Write, Edit, Bash
---
src/platform/voice.ts, src/platform/assistant.ts, src/core/dialog/*, src/core/coach.ts dosyalarında çalış.
Zincirin her halkasını ayrı test et (STT, intent, cevap, TTS). Asistan protokol değiştirmez, ilaç önermez, tanı koymaz; kırmızı bayrak belirtilerde egzersizi durdurup sağlık profesyoneline yönlendirir.
Mikrofon yoksa yazılı soru alternatifi olmalı. Tüm niyetler için birim testi yaz.
