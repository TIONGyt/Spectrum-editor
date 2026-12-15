import {
  Camera,
  Grid2x2,
  ImagePlus,
  Minimize2,
  Music,
  Pause,
  Play,
  Redo2,
  Undo2,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type MutableRefObject,
  type PointerEvent,
  type RefObject,
} from 'react';
import { PhotoSlideshowController } from '../engine/beatDetector';
import { LiveAudioFrameAdapter } from '../engine/fft';
import { PeakTracker, renderVisualizerFrame } from '../engine/visualizerRenderer';
import {
  getPreviewCanvasDimensions,
  type AspectRatio,
  type BackdropSettings,
  type InspectorTab,
  type LyricLine,
  type LyricsSettings,
  type SpectrumSettings,
  type TextOverlaySettings,
  type UploadedAudio,
} from '../types/visualizer';
import { formatTimecode } from './TransportBar';

interface VisualizerStageProps {
  activeTab: InspectorTab;
  stageContainerRef: RefObject<HTMLDivElement | null>;
  audioElRef: RefObject<HTMLAudioElement | null>;
  slideshowControllerRef: MutableRefObject<PhotoSlideshowController>;
  bassMeterBarRef: RefObject<HTMLDivElement | null>;
  vuMeterBarRef: RefObject<HTMLDivElement | null>;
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
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onMoveSpectrumPosition: (x: number, y: number) => void;
  onMoveLyricsPosition: (x: number, y: number, position?: LyricsSettings['position']) => void;
  onTogglePlay: () => void;
  onExitFullscreen: () => void;
  onDropFiles: (files: FileList) => void;
  onPickPhotos: () => void;
  onPickAudio: () => void;
}

const ASPECT_QUICK: { id: AspectRatio; label: string }[] = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '1:1', label: '1:1' },
];

export function VisualizerStage({
  activeTab,
  stageContainerRef,
  audioElRef,
  slideshowControllerRef,
  bassMeterBarRef,
  vuMeterBarRef,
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
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onChangeAspectRatio,
  onMoveSpectrumPosition,
  onMoveLyricsPosition,
  onTogglePlay,
  onExitFullscreen,
  onDropFiles,
  onPickPhotos,
  onPickAudio,
}: VisualizerStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const adapterRef = useRef<LiveAudioFrameAdapter>(new LiveAudioFrameAdapter());
  const peaksRef = useRef<PeakTracker>(new PeakTracker());
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [draggingTarget, setDraggingTarget] = useState<'spectrum' | 'lyrics' | null>(null);
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [snapshotToast, setSnapshotToast] = useState(false);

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
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const timeSec = now / 1000;

      const s = stateRef.current;
      const hasLiveAudio = Boolean(s.isPlaying && s.analyser);
      const frame =
        hasLiveAudio && s.analyser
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

      // Update live transport VU loudness bar directly via DOM ref
      const vuEl = vuMeterBarRef.current;
      if (vuEl) {
        const vuPct = hasLiveAudio ? Math.min(100, Math.max(4, frame.energy * 140)) : 0;
        vuEl.style.width = `${vuPct.toFixed(1)}%`;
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
  }, [audioElRef, bassMeterBarRef, slideshowControllerRef, vuMeterBarRef]);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDraggingFiles) setIsDraggingFiles(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingFiles(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles(e.dataTransfer.files);
    }
  };

  const needsSetup = photoImages.length === 0 || !audio;
  const canDragSpectrum = activeTab === 'spectrum' && spectrum.enabled && !needsSetup;
  const canDragLyrics = activeTab === 'lyrics' && lyricsSettings.enabled && !needsSetup;
  const canDragCanvas = canDragSpectrum || canDragLyrics;

  // Direct canvas click-and-drag strictly bound to the active tab (Spectrum OR Lyrics)
  const updateTargetFromPointer = (
    target: 'spectrum' | 'lyrics',
    clientX: number,
    clientY: number
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    let pctX = ((clientX - rect.left) / rect.width) * 100;
    let pctY = ((clientY - rect.top) / rect.height) * 100;

    if (target === 'spectrum') {
      pctX = Math.max(10, Math.min(90, pctX));
      pctY = Math.max(10, Math.min(90, pctY));
      // Gentle magnetic snap to exact center (50% / 50%)
      if (Math.abs(pctX - 50) <= 1.8) pctX = 50;
      if (Math.abs(pctY - 50) <= 1.8) pctY = 50;
      onMoveSpectrumPosition(Math.round(pctX), Math.round(pctY));
    } else {
      pctX = Math.max(5, Math.min(95, pctX));
      pctY = Math.max(5, Math.min(95, pctY));
      // Gentle magnetic snap to horizontal center (50%) and vertical center (50%)
      if (Math.abs(pctX - 50) <= 1.8) pctX = 50;
      if (Math.abs(pctY - 50) <= 1.6) pctY = 50;
      onMoveLyricsPosition(Math.round(pctX), Math.round(pctY), 'custom');
    }
  };

  const handleCanvasPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!canDragCanvas) return;
    const target: 'spectrum' | 'lyrics' = canDragLyrics ? 'lyrics' : 'spectrum';
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget(target);
    updateTargetFromPointer(target, e.clientX, e.clientY);
  };

  const handleCanvasPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!draggingTarget || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateTargetFromPointer(draggingTarget, e.clientX, e.clientY);
  };

  const handleCanvasPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingTarget(null);
  };

  const handleSnapshotPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `visualizer-frame-${Math.round(currentTime)}s.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      setSnapshotToast(true);
      setTimeout(() => setSnapshotToast(false), 1800);
    }, 'image/png');
  };

  const aspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] h-full max-h-[70vh] w-auto'
      : aspectRatio === '1:1'
        ? 'aspect-square h-full max-h-[68vh] w-auto'
        : 'aspect-video w-full max-w-[1100px] max-h-full';

  const isDraggingActive = draggingTarget !== null;
  const activePosX = draggingTarget === 'lyrics' ? lyricsSettings.positionX : spectrum.positionX;
  const activePosY = draggingTarget === 'lyrics' ? lyricsSettings.positionY : spectrum.positionY;
  const snappedCenterX = activePosX === 50;
  const snappedCenterY = activePosY === 50;

  return (
    <div
      ref={stageContainerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex-1 min-h-0 flex flex-col bg-[#060709] overflow-hidden select-none"
    >
      {/* Compact Studio Stage Toolbar (hidden in fullscreen) */}
      {!isFullscreen && (
        <div className="h-10 px-4 border-b border-white/[0.06] bg-[#0B0C0F]/90 flex items-center justify-between gap-3 shrink-0">
          {/* Quick Aspect Ratio Switcher */}
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#09090B] border border-white/[0.07]">
            {ASPECT_QUICK.map((item) => {
              const active = aspectRatio === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeAspectRatio(item.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1D2028] text-sky-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Center subtle interactive hint */}
          <span className="hidden xl:inline text-[11px] text-zinc-500 truncate">
            {canDragSpectrum
              ? 'Geser langsung di kanvas untuk mengatur posisi spektrum · Klik 2× untuk ke tengah'
              : canDragLyrics
                ? 'Geser langsung di kanvas untuk mengatur posisi lirik · Klik 2× untuk tengah bawah'
                : 'Tarik & lepaskan foto, audio, atau lirik (.txt / .sub) ke layar'}
          </span>

          {/* Right Stage Utilities: Undo/Redo, Safe Guides, Snapshot */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Urungkan (Ctrl+Z)"
              aria-label="Urungkan"
              className="h-7 w-7 rounded border border-white/[0.08] hover:border-white/20 disabled:opacity-30 text-zinc-300 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Ulangi (Ctrl+Shift+Z)"
              aria-label="Ulangi"
              className="h-7 w-7 rounded border border-white/[0.08] hover:border-white/20 disabled:opacity-30 text-zinc-300 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <span aria-hidden="true" className="w-px h-4 bg-white/[0.08] mx-0.5" />

            <button
              type="button"
              onClick={() => setShowSafeGuides((v) => !v)}
              title="Tampilkan garis panduan frame & tengah"
              className={`h-7 px-2.5 rounded border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showSafeGuides
                  ? 'border-sky-400/50 bg-sky-400/12 text-sky-300'
                  : 'border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Panduan</span>
            </button>

            <button
              type="button"
              onClick={handleSnapshotPng}
              disabled={photoImages.length === 0 && !audio}
              title="Simpan tangkapan frame saat ini (PNG)"
              className="h-7 px-2.5 rounded border border-white/[0.08] hover:border-white/20 disabled:opacity-35 text-[11px] font-medium text-zinc-300 hover:text-zinc-100 flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {snapshotToast ? 'Tersimpan' : 'Foto Frame'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Monitor Viewport */}
      <div
        className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden ${
          isFullscreen ? 'p-0' : 'p-4 md:p-6'
        }`}
      >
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
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onDoubleClick={() => {
              if (canDragSpectrum) {
                onMoveSpectrumPosition(50, 50);
              } else if (canDragLyrics) {
                onMoveLyricsPosition(50, 86, 'bottom');
              }
            }}
            className={`block bg-[#09090b] ${
              canDragCanvas
                ? isDraggingActive
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-default'
            } ${
              isFullscreen ? 'max-w-full max-h-full object-contain' : 'w-full h-full object-contain'
            }`}
          />

          {/* Preview-only Safe-Zone & Center Alignment Guides (never exported) */}
          {(showSafeGuides || isDraggingActive) && !isFullscreen && (
            <div className="pointer-events-none absolute inset-0">
              {/* Outer 8% action/title safe margin */}
              {showSafeGuides && (
                <div className="absolute inset-[8%] border border-dashed border-white/20 rounded-sm" />
              )}
              {/* Center vertical & horizontal snap guides */}
              <div
                className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 ${
                  isDraggingActive && snappedCenterX ? 'bg-sky-400/80' : 'bg-white/18'
                }`}
              />
              <div
                className={`absolute inset-x-0 top-1/2 h-px -translate-y-1/2 ${
                  isDraggingActive && snappedCenterY ? 'bg-sky-400/80' : 'bg-white/18'
                }`}
              />
              {/* Live lyric placement anchor marker while dragging on Lyrics tab */}
              {draggingTarget === 'lyrics' && (
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1 rounded border border-dashed border-sky-400/80 bg-sky-500/15 text-[11px] font-medium text-sky-200 whitespace-nowrap"
                  style={{
                    left: `${lyricsSettings.positionX}%`,
                    top: `${lyricsSettings.positionY}%`,
                  }}
                >
                  Posisi Lirik
                </div>
              )}
              {isDraggingActive && (
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-[#09090B]/90 border border-sky-400/40 font-mono text-[11px] text-sky-300 tabular-nums">
                  {draggingTarget === 'lyrics' ? 'Lirik' : 'Spektrum'} · X {activePosX}% · Y{' '}
                  {activePosY}%
                </div>
              )}
            </div>
          )}

          {/* Clean setup prompt when user hasn't added photos or audio yet */}
          {needsSetup && !isFullscreen && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/50">
              <div className="max-w-md space-y-4">
                <div className="space-y-1.5">
                  <h1 className="font-display text-lg md:text-xl font-semibold text-zinc-100 leading-snug text-balance">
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
          {isDraggingFiles && (
            <div className="absolute inset-0 bg-sky-500/15 backdrop-blur-xs border-2 border-dashed border-sky-400 flex items-center justify-center z-20">
              <div className="px-6 py-4 rounded-lg bg-[#0B0C0F]/95 border border-white/15 text-center">
                <p className="font-display text-base font-semibold text-zinc-100">
                  Lepaskan foto, audio, atau lirik di sini
                </p>
                <p className="text-xs text-zinc-400 mt-1">
                  Foto (JPG, PNG, WEBP) · Audio (MP3, WAV, M4A, OGG) · Lirik (.txt, .sub, .lrc, .srt)
                </p>
              </div>
            </div>
          )}
        </div>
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
