// Generates the original Turkish fallback voice clips (public/voice/*.mp3) with espeak-ng + lame.
// Used only when the device has no working Turkish speech synthesis voice.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIP_TEXTS } from '../src/platform/voiceClips.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/voice');
mkdirSync(out, { recursive: true });
const manifest = {};
for (const [id, text] of Object.entries(CLIP_TEXTS)) {
  const wav = join(out, `${id}.wav`);
  const mp3 = join(out, `${id}.mp3`);
  execFileSync('espeak-ng', ['-v', 'tr', '-s', '150', '-p', '45', '-w', wav, text]);
  execFileSync('lame', ['--quiet', '-V', '7', '-m', 'm', wav, mp3]);
  unlinkSync(wav);
  manifest[id] = text;
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest));
console.log(`voice clips: ${Object.keys(manifest).length}`);
