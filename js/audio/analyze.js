// Quality checks on a decoded source file.

import { measureLoudness } from './loudness.js';
import { truePeakDb } from './truepeak.js';
import { detectContent } from './trim.js';
import { averageSpectrumDb } from './fft.js';

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const fmtDb = (x, unit = 'dB') => (Number.isFinite(x) ? `${x.toFixed(1)} ${unit}` : `−∞ ${unit}`);

function rms(ch, start, end) {
  let s = 0;
  for (let i = start; i < end; i++) s += ch[i] * ch[i];
  return Math.sqrt(s / Math.max(1, end - start));
}

function mean(ch) {
  let s = 0;
  for (let i = 0; i < ch.length; i++) s += ch[i];
  return s / Math.max(1, ch.length);
}

/** Counts runs of >= 3 consecutive samples at (or beyond) full scale. */
function countClipRuns(ch) {
  let runs = 0, len = 0;
  for (let i = 0; i < ch.length; i++) {
    if (Math.abs(ch[i]) >= 0.999) {
      len++;
      if (len === 3) runs++;
    } else len = 0;
  }
  return runs;
}

function correlation(a, b, start, end) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = start; i < end; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}

/** Highest frequency carrying real content: where the average spectrum falls off for good. */
function estimateBandwidth(channels, fs, start, end) {
  const size = 4096;
  const spec = averageSpectrumDb(channels, start, end, size);
  if (!spec) return null;
  const binHz = fs / size;
  // Smooth across ~200 Hz to ignore individual bins.
  const r = Math.max(1, Math.round(100 / binHz));
  const smooth = new Float64Array(spec.length);
  for (let k = 0; k < spec.length; k++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, k - r); j <= Math.min(spec.length - 1, k + r); j++) { s += spec[j]; c++; }
    smooth[k] = s / c;
  }
  let ref = -Infinity;
  for (let k = Math.round(200 / binHz); k < Math.round(5000 / binHz); k++) ref = Math.max(ref, smooth[k]);
  const threshold = ref - 70;
  for (let k = smooth.length - 1; k > 0; k--) {
    if (smooth[k] > threshold) return Math.min(fs / 2, (k + 1) * binHz);
  }
  return 0;
}

const LOSSY = new Set(['MP3', 'AAC', 'Vorbis', 'Opus', 'WMA', 'AC-3']);

/**
 * @param {Float32Array[]} channels decoded source (any channel count)
 * @param {number} fs decode sample rate
 * @param {object} probe header info from probe.js
 * @param {number} fileSize bytes
 * @param {number} thresholdDb silence threshold
 */
export function analyzeSource(channels, fs, probe, fileSize, thresholdDb) {
  const n = channels[0].length;
  const duration = n / fs;
  const checks = [];
  const add = (level, label, detail) => checks.push({ level, label, detail });

  const content = detectContent(channels, fs, thresholdDb);
  const silent = content.end <= content.start;
  const loudness = measureLoudness(channels, fs);
  const truePeak = truePeakDb(channels);

  // --- Format ---
  const codec = probe.codec || 'Unknown';
  const lossy = LOSSY.has(codec);
  const kbps = duration > 0 ? (fileSize * 8) / duration / 1000 : 0;
  if (lossy) {
    const rate = `${codec}, about ${Math.round(kbps)} kbps`;
    if (kbps < 128) add('bad', 'Low quality file', `${rate}. This will sound noticeably worse on a big system. Ask for a better copy (WAV, AIFF or a 256–320 kbps download) if possible.`);
    else if (kbps < 192) add('warn', 'Compressed file', `${rate}. Usable, but a higher quality copy would sound better.`);
    else add('ok', 'Compressed file, good bitrate', `${rate}.`);
  } else if (codec !== 'Unknown') {
    add('ok', 'Lossless source', `${codec}${probe.bitDepth ? `, ${probe.bitDepth}-bit` : ''}${probe.sampleRate ? `, ${(probe.sampleRate / 1000).toFixed(1)} kHz` : ''}.`);
  } else {
    add('info', 'Unrecognised format', 'The browser could decode it, but the format could not be identified.');
  }
  if (probe.sampleRate && probe.sampleRate < 44100) {
    add('warn', 'Low sample rate', `${(probe.sampleRate / 1000).toFixed(1)} kHz source. Expect reduced clarity.`);
  }
  if (probe.bitDepth && probe.bitDepth < 16) {
    add('warn', 'Low bit depth', `${probe.bitDepth}-bit source. Expect hiss.`);
  }

  if (silent) {
    add('bad', 'No audio found', 'The file appears to be silent.');
    return { duration, channels: channels.length, loudness, truePeak, content, checks, silent };
  }

  // --- Length ---
  if (duration < 3) add('warn', 'Very short', `Only ${duration.toFixed(1)} s long.`);
  if (duration > 15 * 60) add('info', 'Long file', `${Math.round(duration / 60)} minutes long. Is this the right file?`);

  // --- Clipping ---
  const clipRuns = channels.reduce((a, ch) => a + countClipRuns(ch), 0);
  const perMin = clipRuns / Math.max(duration / 60, 1 / 60);
  if (clipRuns > 50 && perMin > 5) add('warn', 'Distortion (clipping)', `${clipRuns} clipped sections found. The source was recorded or mastered too hot. This can't be fully repaired.`);
  else if (clipRuns > 0) add('info', 'Minor clipping', `${clipRuns} clipped section${clipRuns === 1 ? '' : 's'}. Probably inaudible.`);

  // --- Channels ---
  let channelNote = null;
  if (channels.length === 1) {
    add('info', 'Mono file', 'Will be output as stereo (same audio both sides).');
  } else if (channels.length >= 2) {
    const [L, R] = channels;
    const lr = db(rms(L, content.start, content.end));
    const rr = db(rms(R, content.start, content.end));
    if (lr < -70 && rr > -50) channelNote = 'leftSilent';
    else if (rr < -70 && lr > -50) channelNote = 'rightSilent';
    if (channelNote) {
      add('warn', `${channelNote === 'leftSilent' ? 'Left' : 'Right'} channel is silent`, 'Fixed: the other side is copied across so it plays from both speakers.');
    } else {
      const corr = correlation(L, R, content.start, content.end);
      if (corr < -0.7) {
        channelNote = 'invertRight';
        add('warn', 'Channels out of phase', 'Left and right cancel each other on a mono system (audio would sound thin or vanish). Fixed by flipping the right channel.');
      } else if (corr < -0.2) {
        add('warn', 'Partly out of phase', 'Stereo image is unusual and may sound thin on a mono speaker system. Listen before the show.');
      } else if (corr > 0.9995) {
        add('info', 'Mono recording', 'Both channels are identical.');
      }
    }
    if (channels.length > 2) add('info', `${channels.length}-channel file`, 'Will be mixed down to stereo.');
  }

  // --- DC offset ---
  const dc = Math.max(...channels.map((ch) => Math.abs(mean(ch))));
  if (dc > 0.005) add('info', 'DC offset', `Offset of ${(dc * 100).toFixed(1)} % removed.`);

  // --- Bandwidth ---
  const bandwidth = estimateBandwidth(channels, fs, content.start, content.end);
  if (bandwidth != null) {
    const khz = (bandwidth / 1000).toFixed(1);
    if (bandwidth < 11000) add('bad', 'Very dull / muffled', `Almost nothing above ${khz} kHz. This sounds like a phone, video call or very low quality recording.`);
    else if (bandwidth < 15500) add('warn', 'Dull sound', `Nothing above about ${khz} kHz. Typical of a low quality MP3 or a ripped video. A better copy would sound brighter.`);
  }

  // --- Levels ---
  if (loudness.integrated < -40) add('warn', 'Very quiet source', `${fmtDb(loudness.integrated, 'LUFS')}. Raising it this much will also raise any background hiss.`);
  if (loudness.range > 20) add('info', 'Very dynamic', `Loudness range ${loudness.range.toFixed(0)} LU: quiet parts will stay much quieter than loud parts.`);

  // --- Silence ---
  const lead = content.start / fs, tail = (n - content.end) / fs;
  if (lead > 0.5 || tail > 0.5) {
    add('info', 'Silence at start/end', `${lead.toFixed(1)} s at the start and ${tail.toFixed(1)} s at the end will be trimmed.`);
  }

  return { duration, channels: channels.length, loudness, truePeak, content, checks, channelNote, dc, bandwidth, clipRuns, kbps, silent };
}

export function worstLevel(checks) {
  const order = ['ok', 'info', 'warn', 'bad'];
  return checks.reduce((w, c) => (order.indexOf(c.level) > order.indexOf(w) ? c.level : w), 'ok');
}
