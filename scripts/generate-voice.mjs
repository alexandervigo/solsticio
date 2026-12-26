import fs from 'node:fs';
import path from 'node:path';

/**
 * Genera una línea de voz limpia en formato WAV (24 kHz, 16-bit PCM mono)
 * usando la API oficial de Gemini TTS y la guarda directamente en public/audio/sfx/.
 *
 * Uso:
 *   node scripts/generate-voice.mjs [outputName] [voiceName] [text] [style]
 */

function loadEnvKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return '';
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, '').trim();
  }
  return '';
}

function pcm16ToWav(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function main() {
  const apiKey = loadEnvKey();
  if (!apiKey) {
    console.error('ERROR: Falta GEMINI_API_KEY en d:\\REVOLUCION\\.env');
    process.exit(1);
  }

  const outputName = process.argv[2] || 'ult_lyra_voice.wav';
  const voiceName = process.argv[3] || 'Kore';
  const text = process.argv[4] || 'The power of the sun';
  const style =
    process.argv[5] ||
    'Commanding, intense dark-fantasy sorceress voice with epic cinematic gravity and power. Crisp studio English diction, slow deliberate cadence with resonant emphasis on power and sun, zero background noise.';
  const language = process.argv[6] || 'English';

  const model = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = `Speak the exact following line in ${language} following these direction notes (do not add any extra words).\nStyle: ${style}\nLine: ${text}`;

  console.log(`Generando "${text}" con voz ${voiceName} (${model})...`);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`Error API (${res.status}): ${errText}`);
    process.exit(1);
  }

  const json = await res.json();
  const part = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) {
    console.error('No se recibió audio en la respuesta:', JSON.stringify(json, null, 2));
    process.exit(1);
  }

  const mimeType = part.inlineData.mimeType || 'audio/L16;rate=24000';
  const rawBuf = Buffer.from(part.inlineData.data, 'base64');

  let finalBuf = rawBuf;
  if (!mimeType.includes('wav')) {
    const rateMatch = mimeType.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    finalBuf = pcm16ToWav(rawBuf, sampleRate, 1, 16);
  }

  const outPath = path.resolve(process.cwd(), 'public', 'audio', 'sfx', outputName);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, finalBuf);
  const seconds = (rawBuf.length / (24000 * 2)).toFixed(2);
  console.log(`OK: Guardado ${outPath} (${finalBuf.length} bytes, ~${seconds}s, ${mimeType})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
