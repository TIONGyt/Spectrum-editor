import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ControlSidebar } from './components/ControlSidebar';
import { TopBar } from './components/TopBar';
import { TransportBar } from './components/TransportBar';
import { VisualizerStage } from './components/VisualizerStage';
import { createTrimmedAudioFile, exportCleanedAudio } from './engine/audioTrimmer';
import { PhotoSlideshowController } from './engine/beatDetector';
import { detectClientHardware } from './engine/clientHardware';
import { extractWaveformOverview, FFT_SIZE } from './engine/fft';
import { getActiveLyricAt, parseLyricsText } from './engine/lyricsParser';
import { exportVisualizerToMp4, type Mp4ExportResult } from './engine/mp4Exporter';
import {
  loadPersonalAudios,
  loadPersonalPhotos,
  removePersonalAudio,
  removePersonalPhoto,
  savePersonalAudio,
  savePersonalPhoto,
  savePersonalPhotoOrder,
} from './engine/personalLibrary';
import { loadPersistedProject, savePersistedProject } from './engine/projectStorage';
import {
  DEFAULT_BACKDROP_SETTINGS,
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_LYRICS_SETTINGS,
  DEFAULT_SONG_METADATA,
  DEFAULT_SPECTRUM_SETTINGS,
  DEFAULT_TEXT_OVERLAY,
  type AudioTrimRange,
  type BackdropSettings,
  type CleanAudioFormat,
  type ClientHardwareInfo,
  type ExportProgress,
  type ExportSettings,
  type InspectorTab,
  type LyricsSettings,
  type PersonalAudioItem,
  type PersonalPhotoItem,
  type SongMetadata,
  type SpectrumSettings,
  type StylePresetFile,
  type TextOverlaySettings,
  type UploadedAudio,
} from './types/visualizer';

interface EditableSnapshot {
  spectrum: SpectrumSettings;
  backdrop: BackdropSettings;
  textOverlay: TextOverlaySettings;
  lyrics: LyricsSettings;
  songMetadata: SongMetadata;
  exportSettings: ExportSettings;
}

const IDLE_EXPORT_PROGRESS: ExportProgress = {
  stage: 'idle',
  percent: 0,
  currentFrame: 0,
  totalFrames: 0,
  etaSeconds: null,
  detail: '',
};

function triggerDirectUserDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function App() {
  // Restore persisted project settings synchronously so idle tab discards never reset user work
  const initialProject = useMemo(() => loadPersistedProject(), []);

  const [activeTab, setActiveTab] = useState<InspectorTab>(initialProject?.activeTab ?? 'media');
  const [personalPhotos, setPersonalPhotos] = useState<PersonalPhotoItem[]>([]);
  const [personalAudios, setPersonalAudios] = useState<PersonalAudioItem[]>([]);
  const [loadedImageMap, setLoadedImageMap] = useState<Record<string, HTMLImageElement>>({});
  const [audio, setAudio] = useState<UploadedAudio | null>(null);
  const [trimRange, setTrimRange] = useState<AudioTrimRange>(
    initialProject?.trimRange ?? { start: 0, end: 0 }
  );
  const [isCuttingAudio, setIsCuttingAudio] = useState(false);
  const [exportingCleanFormat, setExportingCleanFormat] = useState<CleanAudioFormat | null>(null);
  const [clientHardware, setClientHardware] = useState<ClientHardwareInfo | null>(null);

  const [spectrum, setSpectrum] = useState<SpectrumSettings>(
    initialProject?.spectrum ?? DEFAULT_SPECTRUM_SETTINGS
  );
  const [backdrop, setBackdrop] = useState<BackdropSettings>(
    initialProject?.backdrop ?? DEFAULT_BACKDROP_SETTINGS
  );
  const [textOverlay, setTextOverlay] = useState<TextOverlaySettings>(
    initialProject?.textOverlay ?? DEFAULT_TEXT_OVERLAY
  );
  const [songMetadata, setSongMetadata] = useState<SongMetadata>(
    initialProject?.songMetadata ?? DEFAULT_SONG_METADATA
  );
  const [lyrics, setLyrics] = useState<LyricsSettings>(
    initialProject?.lyrics ?? DEFAULT_LYRICS_SETTINGS
  );
  const [exportSettings, setExportSettings] = useState<ExportSettings>(
    initialProject?.exportSettings ?? DEFAULT_EXPORT_SETTINGS
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialProject?.lastPlaybackTime ?? 0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(initialProject?.volume ?? 0.85);
  const [isMuted, setIsMuted] = useState(initialProject?.isMuted ?? false);
  const [isLooping, setIsLooping] = useState(initialProject?.isLooping ?? true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [exportProgress, setExportProgress] = useState<ExportProgress>(IDLE_EXPORT_PROGRESS);
  const [exportResult, setExportResult] = useState<Mp4ExportResult | null>(null);
  const [exportPreviewUrl, setExportPreviewUrl] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const stageContainerRef = useRef<HTMLDivElement>(null);
  const bassMeterBarRef = useRef<HTMLDivElement>(null);
  const vuMeterBarRef = useRef<HTMLDivElement>(null);
  const slideshowControllerRef = useRef<PhotoSlideshowController>(new PhotoSlideshowController());
  const photoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const lyricsInputRef = useRef<HTMLInputElement>(null);
  const presetInputRef = useRef<HTMLInputElement>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const exportObjectUrlRef = useRef<string | null>(null);
  const hydratedRef = useRef(false);

  // Coalesced Undo / Redo History Stack for non-destructive experimentation
  const historyPastRef = useRef<EditableSnapshot[]>([]);
  const historyFutureRef = useRef<EditableSnapshot[]>([]);
  const lastHistoryPushAtRef = useRef<number>(0);
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 });

  const snapshotCurrent = useCallback(
    (): EditableSnapshot => ({
      spectrum,
      backdrop,
      textOverlay,
      lyrics,
      songMetadata,
      exportSettings,
    }),
    [backdrop, exportSettings, lyrics, songMetadata, spectrum, textOverlay]
  );

  const recordHistoryPoint = useCallback(() => {
    const now = performance.now();
    // Coalesce continuous slider drags within 450ms into a single clean undo step
    if (now - lastHistoryPushAtRef.current > 450) {
      historyPastRef.current.push(snapshotCurrent());
      if (historyPastRef.current.length > 40) {
        historyPastRef.current.shift();
      }
      historyFutureRef.current = [];
      setHistoryCounts({ past: historyPastRef.current.length, future: 0 });
    }
    lastHistoryPushAtRef.current = now;
  }, [snapshotCurrent]);

  const applySnapshot = useCallback((snap: EditableSnapshot) => {
    setSpectrum(snap.spectrum);
    setBackdrop(snap.backdrop);
    setTextOverlay(snap.textOverlay);
    setLyrics(snap.lyrics);
    setSongMetadata(snap.songMetadata);
    setExportSettings(snap.exportSettings);
  }, []);

  const handleUndo = useCallback(() => {
    const prev = historyPastRef.current.pop();
    if (!prev) return;
    historyFutureRef.current.push(snapshotCurrent());
    applySnapshot(prev);
    lastHistoryPushAtRef.current = 0;
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    });
  }, [applySnapshot, snapshotCurrent]);

  const handleRedo = useCallback(() => {
    const next = historyFutureRef.current.pop();
    if (!next) return;
    historyPastRef.current.push(snapshotCurrent());
    applySnapshot(next);
    lastHistoryPushAtRef.current = 0;
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    });
  }, [applySnapshot, snapshotCurrent]);

  const parsedLyrics = useMemo(() => parseLyricsText(lyrics.rawText), [lyrics.rawText]);
  const activeLyricText = useMemo(() => {
    if (!lyrics.enabled || parsedLyrics.length === 0) return null;
    const active = getActiveLyricAt(parsedLyrics, currentTime, lyrics.timeOffset);
    return active ? active.current.text : null;
  }, [currentTime, lyrics.enabled, lyrics.timeOffset, parsedLyrics]);

  const loadImageElement = useCallback(
    (id: string, url: string): Promise<HTMLImageElement | null> => {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          setLoadedImageMap((prev) => ({ ...prev, [id]: img }));
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = url;
      });
    },
    []
  );

  const activePhotoImages = useMemo(() => {
    const imgs: HTMLImageElement[] = [];
    for (const item of personalPhotos) {
      if (item.selected && loadedImageMap[item.id]) {
        imgs.push(loadedImageMap[item.id]);
      }
    }
    return imgs;
  }, [loadedImageMap, personalPhotos]);

  const activateAudioTrack = useCallback(
    (track: UploadedAudio, preservedTrim?: AudioTrimRange, preservedTime?: number) => {
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      setIsPlaying(false);

      const safeTrim =
        preservedTrim &&
        preservedTrim.end > preservedTrim.start + 0.2 &&
        preservedTrim.end <= track.duration + 0.1
          ? {
              start: Math.max(0, preservedTrim.start),
              end: Math.min(track.duration, preservedTrim.end),
            }
          : { start: 0, end: track.duration };

      const targetTime =
        typeof preservedTime === 'number' &&
        preservedTime >= safeTrim.start &&
        preservedTime <= safeTrim.end
          ? preservedTime
          : safeTrim.start;

      setAudio(track);
      setDuration(track.duration);
      setTrimRange(safeTrim);
      setCurrentTime(targetTime);
      slideshowControllerRef.current.reset(0);

      if (audioElRef.current) {
        const el = audioElRef.current;
        el.src = track.url;
        el.load();
        if (targetTime > 0) {
          const restorePos = () => {
            el.currentTime = targetTime;
            el.removeEventListener('loadedmetadata', restorePos);
          };
          el.addEventListener('loadedmetadata', restorePos);
        }
      }
    },
    []
  );

  // Detect user's local hardware & restore personal IndexedDB library without resetting project state
  useEffect(() => {
    let cancelled = false;

    detectClientHardware().then((hw) => {
      if (!cancelled) setClientHardware(hw);
    });

    Promise.all([loadPersonalPhotos(), loadPersonalAudios()]).then(
      async ([savedPhotos, savedAudios]) => {
        if (cancelled) {
          savedPhotos.forEach((p) => URL.revokeObjectURL(p.url));
          savedAudios.forEach((a) => URL.revokeObjectURL(a.url));
          return;
        }
        setPersonalPhotos(savedPhotos);
        setPersonalAudios(savedAudios);

        for (const p of savedPhotos) {
          void loadImageElement(p.id, p.url);
        }

        if (savedAudios.length > 0) {
          const savedId = initialProject?.activeAudioId;
          const match = savedId ? savedAudios.find((a) => a.id === savedId) : undefined;
          const target = match ?? savedAudios[0];
          const isMatchingSaved = Boolean(match);
          activateAudioTrack(
            {
              id: target.id,
              name: target.name,
              file: target.file,
              url: target.url,
              duration: target.duration,
              sampleRate: target.sampleRate,
              channels: target.channels,
              waveformPeaks: target.waveformPeaks,
            },
            isMatchingSaved ? initialProject?.trimRange : undefined,
            isMatchingSaved ? initialProject?.lastPlaybackTime : undefined
          );
        }
        hydratedRef.current = true;
      }
    );

    return () => {
      cancelled = true;
    };
  }, [activateAudioTrack, initialProject, loadImageElement]);

  // Continuously persist project state to localStorage so idle suspension / reloads never reset work
  const persistNow = useCallback(() => {
    savePersistedProject({
      activeTab,
      activeAudioId: audio?.id ?? initialProject?.activeAudioId ?? null,
      trimRange,
      lastPlaybackTime: audioElRef.current?.currentTime ?? currentTime,
      volume,
      isMuted,
      isLooping,
      spectrum,
      backdrop,
      textOverlay,
      songMetadata,
      lyrics,
      exportSettings,
    });
  }, [
    activeTab,
    audio?.id,
    backdrop,
    currentTime,
    exportSettings,
    initialProject?.activeAudioId,
    isLooping,
    isMuted,
    lyrics,
    songMetadata,
    spectrum,
    textOverlay,
    trimRange,
    volume,
  ]);

  useEffect(() => {
    if (!hydratedRef.current && personalAudios.length === 0 && !audio) {
      // Still persist immediate edits made before or without audio
    }
    const timer = window.setTimeout(persistNow, 180);
    return () => window.clearTimeout(timer);
  }, [audio, persistNow, personalAudios.length]);

  // Flush state on tab hide/unload and gently keep AudioContext healthy on return after long idle
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        persistNow();
      } else if (document.visibilityState === 'visible') {
        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended' && isPlaying) {
          audioCtxRef.current.resume().catch(() => {});
        }
      }
    };
    const onPageHide = () => persistNow();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
    };
  }, [isPlaying, persistNow]);

  useEffect(() => {
    return () => {
      if (exportObjectUrlRef.current) URL.revokeObjectURL(exportObjectUrlRef.current);
      exportAbortRef.current?.abort();
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const ensureAudioGraph = useCallback(() => {
    const audioEl = audioElRef.current;
    if (!audioEl) return null;

    if (!audioCtxRef.current) {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0.72;
      analyser.minDecibels = -84;
      analyser.maxDecibels = -12;

      const gain = ctx.createGain();
      gain.gain.value = isMuted ? 0 : volume;

      const source = ctx.createMediaElementSource(audioEl);
      source.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      gainNodeRef.current = gain;
      sourceNodeRef.current = source;
    }

    return audioCtxRef.current;
  }, [isMuted, volume]);

  useEffect(() => {
    const targetGain = isMuted ? 0 : volume;
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = targetGain;
    } else if (audioElRef.current) {
      audioElRef.current.volume = targetGain;
    }
  }, [volume, isMuted]);

  const importPhotos = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const addedItems: PersonalPhotoItem[] = [];

      for (const file of list) {
        const allowed = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowed.includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
          setNotice('Format foto harus JPG, PNG, atau WEBP.');
          continue;
        }
        setNotice(null);

        const url = URL.createObjectURL(file);
        const id =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `photo-${Date.now()}-${Math.random()}`;
        const img = await loadImageElement(id, url);
        if (!img) {
          URL.revokeObjectURL(url);
          setNotice(`Gagal memuat foto "${file.name}".`);
          continue;
        }

        const item: PersonalPhotoItem = {
          id,
          name: file.name,
          file,
          url,
          width: img.naturalWidth,
          height: img.naturalHeight,
          size: file.size,
          addedAt: Date.now(),
          selected: true,
        };
        addedItems.push(item);
        savePersonalPhoto(item).catch(() => {});
      }

      if (addedItems.length > 0) {
        setPersonalPhotos((prev) => [...prev, ...addedItems]);
      }
    },
    [loadImageElement]
  );

  const handleTogglePhotoSelected = useCallback((id: string) => {
    setPersonalPhotos((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, selected: !item.selected };
        savePersonalPhoto(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const handleMovePhoto = useCallback((id: string, direction: -1 | 1) => {
    setPersonalPhotos((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      void savePersonalPhotoOrder(next.map((photo) => photo.id));
      return next;
    });
  }, []);

  const handleJumpToPhoto = useCallback(
    (id: string) => {
      const selectedList = personalPhotos.filter((p) => p.selected);
      const idx = selectedList.findIndex((p) => p.id === id);
      if (idx >= 0) {
        slideshowControllerRef.current.jumpTo(idx, selectedList.length);
      }
    },
    [personalPhotos]
  );

  const handleDeletePersonalPhoto = useCallback((id: string) => {
    setPersonalPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((p) => p.id !== id);
    });
    setLoadedImageMap((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    removePersonalPhoto(id).catch(() => {});
  }, []);

  const handleClearAllPhotos = useCallback(() => {
    setPersonalPhotos((prev) => {
      prev.forEach((p) => {
        URL.revokeObjectURL(p.url);
        removePersonalPhoto(p.id).catch(() => {});
      });
      return [];
    });
    setLoadedImageMap({});
    slideshowControllerRef.current.reset(0);
  }, []);

  const handleAudioFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.name)) {
        setNotice('Pilih file audio yang valid (MP3, WAV, OGG, M4A, FLAC, atau AAC).');
        return;
      }
      setNotice(null);

      try {
        const arrBuf = await file.arrayBuffer();
        const decodeCtx = new AudioContext();
        let decoded: AudioBuffer;
        try {
          decoded = await decodeCtx.decodeAudioData(arrBuf.slice(0));
        } finally {
          await decodeCtx.close().catch(() => {});
        }

        const waveformPeaks = extractWaveformOverview(decoded, 130);
        const url = URL.createObjectURL(file);

        const item: PersonalAudioItem = {
          id:
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID()
              : `audio-${Date.now()}-${Math.random()}`,
          name: file.name,
          file,
          url,
          duration: decoded.duration,
          sampleRate: decoded.sampleRate,
          channels: decoded.numberOfChannels,
          size: file.size,
          waveformPeaks,
          addedAt: Date.now(),
        };

        setPersonalAudios((prev) => [item, ...prev]);
        savePersonalAudio(item).catch(() => {});
        activateAudioTrack({
          id: item.id,
          name: item.name,
          file: item.file,
          url: item.url,
          duration: item.duration,
          sampleRate: item.sampleRate,
          channels: item.channels,
          waveformPeaks: item.waveformPeaks,
        });

        // Pre-fill clean song title if metadata title is still empty
        setSongMetadata((prev) =>
          prev.title.trim()
            ? prev
            : { ...prev, title: file.name.replace(/\.[^/.]+$/, '') }
        );
      } catch {
        setNotice('File audio tidak dapat diproses. Coba MP3, WAV, M4A, OGG, atau FLAC.');
      }
    },
    [activateAudioTrack]
  );

  const handleLyricsFile = useCallback(async (file: File) => {
    if (!/\.(txt|sub|lrc|srt|vtt)$/i.test(file.name) && !file.type.startsWith('text/')) {
      setNotice('Format lirik harus .txt, .sub, .lrc, atau .srt.');
      return;
    }
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = parseLyricsText(text);
      setLyrics((prev) => ({
        ...prev,
        enabled: true,
        fileName: file.name,
        rawText: text,
      }));
      if (parsed.length === 0) {
        setNotice(
          'File terbaca, namun belum ada baris berformat waktu. Contoh: (01:10 ini adalah lirik baris pertama)'
        );
      }
    } catch {
      setNotice('Gagal membaca file lirik.');
    }
  }, []);

  const handleSelectPersonalAudio = useCallback(
    (item: PersonalAudioItem) => {
      setNotice(null);
      activateAudioTrack({
        id: item.id,
        name: item.name,
        file: item.file,
        url: item.url,
        duration: item.duration,
        sampleRate: item.sampleRate,
        channels: item.channels,
        waveformPeaks: item.waveformPeaks,
      });
    },
    [activateAudioTrack]
  );

  const handleDeletePersonalAudio = useCallback(
    (id: string) => {
      setPersonalAudios((prev) => {
        const target = prev.find((a) => a.id === id);
        if (target) {
          if (audio?.id === target.id) {
            if (audioElRef.current) {
              audioElRef.current.pause();
              audioElRef.current.removeAttribute('src');
              audioElRef.current.load();
            }
            setIsPlaying(false);
            setCurrentTime(0);
            setDuration(0);
            setTrimRange({ start: 0, end: 0 });
            setAudio(null);
          }
          URL.revokeObjectURL(target.url);
        }
        return prev.filter((a) => a.id !== id);
      });
      removePersonalAudio(id).catch(() => {});
    },
    [audio?.id]
  );

  const handleUpdateTrimRange = useCallback((next: AudioTrimRange) => {
    setTrimRange(next);
    const el = audioElRef.current;
    if (el) {
      if (el.currentTime < next.start || el.currentTime > next.end) {
        el.currentTime = next.start;
        setCurrentTime(next.start);
      }
    }
  }, []);

  const handleResetTrim = useCallback(() => {
    if (!audio) return;
    setTrimRange({ start: 0, end: audio.duration });
  }, [audio]);

  const handleApplyPermanentCut = useCallback(async () => {
    if (!audio || isCuttingAudio) return;
    setIsCuttingAudio(true);
    setNotice(null);
    try {
      const { file, buffer } = await createTrimmedAudioFile(
        audio.file,
        trimRange.start,
        trimRange.end,
        songMetadata
      );
      const waveformPeaks = extractWaveformOverview(buffer, 130);
      const url = URL.createObjectURL(file);
      const newItem: PersonalAudioItem = {
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `audio-${Date.now()}-${Math.random()}`,
        name: file.name,
        file,
        url,
        duration: buffer.duration,
        sampleRate: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        size: file.size,
        waveformPeaks,
        addedAt: Date.now(),
      };

      setPersonalAudios((prev) => [newItem, ...prev]);
      savePersonalAudio(newItem).catch(() => {});
      activateAudioTrack({
        id: newItem.id,
        name: newItem.name,
        file: newItem.file,
        url: newItem.url,
        duration: newItem.duration,
        sampleRate: newItem.sampleRate,
        channels: newItem.channels,
        waveformPeaks: newItem.waveformPeaks,
      });
    } catch {
      setNotice('Gagal memotong audio secara permanen.');
    } finally {
      setIsCuttingAudio(false);
    }
  }, [activateAudioTrack, audio, isCuttingAudio, songMetadata, trimRange.end, trimRange.start]);

  const handleDownloadCleanAudio = useCallback(
    async (format: CleanAudioFormat) => {
      if (!audio || exportingCleanFormat !== null) return;
      setExportingCleanFormat(format);
      setNotice(null);
      try {
        const { blob, filename } = await exportCleanedAudio(
          audio.file,
          trimRange.start,
          trimRange.end,
          songMetadata,
          format,
          exportSettings.audioFadeIn,
          exportSettings.audioFadeOut
        );
        const url = URL.createObjectURL(blob);
        triggerDirectUserDownload(url, filename);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } catch {
        setNotice(`Gagal mengekspor audio bersih (${format.toUpperCase()}).`);
      } finally {
        setExportingCleanFormat(null);
      }
    },
    [
      audio,
      exportSettings.audioFadeIn,
      exportSettings.audioFadeOut,
      exportingCleanFormat,
      songMetadata,
      trimRange.end,
      trimRange.start,
    ]
  );

  const handleExportStylePreset = useCallback(() => {
    const preset: StylePresetFile = {
      schema: 'pasv-style-preset-v1',
      exportedAt: new Date().toISOString(),
      spectrum,
      backdrop,
      textOverlay,
      lyricsStyle: {
        position: lyrics.position,
        positionX: lyrics.positionX,
        positionY: lyrics.positionY,
        fontSize: lyrics.fontSize,
        color: lyrics.color,
        showBackdrop: lyrics.showBackdrop,
      },
    };
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerDirectUserDownload(url, 'preset-gaya-visualizer.json');
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }, [
    backdrop,
    lyrics.color,
    lyrics.fontSize,
    lyrics.position,
    lyrics.positionX,
    lyrics.positionY,
    lyrics.showBackdrop,
    spectrum,
    textOverlay,
  ]);

  const handlePresetFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as Partial<StylePresetFile>;
        if (!data || data.schema !== 'pasv-style-preset-v1') {
          setNotice('File preset tidak dikenali. Pilih file .json hasil Simpan Preset.');
          return;
        }
        recordHistoryPoint();
        if (data.spectrum) setSpectrum({ ...DEFAULT_SPECTRUM_SETTINGS, ...data.spectrum });
        if (data.backdrop) setBackdrop({ ...DEFAULT_BACKDROP_SETTINGS, ...data.backdrop });
        if (data.textOverlay) setTextOverlay({ ...DEFAULT_TEXT_OVERLAY, ...data.textOverlay });
        if (data.lyricsStyle) {
          const ls = data.lyricsStyle;
          const fallbackY =
            ls.position === 'top' ? 14 : ls.position === 'center' ? 50 : 86;
          setLyrics((prev) => ({
            ...prev,
            ...ls,
            positionX: typeof ls.positionX === 'number' ? ls.positionX : 50,
            positionY: typeof ls.positionY === 'number' ? ls.positionY : fallbackY,
          }));
        }
        setNotice(null);
      } catch {
        setNotice('Gagal membaca file preset.');
      }
    },
    [recordHistoryPoint]
  );

  const handleTogglePlay = useCallback(async () => {
    const audioEl = audioElRef.current;
    if (!audioEl || !audio) return;

    const ctx = ensureAudioGraph();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (audioEl.paused) {
      // Recover cleanly if browser evicted media buffer after long idle without losing position
      if (audioEl.readyState === 0 && audio.url) {
        const resumeAt = currentTime;
        audioEl.src = audio.url;
        audioEl.load();
        audioEl.currentTime = Math.max(trimRange.start, Math.min(trimRange.end, resumeAt));
      }

      if (audioEl.currentTime < trimRange.start || audioEl.currentTime >= trimRange.end - 0.05) {
        audioEl.currentTime = trimRange.start;
        setCurrentTime(trimRange.start);
      }
      try {
        await audioEl.play();
        setIsPlaying(true);
      } catch {
        setNotice('Pemutaran audio diblokir browser. Klik tombol Putar lagi.');
      }
    } else {
      audioEl.pause();
      setIsPlaying(false);
    }
  }, [audio, currentTime, ensureAudioGraph, trimRange.end, trimRange.start]);

  const handleSeek = useCallback((timeSec: number) => {
    if (!audioElRef.current) return;
    audioElRef.current.currentTime = timeSec;
    setCurrentTime(timeSec);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const target = stageContainerRef.current;
    if (!target) return;
    try {
      if (!document.fullscreenElement) {
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setNotice('Mode layar penuh dibatasi pada jendela browser ini.');
    }
  }, []);

  const handleDropFiles = useCallback(
    (files: FileList) => {
      const photoFiles: File[] = [];
      const audioFiles: File[] = [];
      const lyricFiles: File[] = [];
      for (const file of Array.from(files)) {
        if (file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name)) {
          photoFiles.push(file);
        } else if (
          file.type.startsWith('audio/') ||
          /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.name)
        ) {
          audioFiles.push(file);
        } else if (/\.(txt|sub|lrc|srt|vtt)$/i.test(file.name)) {
          lyricFiles.push(file);
        }
      }
      if (photoFiles.length > 0) void importPhotos(photoFiles);
      if (audioFiles.length > 0) void handleAudioFile(audioFiles[0]);
      if (lyricFiles.length > 0) void handleLyricsFile(lyricFiles[0]);
    },
    [handleAudioFile, handleLyricsFile, importPhotos]
  );

  // Keyboard shortcuts: Ctrl/Cmd+Z (Undo), Ctrl/Cmd+Shift+Z or Ctrl+Y (Redo), Space (Play/Pause), M (Mute), F (Fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingField = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if ((e.ctrlKey || e.metaKey) && !isEditingField) {
        if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
      }

      if (isEditingField) return;

      if (e.code === 'Space' && audio) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key === 'm' || e.key === 'M') {
        setIsMuted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [audio, handleRedo, handleToggleFullscreen, handleTogglePlay, handleUndo]);

  const handleStartExport = useCallback(async () => {
    if (!audio) {
      setActiveTab('media');
      setNotice('Pilih file musik terlebih dahulu sebelum export MP4.');
      return;
    }

    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause();
      setIsPlaying(false);
    }

    setExportError(null);
    setExportResult(null);
    if (exportObjectUrlRef.current) {
      URL.revokeObjectURL(exportObjectUrlRef.current);
      exportObjectUrlRef.current = null;
    }
    setExportPreviewUrl(null);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportVisualizerToMp4({
        audioFile: audio.file,
        trimRange,
        photoImages: activePhotoImages,
        spectrum,
        backdrop,
        textOverlay,
        lyricLines: parsedLyrics,
        lyricsSettings: lyrics,
        songMetadata,
        exportSettings,
        onProgress: setExportProgress,
        signal: controller.signal,
      });

      const url = URL.createObjectURL(result.blob);
      exportObjectUrlRef.current = url;
      setExportResult(result);
      setExportPreviewUrl(url);

      // Immediately download exported MP4 directly to the user's computer
      triggerDirectUserDownload(url, result.filename);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportProgress({
          ...IDLE_EXPORT_PROGRESS,
          stage: 'cancelled',
          detail: 'Export dibatalkan',
        });
      } else {
        const message = err instanceof Error ? err.message : 'Export MP4 gagal.';
        setExportError(message);
        setExportProgress({
          ...IDLE_EXPORT_PROGRESS,
          stage: 'error',
          detail: message,
        });
      }
    } finally {
      exportAbortRef.current = null;
    }
  }, [
    activePhotoImages,
    audio,
    backdrop,
    exportSettings,
    lyrics,
    parsedLyrics,
    songMetadata,
    spectrum,
    textOverlay,
    trimRange,
  ]);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const handleDownloadExport = useCallback(() => {
    if (!exportResult || !exportPreviewUrl) return;
    triggerDirectUserDownload(exportPreviewUrl, exportResult.filename);
  }, [exportPreviewUrl, exportResult]);

  const isExporting =
    exportProgress.stage === 'analyzing' ||
    exportProgress.stage === 'rendering' ||
    exportProgress.stage === 'encoding' ||
    exportProgress.stage === 'muxing';

  const onPhotoInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void importPhotos(e.target.files);
    }
    e.target.value = '';
  };

  const onAudioInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleAudioFile(file);
    e.target.value = '';
  };

  const onLyricsInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleLyricsFile(file);
    e.target.value = '';
  };

  const onPresetInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handlePresetFile(file);
    e.target.value = '';
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Hidden multi-photo, audio, lyrics, and style preset file inputs */}
      <input
        ref={photoInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={onPhotoInputChange}
        className="hidden"
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac"
        onChange={onAudioInputChange}
        className="hidden"
      />
      <input
        ref={lyricsInputRef}
        type="file"
        accept=".txt,.sub,.lrc,.srt,.vtt,text/plain"
        onChange={onLyricsInputChange}
        className="hidden"
      />
      <input
        ref={presetInputRef}
        type="file"
        accept=".json,application/json"
        onChange={onPresetInputChange}
        className="hidden"
      />
      <audio
        ref={audioElRef}
        crossOrigin="anonymous"
        preload="auto"
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const t = el.currentTime;
          if (audio && trimRange.end > trimRange.start && t >= trimRange.end) {
            if (isLooping) {
              el.currentTime = trimRange.start;
              setCurrentTime(trimRange.start);
            } else {
              el.pause();
              el.currentTime = trimRange.start;
              setCurrentTime(trimRange.start);
              setIsPlaying(false);
            }
            return;
          }
          setCurrentTime(t);
        }}
        onEnded={() => {
          if (isLooping && audioElRef.current) {
            audioElRef.current.currentTime = trimRange.start;
            audioElRef.current.play().catch(() => {});
          } else {
            setIsPlaying(false);
          }
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportClick={() => setActiveTab('export')}
        isExporting={isExporting}
      />

      {notice && (
        <div className="px-5 py-2 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between gap-4 text-xs text-amber-200 shrink-0">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-amber-300 hover:text-white font-medium cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main Studio Split Layout */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Dominant Preview Stage + Transport Bar */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          <VisualizerStage
            activeTab={activeTab}
            stageContainerRef={stageContainerRef}
            audioElRef={audioElRef}
            slideshowControllerRef={slideshowControllerRef}
            bassMeterBarRef={bassMeterBarRef}
            vuMeterBarRef={vuMeterBarRef}
            photoImages={activePhotoImages}
            analyser={analyserRef.current}
            audioSampleRate={audio?.sampleRate ?? 44100}
            audio={audio}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            spectrum={spectrum}
            backdrop={backdrop}
            textOverlay={textOverlay}
            lyricLines={parsedLyrics}
            lyricsSettings={lyrics}
            aspectRatio={exportSettings.aspectRatio}
            isFullscreen={isFullscreen}
            canUndo={historyCounts.past > 0}
            canRedo={historyCounts.future > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onChangeAspectRatio={(aspectRatio) => {
              recordHistoryPoint();
              setExportSettings((prev) => ({ ...prev, aspectRatio }));
            }}
            onMoveSpectrumPosition={(positionX, positionY) => {
              recordHistoryPoint();
              setSpectrum((prev) => ({ ...prev, positionX, positionY }));
            }}
            onMoveLyricsPosition={(positionX, positionY, position = 'custom') => {
              recordHistoryPoint();
              setLyrics((prev) => ({ ...prev, position, positionX, positionY }));
            }}
            onTogglePlay={handleTogglePlay}
            onExitFullscreen={handleToggleFullscreen}
            onDropFiles={handleDropFiles}
            onPickPhotos={() => photoInputRef.current?.click()}
            onPickAudio={() => audioInputRef.current?.click()}
          />

          <TransportBar
            audio={audio}
            trimRange={trimRange}
            activePhotoCount={activePhotoImages.length}
            activeLyricText={activeLyricText}
            vuMeterBarRef={vuMeterBarRef}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            isMuted={isMuted}
            isLooping={isLooping}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onVolumeChange={(v) => {
              setVolume(v);
              if (v > 0 && isMuted) setIsMuted(false);
            }}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onToggleLoop={() => setIsLooping((prev) => !prev)}
            onFullscreen={handleToggleFullscreen}
          />
        </div>

        {/* Right Modular Studio Inspector */}
        <ControlSidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          audio={audio}
          trimRange={trimRange}
          currentTime={currentTime}
          isCuttingAudio={isCuttingAudio}
          exportingCleanFormat={exportingCleanFormat}
          personalPhotos={personalPhotos}
          personalAudios={personalAudios}
          clientHardware={clientHardware}
          spectrum={spectrum}
          backdrop={backdrop}
          textOverlay={textOverlay}
          songMetadata={songMetadata}
          lyrics={lyrics}
          parsedLyrics={parsedLyrics}
          exportSettings={exportSettings}
          exportProgress={exportProgress}
          exportResult={exportResult}
          exportPreviewUrl={exportPreviewUrl}
          exportError={exportError}
          bassMeterBarRef={bassMeterBarRef}
          onPickPhotos={() => photoInputRef.current?.click()}
          onTogglePhotoSelected={handleTogglePhotoSelected}
          onMovePhoto={handleMovePhoto}
          onJumpToPhoto={handleJumpToPhoto}
          onDeletePersonalPhoto={handleDeletePersonalPhoto}
          onClearAllPhotos={handleClearAllPhotos}
          onPickAudio={() => audioInputRef.current?.click()}
          onSelectPersonalAudio={handleSelectPersonalAudio}
          onDeletePersonalAudio={handleDeletePersonalAudio}
          onSeek={handleSeek}
          onUpdateTrimRange={handleUpdateTrimRange}
          onApplyPermanentCut={handleApplyPermanentCut}
          onResetTrim={handleResetTrim}
          onUpdateSongMetadata={(patch) => {
            recordHistoryPoint();
            setSongMetadata((prev) => ({ ...prev, ...patch }));
          }}
          onDownloadCleanAudio={handleDownloadCleanAudio}
          onPickLyricsFile={() => lyricsInputRef.current?.click()}
          onUpdateLyrics={(patch) => {
            recordHistoryPoint();
            setLyrics((prev) => ({ ...prev, ...patch }));
          }}
          onClearLyrics={() => {
            recordHistoryPoint();
            setLyrics(DEFAULT_LYRICS_SETTINGS);
          }}
          onUpdateSpectrum={(patch) => {
            recordHistoryPoint();
            setSpectrum((prev) => ({ ...prev, ...patch }));
          }}
          onResetSpectrum={() => {
            recordHistoryPoint();
            setSpectrum(DEFAULT_SPECTRUM_SETTINGS);
          }}
          onUpdateBackdrop={(patch) => {
            recordHistoryPoint();
            setBackdrop((prev) => ({ ...prev, ...patch }));
          }}
          onResetBackdrop={() => {
            recordHistoryPoint();
            setBackdrop(DEFAULT_BACKDROP_SETTINGS);
          }}
          onUpdateTextOverlay={(patch) => {
            recordHistoryPoint();
            setTextOverlay((prev) => ({ ...prev, ...patch }));
          }}
          onExportStylePreset={handleExportStylePreset}
          onImportStylePreset={() => presetInputRef.current?.click()}
          onUpdateExportSettings={(patch) => {
            recordHistoryPoint();
            setExportSettings((prev) => ({ ...prev, ...patch }));
          }}
          onStartExport={handleStartExport}
          onCancelExport={handleCancelExport}
          onDownloadExport={handleDownloadExport}
        />
      </main>
    </div>
  );
}
