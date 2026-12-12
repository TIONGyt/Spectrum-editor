import { Download, Upload } from 'lucide-react';
import type { RefObject } from 'react';
import {
  EFFECT_PRESETS,
  type BackdropSettings,
  type PhotoColorFilter,
  type TextOverlaySettings,
  type TransitionStyle,
} from '../../types/visualizer';
import { SliderControl } from '../SliderControl';
import { InspectorSection } from './InspectorSection';

interface EffectsPanelProps {
  activePhotoCount: number;
  backdrop: BackdropSettings;
  textOverlay: TextOverlaySettings;
  bassMeterBarRef: RefObject<HTMLDivElement | null>;
  onUpdateBackdrop: (patch: Partial<BackdropSettings>) => void;
  onUpdateTextOverlay: (patch: Partial<TextOverlaySettings>) => void;
  onExportStylePreset: () => void;
  onImportStylePreset: () => void;
}

const TRANSITION_OPTIONS: { id: TransitionStyle; label: string }[] = [
  { id: 'zoom-pop', label: 'Zoom Pop' },
  { id: 'crossfade', label: 'Crossfade' },
  { id: 'slide', label: 'Slide' },
  { id: 'flash-cut', label: 'Flash Cut' },
  { id: 'blur-whip', label: 'Blur Whip' },
];

const COLOR_FILTERS: { id: PhotoColorFilter; label: string }[] = [
  { id: 'none', label: 'Normal' },
  { id: 'cinematic', label: 'Sinematik' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'warm', label: 'Hangat' },
  { id: 'cool', label: 'Dingin' },
  { id: 'mono', label: 'Monokrom' },
];

export function EffectsPanel({
  activePhotoCount,
  backdrop,
  textOverlay,
  bassMeterBarRef,
  onUpdateBackdrop,
  onUpdateTextOverlay,
  onExportStylePreset,
  onImportStylePreset,
}: EffectsPanelProps) {
  return (
    <div>
      {/* 1. Quick Presets & Style Backup */}
      <InspectorSection title="Preset Efek Cepat" defaultOpen>
        <div className="grid grid-cols-3 gap-2">
          {EFFECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onUpdateBackdrop(preset.patch)}
              className="py-2 px-2 rounded-md bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] hover:border-sky-400/50 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {preset.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onExportStylePreset}
            className="py-1.5 px-2.5 rounded-md bg-[#0B0C0F] hover:bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-zinc-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3 h-3 text-sky-400" />
            <span>Simpan Preset</span>
          </button>
          <button
            type="button"
            onClick={onImportStylePreset}
            className="py-1.5 px-2.5 rounded-md bg-[#0B0C0F] hover:bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-zinc-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3 h-3 text-sky-400" />
            <span>Muat Preset</span>
          </button>
        </div>
      </InspectorSection>

      {/* 2. Bass Zoom, Shake, Flash & Particles */}
      <InspectorSection
        title="Zoom, Gerak & Partikel Bass"
        meta={backdrop.bassZoom ? `+${Math.round(backdrop.bassZoomStrength)}%` : 'Mati'}
        defaultOpen
      >
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
          <div>
            <span className="text-xs font-medium text-zinc-200 block">
              Zoom Mengikuti Kekuatan Bass
            </span>
            <span className="text-[11px] text-zinc-500 block mt-0.5">
              Foto membesar otomatis sekuat dentuman bass
            </span>
          </div>
          <input
            type="checkbox"
            checked={backdrop.bassZoom}
            onChange={(e) => onUpdateBackdrop({ bassZoom: e.target.checked })}
            className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
          />
        </label>

        {backdrop.bassZoom && (
          <SliderControl
            id="bass-zoom-strength"
            label="Kekuatan Bass Zoom"
            min={1}
            max={40}
            step={1}
            value={backdrop.bassZoomStrength}
            displayValue={`+${Math.round(backdrop.bassZoomStrength)}%`}
            onChange={(bassZoomStrength) => onUpdateBackdrop({ bassZoomStrength })}
          />
        )}

        <SliderControl
          id="bass-shake"
          label="Guncangan Bass (Shake)"
          min={0}
          max={100}
          step={2}
          value={backdrop.bassShake}
          displayValue={`${Math.round(backdrop.bassShake)}%`}
          onChange={(bassShake) => onUpdateBackdrop({ bassShake })}
        />

        <SliderControl
          id="bass-flash"
          label="Kilatan Bass (Flash)"
          min={0}
          max={60}
          step={2}
          value={backdrop.bassFlash}
          displayValue={`${Math.round(backdrop.bassFlash)}%`}
          onChange={(bassFlash) => onUpdateBackdrop({ bassFlash })}
        />

        <div className="pt-2 border-t border-white/[0.06] space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
            <div>
              <span className="text-xs font-medium text-zinc-200 block">
                Partikel Atmosfer Bass
              </span>
              <span className="text-[11px] text-zinc-500 block mt-0.5">
                Cahaya bokeh melayang mengikuti energi lagu
              </span>
            </div>
            <input
              type="checkbox"
              checked={backdrop.particles}
              onChange={(e) => onUpdateBackdrop({ particles: e.target.checked })}
              className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
            />
          </label>

          {backdrop.particles && (
            <SliderControl
              id="particle-density"
              label="Jumlah Partikel"
              min={15}
              max={100}
              step={5}
              value={backdrop.particleDensity}
              displayValue={`${Math.round(backdrop.particleDensity)}`}
              onChange={(particleDensity) => onUpdateBackdrop({ particleDensity })}
            />
          )}
        </div>
      </InspectorSection>

      {/* 3. Multi-Photo Beat Transition */}
      <InspectorSection
        title="Transisi Ganti Foto Saat Bass"
        meta={`${activePhotoCount} foto`}
        defaultOpen
      >
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
          <div>
            <span className="text-xs font-medium text-zinc-200 block">
              Ganti Foto Otomatis Saat Bass
            </span>
            <span className="text-[11px] text-zinc-500 block mt-0.5">
              {activePhotoCount < 2
                ? 'Tambahkan minimal 2 foto di menu Media'
                : 'Berpindah ke foto berikutnya saat beat bass kuat'}
            </span>
          </div>
          <input
            type="checkbox"
            checked={backdrop.autoSwitchOnBass}
            onChange={(e) => onUpdateBackdrop({ autoSwitchOnBass: e.target.checked })}
            className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
          />
        </label>

        {/* Live Real-Time Bass Meter vs Beat Threshold */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-400">Level Bass Real-Time</span>
            <span className="font-mono text-zinc-400 tabular-nums">
              Ambang {Math.round(backdrop.beatThreshold * 100)}%
            </span>
          </div>
          <div className="relative h-2.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              ref={bassMeterBarRef}
              className="h-full rounded-full transition-[background-color] duration-75"
              style={{ width: '0%', backgroundColor: '#71717a' }}
            />
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-white"
              style={{ left: `${Math.round(backdrop.beatThreshold * 100)}%` }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-zinc-300 block">Gaya Transisi Foto</span>
          <div className="grid grid-cols-3 gap-1.5">
            {TRANSITION_OPTIONS.map((opt) => {
              const active = backdrop.transitionStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateBackdrop({ transitionStyle: opt.id })}
                  className={`py-2 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                      : 'bg-[#0B0C0F] border-white/[0.07] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <SliderControl
          id="beat-threshold"
          label="Ambang Beat Bass"
          min={0.2}
          max={0.9}
          step={0.02}
          value={backdrop.beatThreshold}
          displayValue={`${Math.round(backdrop.beatThreshold * 100)}%`}
          onChange={(beatThreshold) => onUpdateBackdrop({ beatThreshold })}
        />

        <SliderControl
          id="beat-interval"
          label="Jeda Minimal Antar Foto"
          min={0.3}
          max={4.0}
          step={0.05}
          value={backdrop.minBeatInterval}
          displayValue={`${backdrop.minBeatInterval.toFixed(2)} dtk`}
          onChange={(minBeatInterval) => onUpdateBackdrop({ minBeatInterval })}
        />

        <SliderControl
          id="transition-dur"
          label="Durasi Transisi"
          min={0.15}
          max={1.0}
          step={0.05}
          value={backdrop.transitionDuration}
          displayValue={`${backdrop.transitionDuration.toFixed(2)} dtk`}
          onChange={(transitionDuration) => onUpdateBackdrop({ transitionDuration })}
        />
      </InspectorSection>

      {/* 4. Color Grading & Base Photo Adjustments */}
      <InspectorSection
        title="Warna & Penyesuaian Foto"
        meta={`Zoom ${Math.round(backdrop.zoom)}%`}
        defaultOpen={false}
      >
        <div className="grid grid-cols-3 gap-1.5">
          {COLOR_FILTERS.map((f) => {
            const active = backdrop.colorFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onUpdateBackdrop({ colorFilter: f.id })}
                className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                    : 'bg-[#0B0C0F] border-white/[0.07] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <SliderControl
          id="bg-brightness"
          label="Kecerahan"
          min={20}
          max={180}
          step={1}
          value={backdrop.brightness}
          displayValue={`${Math.round(backdrop.brightness)}%`}
          onChange={(brightness) => onUpdateBackdrop({ brightness })}
        />

        <SliderControl
          id="bg-blur"
          label="Blur"
          min={0}
          max={30}
          step={0.5}
          value={backdrop.blur}
          displayValue={`${backdrop.blur.toFixed(1)} px`}
          onChange={(blur) => onUpdateBackdrop({ blur })}
        />

        <SliderControl
          id="bg-zoom"
          label="Zoom Dasar"
          min={100}
          max={200}
          step={1}
          value={backdrop.zoom}
          displayValue={`${Math.round(backdrop.zoom)}%`}
          onChange={(zoom) => onUpdateBackdrop({ zoom })}
        />

        <SliderControl
          id="bg-vignette"
          label="Vignette Tepi"
          min={0}
          max={80}
          step={1}
          value={backdrop.vignette}
          displayValue={`${Math.round(backdrop.vignette)}%`}
          onChange={(vignette) => onUpdateBackdrop({ vignette })}
        />
      </InspectorSection>

      {/* 5. Optional Static Title Overlay */}
      <InspectorSection
        title="Teks Judul di Video"
        meta={textOverlay.enabled ? 'Aktif' : 'Mati'}
        defaultOpen={false}
      >
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
          <span className="text-xs font-medium text-zinc-300">Tampilkan Teks Judul</span>
          <input
            type="checkbox"
            checked={textOverlay.enabled}
            onChange={(e) => onUpdateTextOverlay({ enabled: e.target.checked })}
            className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
          />
        </label>

        {textOverlay.enabled && (
          <div className="space-y-2.5">
            <input
              type="text"
              value={textOverlay.title}
              onChange={(e) => onUpdateTextOverlay({ title: e.target.value })}
              placeholder="Judul lagu atau teks utama..."
              className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <input
              type="text"
              value={textOverlay.subtitle}
              onChange={(e) => onUpdateTextOverlay({ subtitle: e.target.value })}
              placeholder="Artis / subjudul (opsional)..."
              className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'top', label: 'Atas' },
                  { id: 'center', label: 'Tengah' },
                  { id: 'bottom', label: 'Bawah' },
                ] as const
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => onUpdateTextOverlay({ position: pos.id })}
                  className={`py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                    textOverlay.position === pos.id
                      ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                      : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </InspectorSection>
    </div>
  );
}
