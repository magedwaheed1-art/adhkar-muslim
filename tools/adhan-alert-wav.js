const SAMPLE_RATE = 22050;
const TONE_NOTES = [
  { frequency: 784, duration: 0.42 },
  { frequency: 988, duration: 0.42 },
  { frequency: 1175, duration: 0.42 },
  { frequency: 988, duration: 0.42 },
  { frequency: 784, duration: 0.42 },
];
const GAP_SECONDS = 0.08;

export function buildAdhanAlertWav() {
  const duration = TONE_NOTES.reduce((sum, note) => sum + note.duration + GAP_SECONDS, 0);
  const frameCount = Math.ceil(duration * SAMPLE_RATE);
  const wav = Buffer.alloc(44 + frameCount * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frameCount * 2, 40);

  let noteStart = 0;
  for (const note of TONE_NOTES) {
    const noteFrames = Math.floor(note.duration * SAMPLE_RATE);
    const attackFrames = Math.floor(0.025 * SAMPLE_RATE);
    const releaseFrames = Math.floor(0.06 * SAMPLE_RATE);
    for (let frame = 0; frame < noteFrames; frame += 1) {
      const attack = Math.min(1, frame / attackFrames);
      const release = Math.min(1, (noteFrames - frame) / releaseFrames);
      const envelope = Math.min(attack, release);
      const sample =
        Math.sin((2 * Math.PI * note.frequency * frame) / SAMPLE_RATE) *
        envelope *
        0.32 *
        32767;
      wav.writeInt16LE(Math.round(sample), 44 + (noteStart + frame) * 2);
    }
    noteStart += noteFrames + Math.floor(GAP_SECONDS * SAMPLE_RATE);
  }

  return wav;
}
