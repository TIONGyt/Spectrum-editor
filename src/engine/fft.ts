import type { AudioFrameData } from '../types/visualizer';

export const FFT_SIZE = 2048;
export const NUM_BANDS = 96;
export const WAVEFORM_POINTS = 256;

const MIN_DB = -84;
const MAX_DB = -12;
const MIN_FREQ = 28;
const MAX_FREQ = 15500;

/**
 * In-place Radix-2 Cooley-Tukey FFT optimized for real-time & offline audio analysis.
 */
export class Radix2FFT {
  readonly size: number;
  private readonly cosTable: Float32Array;
  private readonly sinTable: Float32Array;
  private readonly bitRev: Uint32Array;
  private readonly window: Float32Array;

  constructor(size: number = FFT_SIZE) {
    this.size = size;
    const half = size >> 1;
    this.cosTable = new Float32Array(half);
    this.sinTable = new Float32Array(half);
    for (let i = 0; i < half; i++) {
      const angle = (2 * Math.PI * i) / size;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }

    this.bitRev = new Uint32Array(size);
    const bits = Math.round(Math.log2(size));
    for (let i = 0; i < size; i++) {
      let x = i;
      let y = 0;
      for (let b = 0; b < bits; b++) {
        y = (y << 1) | (x & 1);
        x >>= 1;
      }
      this.bitRev[i] = y;
    }

    // Periodic Hann window
    this.window = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      this.window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
    }
  }

  /**
   * Computes dB-normalized magnitude spectrum [0..1] of length size/2 from a mono PCM slice.
   */
  computeSpectrum(
    pcmSlice: Float32Array,
    realBuf: Float32Array,
    imagBuf: Float32Array,
    outMag: Float32Array
  ): void {
    const n = this.size;
    for (let i = 0; i < n; i++) {
      const rev = this.bitRev[i];
      realBuf[rev] = (pcmSlice[i] || 0) * this.window[i];
      imagBuf[rev] = 0;
    }

    for (let len = 2; len <= n; len <<= 1) {
      const halfLen = len >> 1;
      const step = n / len;
      for (let i = 0; i < n; i += len) {
        let k = 0;
        for (let j = 0; j < halfLen; j++) {
          const idx1 = i + j;
          const idx2 = idx1 + halfLen;
          const c = this.cosTable[k];
          const s = this.sinTable[k];
          const tr = realBuf[idx2] * c + imagBuf[idx2] * s;
          const ti = imagBuf[idx2] * c - realBuf[idx2] * s;
          realBuf[idx2] = realBuf[idx1] - tr;
          imagBuf[idx2] = imagBuf[idx1] - ti;
          realBuf[idx1] += tr;
          imagBuf[idx1] += ti;
          k += step;
        }
      }
    }

    const half = n >> 1;
    // Scale compensation for Hann window (~0.5 coherent gain)
    const invN = 2.0 / n;
    const dbRange = MAX_DB - MIN_DB;

    for (let i = 0; i < half; i++) {
      const re = realBuf[i];
      const im = imagBuf[i];
      const mag = Math.sqrt(re * re + im * im) * invN;
      const db = 20 * Math.log10(Math.max(mag, 1e-7));
      const norm = (db - MIN_DB) / dbRange;
      outMag[i] = norm <= 0 ? 0 : norm >= 1 ? 1 : norm;
    }
  }
}

/**
 * Maps linear FFT bins (0..1) into perceptually spaced logarithmic musical bands (28Hz - 15.5kHz)
 * with subtle treble compensation so high hats and vocals remain crisp alongside heavy sub-bass.
 */
export function mapLinearBinsToLogBands(
  linearBins: Float32Array,
  sampleRate: number,
  outBands: Float32Array,
  prevBands?: Float32Array,
  smoothing: number = 0.72
): { bass: number; energy: number } {
  const nyquist = sampleRate / 2;
  const binCount = linearBins.length;
  const numBands = outBands.length;
  const logMin = Math.log(MIN_FREQ);
  const logMax = Math.log(Math.min(MAX_FREQ, nyquist * 0.96));
  const logSpan = logMax - logMin;

  let bassSum = 0;
  let bassCount = 0;
  let energySum = 0;

  for (let b = 0; b < numBands; b++) {
    const t0 = b / numBands;
    const t1 = (b + 1) / numBands;
    const f0 = Math.exp(logMin + t0 * logSpan);
    const f1 = Math.exp(logMin + t1 * logSpan);

    const startIdx = Math.max(1, Math.floor((f0 / nyquist) * binCount));
    const endIdx = Math.min(binCount - 1, Math.max(startIdx, Math.ceil((f1 / nyquist) * binCount)));

    // Blend peak & mean inside each band for punchy transients + smooth fullness
    let sum = 0;
    let peak = 0;
    let count = 0;
    for (let i = startIdx; i <= endIdx; i++) {
      const v = linearBins[i];
      sum += v;
      if (v > peak) peak = v;
      count++;
    }
    const mean = count > 0 ? sum / count : 0;
    // Slight high-frequency tilt compensation (+0% at bass -> +22% at highs)
    const tilt = 1.0 + t0 * 0.22;
    const raw = Math.min(1, (mean * 0.45 + peak * 0.55) * tilt);

    // Fast attack, smooth musical release
    let val = raw;
    if (prevBands) {
      const prev = prevBands[b];
      if (raw >= prev) {
        val = prev * (smoothing * 0.35) + raw * (1 - smoothing * 0.35);
      } else {
        val = prev * smoothing + raw * (1 - smoothing);
      }
      prevBands[b] = val;
    }

    outBands[b] = val;
    energySum += val;
    if (f0 <= 165) {
      bassSum += val;
      bassCount++;
    }
  }

  // Subtle spatial smoothing pass so adjacent bands flow naturally without jagged aliasing
  if (numBands > 4) {
    let prevVal = outBands[0];
    for (let i = 1; i < numBands - 1; i++) {
      const cur = outBands[i];
      const next = outBands[i + 1];
      outBands[i] = prevVal * 0.14 + cur * 0.72 + next * 0.14;
      prevVal = cur;
    }
  }

  const bass = bassCount > 0 ? Math.min(1, (bassSum / bassCount) * 1.15) : 0;
  const energy = numBands > 0 ? Math.min(1, energySum / numBands) : 0;
  return { bass, energy };
}

/**
 * Offline frame-by-frame analyzer used during MP4 export so every exact video frame timestamp
 * gets deterministic, artifact-free spectrum + waveform + bass measurements directly from PCM.
 */
export class OfflineAudioAnalyzer {
  private readonly mono: Float32Array;
  private readonly sampleRate: number;
  private readonly fft: Radix2FFT;
  private readonly pcmSlice = new Float32Array(FFT_SIZE);
  private readonly realBuf = new Float32Array(FFT_SIZE);
  private readonly imagBuf = new Float32Array(FFT_SIZE);
  private readonly linearBins = new Float32Array(FFT_SIZE >> 1);
  private readonly prevBands = new Float32Array(NUM_BANDS);
  private readonly bands = new Float32Array(NUM_BANDS);
  private readonly waveform = new Float32Array(WAVEFORM_POINTS);
  private smoothedBass = 0;

  constructor(audioBuffer: AudioBuffer) {
    this.sampleRate = audioBuffer.sampleRate;
    const length = audioBuffer.length;
    const channels = audioBuffer.numberOfChannels;
    this.mono = new Float32Array(length);

    if (channels === 1) {
      this.mono.set(audioBuffer.getChannelData(0));
    } else {
      const left = audioBuffer.getChannelData(0);
      const right = audioBuffer.getChannelData(1);
      for (let i = 0; i < length; i++) {
        this.mono[i] = (left[i] + right[i]) * 0.5;
      }
    }

    this.fft = new Radix2FFT(FFT_SIZE);
  }

  getFrameAt(timeSec: number, fps: number): AudioFrameData {
    const centerSample = Math.floor(timeSec * this.sampleRate);
    const startSample = centerSample - (FFT_SIZE >> 1);
    const totalLen = this.mono.length;

    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = startSample + i;
      this.pcmSlice[i] = idx >= 0 && idx < totalLen ? this.mono[idx] : 0;
    }

    this.fft.computeSpectrum(this.pcmSlice, this.realBuf, this.imagBuf, this.linearBins);

    // Frame-rate compensated smoothing (equivalent feel at 30fps and 60fps)
    const smoothing = fps >= 50 ? 0.78 : 0.62;
    const { bass, energy } = mapLinearBinsToLogBands(
      this.linearBins,
      this.sampleRate,
      this.bands,
      this.prevBands,
      smoothing
    );

    const bassDecay = fps >= 50 ? 0.72 : 0.54;
    this.smoothedBass =
      bass > this.smoothedBass
        ? this.smoothedBass * 0.25 + bass * 0.75
        : this.smoothedBass * bassDecay + bass * (1 - bassDecay);

    // Downsample centered 1024-sample window into 256 smooth waveform points
    const waveStart = FFT_SIZE >> 2;
    const waveSpan = FFT_SIZE >> 1;
    const step = waveSpan / WAVEFORM_POINTS;
    for (let i = 0; i < WAVEFORM_POINTS; i++) {
      const s0 = Math.floor(waveStart + i * step);
      const s1 = Math.min(FFT_SIZE, Math.max(s0 + 1, Math.floor(waveStart + (i + 1) * step)));
      let acc = 0;
      for (let j = s0; j < s1; j++) {
        acc += this.pcmSlice[j];
      }
      this.waveform[i] = acc / (s1 - s0);
    }

    return {
      bands: this.bands,
      waveform: this.waveform,
      bass: this.smoothedBass,
      energy,
    };
  }
}

/**
 * Extracts lightweight waveform overview peaks for the scrubbable timeline UI.
 */
export function extractWaveformOverview(audioBuffer: AudioBuffer, bars: number = 140): number[] {
  const ch = audioBuffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0.01;

  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(ch.length, start + blockSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 128));
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(ch[j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return peaks.map((p) => Math.max(0.08, p / maxPeak));
}

/**
 * Real-time helper converting Web Audio AnalyserNode arrays into identical AudioFrameData.
 */
export class LiveAudioFrameAdapter {
  private readonly linearBins = new Float32Array(FFT_SIZE >> 1);
  private readonly byteFreq = new Uint8Array(FFT_SIZE >> 1);
  private readonly floatTime = new Float32Array(FFT_SIZE);
  private readonly prevBands = new Float32Array(NUM_BANDS);
  private readonly bands = new Float32Array(NUM_BANDS);
  private readonly waveform = new Float32Array(WAVEFORM_POINTS);
  private smoothedBass = 0;

  sampleFromAnalyser(analyser: AnalyserNode, sampleRate: number): AudioFrameData {
    analyser.getByteFrequencyData(this.byteFreq);
    analyser.getFloatTimeDomainData(this.floatTime);

    for (let i = 0; i < this.linearBins.length; i++) {
      this.linearBins[i] = this.byteFreq[i] / 255;
    }

    const { bass, energy } = mapLinearBinsToLogBands(
      this.linearBins,
      sampleRate,
      this.bands,
      this.prevBands,
      0.74
    );

    this.smoothedBass =
      bass > this.smoothedBass
        ? this.smoothedBass * 0.25 + bass * 0.75
        : this.smoothedBass * 0.74 + bass * 0.26;

    const step = this.floatTime.length / WAVEFORM_POINTS;
    for (let i = 0; i < WAVEFORM_POINTS; i++) {
      const idx = Math.min(this.floatTime.length - 1, Math.floor(i * step));
      this.waveform[i] = this.floatTime[idx];
    }

    return {
      bands: this.bands,
      waveform: this.waveform,
      bass: this.smoothedBass,
      energy,
    };
  }

  /**
   * Gentle ambient idle motion when audio is loaded but paused (near-flat resting line with subtle breath).
   */
  sampleIdle(timeSec: number): AudioFrameData {
    for (let i = 0; i < NUM_BANDS; i++) {
      const target = 0.03 + 0.025 * Math.sin(timeSec * 1.4 + i * 0.16) ** 2;
      this.prevBands[i] = this.prevBands[i] * 0.88 + target * 0.12;
      this.bands[i] = this.prevBands[i];
    }
    for (let i = 0; i < WAVEFORM_POINTS; i++) {
      const x = i / WAVEFORM_POINTS;
      const env = Math.sin(x * Math.PI);
      this.waveform[i] = Math.sin(x * Math.PI * 4 + timeSec * 1.6) * 0.035 * env;
    }
    this.smoothedBass = this.smoothedBass * 0.9;
    return {
      bands: this.bands,
      waveform: this.waveform,
      bass: this.smoothedBass,
      energy: 0.03,
    };
  }
}
