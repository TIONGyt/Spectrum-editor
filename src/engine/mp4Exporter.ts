import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  getOutputDimensions,
  type AudioTrimRange,
  type BackdropSettings,
  type EncoderMode,
  type ExportProgress,
  type ExportSettings,
  type LyricLine,
  type LyricsSettings,
  type SongMetadata,
  type SpectrumSettings,
  type TextOverlaySettings,
} from '../types/visualizer';
import { applyAudioFades, sliceAudioBuffer } from './audioTrimmer';
import { PhotoSlideshowController } from './beatDetector';
import { engageDedicatedGpuSession } from './clientHardware';
import { OfflineAudioAnalyzer } from './fft';
import { injectMp4Metadata, readMp4Metadata } from './mp4Metadata';
import { PeakTracker, renderVisualizerFrame, type RenderCanvasContext } from './visualizerRenderer';

export interface Mp4ExportParams {
  audioFile: File;
  trimRange: AudioTrimRange;
  photoImages: HTMLImageElement[];
  spectrum: SpectrumSettings;
  backdrop: BackdropSettings;
  textOverlay: TextOverlaySettings;
  lyricLines: LyricLine[];
  lyricsSettings: LyricsSettings;
  songMetadata: SongMetadata;
  exportSettings: ExportSettings;
  onProgress: (progress: ExportProgress) => void;
  signal: AbortSignal;
}

export interface Mp4ExportResult {
  blob: Blob;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  engineLabel: string;
  embeddedMetadata: Partial<SongMetadata>;
}

const H264_CODEC_CANDIDATES = [
  'avc1.4d002a', // Main Profile Level 4.2 (1080p60 universal)
  'avc1.64002a', // High Profile Level 4.2
  'avc1.42002a', // Baseline Profile Level 4.2
  'avc1.4d0028', // Main Profile Level 4.0
  'avc1.640028', // High Profile Level 4.0
  'avc1.42001f', // Baseline Level 3.1
];

async function findLocalH264Config(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  mode: EncoderMode
): Promise<{ config: VideoEncoderConfig; accelLabel: string } | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const accelOrder: HardwareAcceleration[] =
    mode === 'gpu'
      ? ['prefer-hardware', 'no-preference']
      : mode === 'cpu'
        ? ['prefer-software', 'no-preference']
        : ['prefer-hardware', 'no-preference', 'prefer-software'];

  for (const hardwareAcceleration of accelOrder) {
    for (const codec of H264_CODEC_CANDIDATES) {
      const config: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported) {
          const accelLabel =
            hardwareAcceleration === 'prefer-hardware'
              ? 'GPU Dedicated H.264 (Lokal)'
              : hardwareAcceleration === 'prefer-software'
                ? 'CPU Software H.264 (Lokal)'
                : 'GPU/Hardware H.264 (Lokal)';
          return { config, accelLabel };
        }
      } catch {
        // Try next profile
      }
    }
  }
  return null;
}

async function findLocalAudioConfig(
  sampleRate: number,
  numberOfChannels: number
): Promise<{ config: AudioEncoderConfig; muxerCodec: 'aac' | 'opus'; label: string } | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return null;
  }

  // Primary: AAC-LC (mp4a.40.2) — universal compatibility in VLC, Windows Media Player, QuickTime, iOS, Android
  const aacConfig: AudioEncoderConfig = {
    codec: 'mp4a.40.2',
    sampleRate,
    numberOfChannels,
    bitrate: 256_000,
  };
  try {
    const aacSupport = await AudioEncoder.isConfigSupported(aacConfig);
    if (aacSupport.supported) {
      return { config: aacConfig, muxerCodec: 'aac', label: 'AAC 256k' };
    }
  } catch {
    // Fall through to Opus in MP4
  }

  // Fallback on open-source Chromium builds lacking proprietary AAC: Opus inside MP4 (100% client-side)
  const opusConfig: AudioEncoderConfig = {
    codec: 'opus',
    sampleRate: 48000,
    numberOfChannels,
    bitrate: 192_000,
  };
  try {
    const opusSupport = await AudioEncoder.isConfigSupported(opusConfig);
    if (opusSupport.supported) {
      return { config: opusConfig, muxerCodec: 'opus', label: 'Opus 192k' };
    }
  } catch {
    // Unsupported
  }

  return null;
}

/**
 * Resamples the trimmed audio cleanly to 48kHz stereo locally on the user's computer.
 */
async function normalizeAudioTo48kStereo(source: AudioBuffer): Promise<AudioBuffer> {
  const targetRate = 48000;
  const targetChannels = Math.min(2, Math.max(1, source.numberOfChannels));
  if (source.sampleRate === targetRate && source.numberOfChannels === targetChannels) {
    return source;
  }
  const length = Math.max(1, Math.ceil(source.duration * targetRate));
  const offline = new OfflineAudioContext(targetChannels, length, targetRate);
  const bufferSource = offline.createBufferSource();
  bufferSource.buffer = source;
  bufferSource.connect(offline.destination);
  bufferSource.start(0);
  return offline.startRendering();
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new DOMException('Export dibatalkan oleh pengguna', 'AbortError');
  }
}

function buildOutputFilename(
  audioName: string,
  resolution: string,
  aspectRatio: string,
  fps: number
): string {
  const stem = audioName
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  const ratioTag = aspectRatio.replace(':', 'x');
  return `${stem || 'photo-audio-edit'}-${resolution}-${ratioTag}-${fps}fps.mp4`;
}

async function encodeAudioLocally(
  audioBuffer: AudioBuffer,
  audioConfig: AudioEncoderConfig,
  muxer: Muxer<ArrayBufferTarget>,
  signal: AbortSignal
): Promise<void> {
  let encoderError: Error | null = null;
  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  try {
    audioEncoder.configure(audioConfig);

    const numChannels = audioConfig.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const totalSamples = audioBuffer.length;
    const chunkFrames = 4096;

    for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      const frameCount = Math.min(chunkFrames, totalSamples - offset);
      const planar = new Float32Array(frameCount * numChannels);
      for (let ch = 0; ch < numChannels; ch++) {
        const chData = audioBuffer.getChannelData(Math.min(ch, audioBuffer.numberOfChannels - 1));
        planar.set(chData.subarray(offset, offset + frameCount), ch * frameCount);
      }

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: frameCount,
        numberOfChannels: numChannels,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar,
      });

      try {
        audioEncoder.encode(audioData);
      } finally {
        audioData.close();
      }

      while (audioEncoder.encodeQueueSize > 16) {
        throwIfAborted(signal);
        if (encoderError) throw encoderError;
        await yieldToUi();
      }
    }

    await audioEncoder.flush();
    if (encoderError) throw encoderError;
  } finally {
    if (audioEncoder.state !== 'closed') {
      audioEncoder.close();
    }
  }
}

/**
 * 100% Client-Side Local MP4 Exporter.
 * Renders every frame offline on the user's own computer GPU/CPU using WebCodecs H.264 + AAC
 * and muxes a standard fastStart MP4 directly in browser memory for immediate user download
 * (zero server uploads, zero server storage).
 */
export async function exportVisualizerToMp4(params: Mp4ExportParams): Promise<Mp4ExportResult> {
  const {
    audioFile,
    trimRange,
    photoImages,
    spectrum,
    backdrop,
    textOverlay,
    lyricLines,
    lyricsSettings,
    songMetadata,
    exportSettings,
    onProgress,
    signal,
  } = params;

  const { width, height } = getOutputDimensions(
    exportSettings.resolution,
    exportSettings.aspectRatio
  );
  const fps = exportSettings.fps;

  throwIfAborted(signal);

  onProgress({
    stage: 'analyzing',
    percent: 2,
    currentFrame: 0,
    totalFrames: 0,
    etaSeconds: null,
    detail: 'Memproses potongan audio & mendeteksi encoder perangkat Anda...',
  });

  // 1. Decode audio locally & slice exact trimmed range [trimRange.start, trimRange.end]
  const arrayBuffer = await audioFile.arrayBuffer();
  const audioCtx = new AudioContext();
  let fullDecoded: AudioBuffer;
  try {
    fullDecoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await audioCtx.close().catch(() => {});
  }

  throwIfAborted(signal);

  const isTrimmed =
    trimRange.start > 0.02 || trimRange.end < fullDecoded.duration - 0.02;
  const slicedAudio = isTrimmed
    ? sliceAudioBuffer(fullDecoded, trimRange.start, trimRange.end)
    : fullDecoded;
  const activeAudioBuffer = applyAudioFades(
    slicedAudio,
    exportSettings.audioFadeIn,
    exportSettings.audioFadeOut
  );

  const normalizedAudio = await normalizeAudioTo48kStereo(activeAudioBuffer);
  const durationSec = activeAudioBuffer.duration;
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));

  const isStudioQuality = exportSettings.quality === 'studio';
  const bitrate =
    exportSettings.resolution === '1080p'
      ? fps === 60
        ? isStudioQuality
          ? 16_000_000
          : 10_000_000
        : isStudioQuality
          ? 11_000_000
          : 7_500_000
      : fps === 60
        ? isStudioQuality
          ? 9_000_000
          : 6_000_000
        : isStudioQuality
          ? 6_000_000
          : 4_200_000;

  // Engage dedicated discrete GPU session on dual-GPU laptops (e.g. Ryzen + NVIDIA GTX/RTX)
  const releaseDedicatedGpu =
    exportSettings.encoderMode !== 'cpu' ? await engageDedicatedGpuSession() : () => {};

  // Request Screen Wake Lock so user laptops stay at full GPU clock during long local exports
  let wakeLock: { release?: () => Promise<void> } | null = null;
  try {
    const navWake = navigator as Navigator & {
      wakeLock?: { request?: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
    };
    if (navWake.wakeLock?.request) {
      wakeLock = await navWake.wakeLock.request('screen');
    }
  } catch {
    // Wake Lock unsupported or denied — safe to proceed
  }

  const releaseLocalResources = () => {
    releaseDedicatedGpu();
    if (wakeLock?.release) {
      void wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  };

  // 2. Probe user's local computer GPU/CPU H.264 + AAC encoders
  let videoSupport: Awaited<ReturnType<typeof findLocalH264Config>>;
  let audioSupport: Awaited<ReturnType<typeof findLocalAudioConfig>>;
  try {
    [videoSupport, audioSupport] = await Promise.all([
      findLocalH264Config(width, height, fps, bitrate, exportSettings.encoderMode),
      findLocalAudioConfig(normalizedAudio.sampleRate, normalizedAudio.numberOfChannels),
    ]);
  } catch (error) {
    releaseLocalResources();
    throw error;
  }

  if (!videoSupport) {
    releaseLocalResources();
    throw new Error(
      'Browser pada komputer Anda belum mendukung WebCodecs H.264 lokal. Gunakan Chrome, Edge, Brave, atau Safari versi terbaru.'
    );
  }

  if (!audioSupport) {
    releaseLocalResources();
    throw new Error(
      'Browser ini tidak menyediakan encoder audio AAC atau Opus yang kompatibel. Ekspor MP4 dibatalkan agar hasil video tidak kehilangan musik. Gunakan Chrome, Edge, atau browser terbaru yang mendukung WebCodecs AudioEncoder.'
    );
  }

  const engineLabel = `${videoSupport.accelLabel} + ${audioSupport.label}`;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    fastStart: 'in-memory',
    video: {
      codec: 'avc',
      width,
      height,
    },
    audio: {
      codec: audioSupport.muxerCodec,
      numberOfChannels: audioSupport.config.numberOfChannels,
      sampleRate: audioSupport.config.sampleRate,
    },
  });

  let videoEncoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      videoEncoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  videoEncoder.configure(videoSupport.config);

  // Prefer GPU-backed OffscreenCanvas (willReadFrequently: false) so frame handoff to GPU H.264 stays in VRAM
  let renderSurface: OffscreenCanvas | HTMLCanvasElement;
  let ctx: RenderCanvasContext | null = null;
  if (typeof OffscreenCanvas !== 'undefined') {
    const off = new OffscreenCanvas(width, height);
    const offCtx = off.getContext('2d', { alpha: false, willReadFrequently: false });
    if (offCtx) {
      renderSurface = off;
      ctx = offCtx;
    } else {
      const domCanvas = document.createElement('canvas');
      domCanvas.width = width;
      domCanvas.height = height;
      renderSurface = domCanvas;
      ctx = domCanvas.getContext('2d', { alpha: false, willReadFrequently: false });
    }
  } else {
    const domCanvas = document.createElement('canvas');
    domCanvas.width = width;
    domCanvas.height = height;
    renderSurface = domCanvas;
    ctx = domCanvas.getContext('2d', { alpha: false, willReadFrequently: false });
  }
  if (!ctx) {
    releaseLocalResources();
    throw new Error('Tidak dapat membuat kanvas render pada perangkat Anda.');
  }

  const analyzer = new OfflineAudioAnalyzer(activeAudioBuffer);
  const peaks = new PeakTracker();
  const slideshow = new PhotoSlideshowController();
  const frameDurationUs = Math.round(1_000_000 / fps);
  const dt = 1 / fps;
  const startTime = performance.now();

  try {
    for (let f = 0; f < totalFrames; f++) {
      throwIfAborted(signal);
      if (videoEncoderError) throw videoEncoderError;

      const timeSec = f / fps;
      const songTimeSec = (isTrimmed ? trimRange.start : 0) + timeSec;
      const frameData = analyzer.getFrameAt(timeSec, fps);
      const slideState = slideshow.step(
        frameData.bass,
        dt,
        timeSec,
        photoImages.length,
        backdrop,
        true
      );

      renderVisualizerFrame(
        ctx,
        width,
        height,
        photoImages,
        slideState,
        frameData,
        spectrum,
        backdrop,
        textOverlay,
        lyricLines,
        lyricsSettings,
        peaks,
        dt,
        timeSec,
        songTimeSec
      );

      const timestampUs = Math.round((f * 1_000_000) / fps);
      const videoFrame = new VideoFrame(renderSurface, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      const isKeyFrame = f === 0 || f % (fps * 2) === 0;
      videoEncoder.encode(videoFrame, { keyFrame: isKeyFrame });
      videoFrame.close();

      while (videoEncoder.encodeQueueSize > 8) {
        throwIfAborted(signal);
        await new Promise((r) => setTimeout(r, 4));
      }

      if (f % 4 === 0 || f === totalFrames - 1) {
        const elapsedSec = (performance.now() - startTime) / 1000;
        const doneRatio = (f + 1) / totalFrames;
        const eta = doneRatio > 0.02 ? (elapsedSec / doneRatio) * (1 - doneRatio) : null;
        const percent = Math.min(88, Math.round(doneRatio * 88 * 10) / 10);
        onProgress({
          stage: 'rendering',
          percent,
          currentFrame: f + 1,
          totalFrames,
          etaSeconds: eta,
          detail: `Merender frame ${f + 1} dari ${totalFrames} di perangkat Anda`,
          engineLabel,
        });
        await yieldToUi();
      }
    }

    onProgress({
      stage: 'encoding',
      percent: 91,
      currentFrame: totalFrames,
      totalFrames,
      etaSeconds: 2,
      detail: 'Menyelesaikan encoding video H.264...',
      engineLabel,
    });

    await videoEncoder.flush();
    videoEncoder.close();
    if (videoEncoderError) throw videoEncoderError;

    {
      onProgress({
        stage: 'muxing',
        percent: 95,
        currentFrame: totalFrames,
        totalFrames,
        etaSeconds: 1,
        detail: `Encoding audio ${audioSupport.label} & menyusun file MP4...`,
        engineLabel,
      });
      await encodeAudioLocally(normalizedAudio, audioSupport.config, muxer, signal);
    }

    muxer.finalize();

    // Re-encode strips all original AI tags; now write clean user-authored MP4 metadata atoms + XMP
    const finalArrayBuffer = injectMp4Metadata(target.buffer, songMetadata);
    const embeddedMetadata = readMp4Metadata(finalArrayBuffer);
    const mp4Blob = new Blob([finalArrayBuffer], { type: 'video/mp4' });
    const cleanTitle = songMetadata.title.trim();
    const cleanArtist = songMetadata.artist.trim();
    const nameBase =
      cleanArtist && cleanTitle
        ? `${cleanArtist} - ${cleanTitle}`
        : cleanTitle || audioFile.name;
    const filename = buildOutputFilename(
      nameBase,
      exportSettings.resolution,
      exportSettings.aspectRatio,
      fps
    );

    onProgress({
      stage: 'done',
      percent: 100,
      currentFrame: totalFrames,
      totalFrames,
      etaSeconds: 0,
      detail: 'MP4 selesai dengan metadata lagu tertanam & siap diunduh',
      engineLabel,
    });

    return {
      blob: mp4Blob,
      filename,
      durationSec,
      width,
      height,
      fps,
      engineLabel,
      embeddedMetadata,
    };
  } catch (err) {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // ignore
    }
    throw err;
  } finally {
    releaseLocalResources();
  }
}
