import { ImagePlus, Minimize2, Music, Pause, Play } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { PhotoSlideshowController } from '../engine/beatDetector';
import { LiveAudioFrameAdapter } from '../engine/fft';
import { PeakTracker, renderVisualizerFrame } from '../engine/visualizerRenderer';
import {
  getPreviewCanvasDimensions,
  type AspectRatio,
  type BackdropSettings,
  type LyricLine,
  type LyricsSettings,
  type SpectrumSettings,
  type TextOverlaySettings,
  type UploadedAudio,
} from '../types/visualizer';
import { formatTimecode } from './TransportBar';

interface VisualizerStageProps {
  stageContainerRef: RefObject<HTMLDivElement | null>;
  audioElRef: RefObject<HTMLAudioElement | null>;
  slideshowControllerRef: MutableRefObject<PhotoSlideshowController>;
  bassMeterBarRef: RefObject<HTMLDivElement | null>;
  photoImages: HTMLImageElement[];
  analyser: AnalyserNode | null;
  audioSampleRate: number;
  audio: UploadedAudio | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  spectrum: SpectrumSettings;
  backdrop: BackdropSettings;
  textOverlay: TextOverlaySettings;
  lyricLines: LyricLine[];
  lyricsSettings: LyricsSettings;
  aspectRatio: AspectRatio;
  isFullscreen: boolean;
  onTogglePlay: () => void;
  onExitFullscreen: () => void;
  onDropFiles: (files: FileList) => void;
  onPickPhotos: () => void;
  onPickAudio: () => void;
}

export function VisualizerStage({
  stageContainerRef,
  audioElRef,
  slideshowControllerRef,
  bassMeterBarRef,
  photoImages,
  analyser,
  audioSampleRate,
  audio,
  isPlaying,
  currentTime,
  duration,
  spectrum,
  backdrop,
  textOverlay,
  lyricLines,
  lyricsSettings,
  aspectRatio,
  isFullscreen,
  onTogglePlay,
  onExitFullscreen,
  onDropFiles,
  onPickPhotos,
  onPickAudio,
}: VisualizerStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const adapterRef = useRef<LiveAudioFrameAdapter>(new LiveAudioFrameAdapter());
  const peaksRef = useRef<PeakTracker>(new PeakTracker());
  const [isDragging, setIsDragging] = useState(false);

  const previewDims = getPreviewCanvasDimensions(aspectRatio);

  const stateRef = useRef({
    photoImages,
    analyser,
    audioSampleRate,
    isPlaying,
    currentTime,
    spectrum,
    backdrop,
    textOverlay,
    lyricLines,
    lyricsSettings,
  });

  stateRef.current = {
    photoImages,
    analyser,
    audioSampleRate,
    isPlaying,
    currentTime,
    spectrum,
    backdrop,
    textOverlay,
    lyricLines,
    lyricsSettings,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const timeSec = now / 1000;

      const s = stateRef.current;
      const hasLiveAudio = Boolean(s.isPlaying && s.analyser);
      const frame = hasLiveAudio && s.analyser
        ? adapterRef.current.sampleFromAnalyser(s.analyser, s.audioSampleRate || 44100)
        : adapterRef.current.sampleIdle(timeSec);

      const slideState = slideshowControllerRef.current.step(
        frame.bass,
        dt,
        timeSec,
        s.photoImages.length,
        s.backdrop,
        hasLiveAudio
      );

      // Update live bass meter bar directly via DOM ref (zero React re-render overhead)
      const meterEl = bassMeterBarRef.current;
      if (meterEl) {
        const pct = Math.min(100, Math.max(0, frame.bass * 100));
        meterEl.style.width = `${pct.toFixed(1)}%`;
        meterEl.style.backgroundColor =
          frame.bass >= s.backdrop.beatThreshold ? '#38bdf8' : '#71717a';
      }

      const liveSongTime = audioElRef.current ? audioElRef.current.currentTime : s.currentTime;

      renderVisualizerFrame(
        ctx,
        canvas.width,
        canvas.height,
        s.photoImages,
        slideState,
        frame,
        s.spectrum,
        s.backdrop,
        s.textOverlay,
        s.lyricLines,
        s.lyricsSettings,
        peaksRef.current,
        dt,
        timeSec,
        liveSongTime
      );

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [audioElRef, bassMeterBarRef, slideshowControllerRef]);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles(e.dataTransfer.files);
    }
  };

  const aspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] h-full max-h-[76vh] w-auto'
      : aspectRatio === '1:1'
        ? 'aspect-square h-full max-h-[74vh] w-auto'
        : 'aspect-video w-full max-w-[1140px] max-h-full';

  const needsSetup = photoImages.length === 0 || !audio;

  return (
    <div
      ref={stageContainerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex-1 min-h-0 flex items-center justify-center bg-[#060709] overflow-hidden select-none ${
        isFullscreen ? 'p-0' : 'p-4 md:p-6'
      }`}
    >
      {/* Dynamic 16:9 / 9:16 / 1:1 Live Preview Canvas */}
      <div
        className={`relative flex items-center justify-center ${
          isFullscreen
            ? 'w-full h-full'
            : `${aspectClass} rounded-lg overflow-hidden border border-white/[0.09] shadow-2xl shadow-black/70`
        }`}
      >
        <canvas
          ref={canvasRef}
          width={previewDims.width}
          height={previewDims.height}
          className={`block bg-[#09090b] ${
            isFullscreen ? 'max-w-full max-h-full object-contain' : 'w-full h-full object-contain'
          }`}
        />

        {/* Clean setup prompt when user hasn't added photos or audio yet */}
        {needsSetup && !isFullscreen && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/45">
            <div className="max-w-md space-y-4">
              <div className="space-y-1.5">
                <h1 className="font-display text-lg md:text-xl font-semibold text-zinc-100 leading-snug">
                  {photoImages.length === 0 && !audio
                    ? 'Tambah foto pribadi & audio untuk memulai'
                    : photoImages.length === 0
                      ? 'Tambahkan satu atau banyak foto pribadi'
                      : 'Pilih file musik untuk mengaktifkan efek bass'}
                </h1>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Tambahkan banyak foto agar foto otomatis berganti transisi dan melakukan zoom mengikuti hentakan bass audio.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onPickPhotos}
                  className={`px-4 py-2.5 rounded-md text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    photoImages.length === 0
                      ? 'bg-sky-400 hover:bg-sky-300 text-zinc-950'
                      : 'bg-white/10 hover:bg-white/15 border border-white/15 text-zinc-100'
                  }`}
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {photoImages.length === 0
                      ? 'Tambah Foto (Bisa Banyak)'
                      : `Tambah Foto (${photoImages.length})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onPickAudio}
                  className={`px-4 py-2.5 rounded-md text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    !audio && photoImages.length > 0
                      ? 'bg-sky-400 hover:bg-sky-300 text-zinc-950'
                      : 'bg-white/10 hover:bg-white/15 border border-white/15 text-zinc-100'
                  }`}
                >
                  <Music className="w-4 h-4" />
                  <span>{audio ? 'Ganti Audio' : 'Pilih Audio / Musik'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Drag-and-drop overlay */}
        {isDragging && (
          <div className="absolute inset-0 bg-sky-500/15 backdrop-blur-xs border-2 border-dashed border-sky-400 flex items-center justify-center z-20">
            <div className="px-6 py-4 rounded-lg bg-[#0B0C0F]/95 border border-white/15 text-center">
              <p className="font-display text-base font-semibold text-zinc-100">
                Lepaskan foto atau audio di sini
              </p>
              <p className="text-xs text-zinc-400 mt-1">
                Bisa tarik banyak foto sekaligus (JPG, PNG, WEBP) · MP3, WAV, M4A, OGG
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Auto-hiding fullscreen overlay controls */}
      {isFullscreen && (
        <div className="group fixed inset-x-0 bottom-0 h-28 flex items-end justify-center pb-6 z-30">
          <div className="opacity-20 group-hover:opacity-100 transition-opacity duration-200 flex items-center gap-4 px-5 py-2.5 rounded-lg bg-[#0B0C0F]/85 backdrop-blur-md border border-white/10">
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!audio}
              aria-label={isPlaying ? 'Jeda' : 'Putar'}
              className="w-9 h-9 rounded-md bg-zinc-100 text-zinc-950 flex items-center justify-center hover:bg-white cursor-pointer disabled:opacity-40"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <div className="font-mono text-xs text-zinc-200 tabular-nums">
              {formatTimecode(currentTime)} <span className="text-zinc-500">/</span>{' '}
              {formatTimecode(duration)}
            </div>
            <button
              type="button"
              onClick={onExitFullscreen}
              aria-label="Keluar layar penuh"
              className="px-3 py-1.5 rounded-md border border-white/15 text-xs font-medium text-zinc-200 hover:bg-white/10 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
