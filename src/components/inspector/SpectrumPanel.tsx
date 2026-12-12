import { Crosshair } from 'lucide-react';
import {
  COLOR_PALETTES,
  type SpectrumSettings,
  type SpectrumStyle,
} from '../../types/visualizer';
import { SliderControl } from '../SliderControl';
import { InspectorSection } from './InspectorSection';

interface SpectrumPanelProps {
  spectrum: SpectrumSettings;
  onUpdateSpectrum: (patch: Partial<SpectrumSettings>) => void;
}

const STYLE_OPTIONS: { id: SpectrumStyle; label: string }[] = [
  { id: 'bars', label: 'Bars' },
  { id: 'mirror-bars', label: 'Mirror' },
  { id: 'circular', label: 'Circular' },
  { id: 'orbital', label: 'Orbital' },
  { id: 'waveform', label: 'Waveform' },
  { id: 'equalizer', label: 'Equalizer' },
];

function StyleGlyph({ style, active }: { style: SpectrumStyle; active: boolean }) {
  const stroke = active ? '#38BDF8' : '#A1A1AA';
  switch (style) {
    case 'bars':
      return (
        <svg viewBox="0 0 36 22" className="w-8 h-5" fill="none" aria-hidden="true">
          <rect x="2" y="12" width="3.5" height="8" rx="1.5" fill={stroke} />
          <rect x="8.5" y="7" width="3.5" height="13" rx="1.5" fill={stroke} />
          <rect x="15" y="3" width="3.5" height="17" rx="1.5" fill={stroke} />
          <rect x="21.5" y="8" width="3.5" height="12" rx="1.5" fill={stroke} />
          <rect x="28" y="13" width="3.5" height="7" rx="1.5" fill={stroke} />
        </svg>
      );
    case 'mirror-bars':
      return (
        <svg viewBox="0 0 36 22" className="w-8 h-5" fill="none" aria-hidden="true">
          <rect x="3" y="8" width="3.2" height="6" rx="1.5" fill={stroke} />
          <rect x="9.5" y="5" width="3.2" height="12" rx="1.5" fill={stroke} />
          <rect x="16.2" y="2.5" width="3.2" height="17" rx="1.5" fill={stroke} />
          <rect x="22.8" y="5" width="3.2" height="12" rx="1.5" fill={stroke} />
          <rect x="29.5" y="8" width="3.2" height="6" rx="1.5" fill={stroke} />
        </svg>
      );
    case 'circular':
      return (
        <svg viewBox="0 0 36 22" className="w-8 h-5" fill="none" aria-hidden="true">
          <circle cx="18" cy="11" r="5" stroke={stroke} strokeWidth="1.5" />
          <path
            d="M18 2V4.5M18 17.5V20M9 11H11.5M24.5 11H27M11.6 4.6L13.4 6.4M22.6 15.6L24.4 17.4M24.4 4.6L22.6 6.4M13.4 15.6L11.6 17.4"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'orbital':
      return (
        <svg viewBox="0 0 36 22" className="w-8 h-5" fill="none" aria-hidden="true">
          <circle cx="18" cy="11" r="7.5" stroke={stroke} strokeWidth="1.5" strokeOpacity="0.55" />
          <ellipse cx="18" cy="11" rx="9" ry="5.5" stroke={stroke} strokeWidth="1.6" />
          <circle cx="27" cy="11" r="1.8" fill={stroke} />
          <circle cx="9" cy="11" r="1.8" fill={stroke} />
        </svg>
      );
    case 'waveform':
      return (
        <svg viewBox="0 0 36 22" className="w-8 h-5" fill="none" aria-hidden="true">
          <path
            d="M2 11C5 11 6.5 4 9.5 4C12.5 4 13.5 18 16.5 18C19.5 18 21 5.5 24 5.5C27 5.5 28.5 15 31.5 15C33 15 34 11 35 11"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'equalizer':
      return (
        <svg viewBox="0 0 36 22" className="w-8 h-5" fill="none" aria-hidden="true">
          {[3, 10.5, 18, 25.5].map((x, col) => {
            const counts = [3, 5, 4, 2];
            return Array.from({ length: counts[col] }).map((_, row) => (
              <rect
                key={`${col}-${row}`}
                x={x}
                y={17 - row * 3.5}
                width="5.5"
                height="2.2"
                rx="0.8"
                fill={stroke}
              />
            ));
          })}
        </svg>
      );
  }
}

export function SpectrumPanel({ spectrum, onUpdateSpectrum }: SpectrumPanelProps) {
  return (
    <div>
      <div className="px-5 py-4 border-b border-white/[0.07]">
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
          <div>
            <span className="font-display text-xs font-semibold text-zinc-200 block">
              Tampilkan Spektrum Audio
            </span>
            <span className="text-[11px] text-zinc-500 block mt-0.5">
              Matikan jika hanya ingin efek foto mengikuti bass
            </span>
          </div>
          <input
            type="checkbox"
            checked={spectrum.enabled}
            onChange={(e) => onUpdateSpectrum({ enabled: e.target.checked })}
            className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
          />
        </label>
      </div>

      {spectrum.enabled && (
        <>
          <InspectorSection title="Gaya Spektrum" meta="6 gaya" defaultOpen>
            <div className="grid grid-cols-3 gap-2">
              {STYLE_OPTIONS.map((opt) => {
                const active = spectrum.style === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSpectrum({ style: opt.id })}
                    className={`py-2.5 px-2 rounded-md border flex flex-col items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      active
                        ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                        : 'bg-[#0B0C0F] border-white/[0.07] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                    }`}
                  >
                    <StyleGlyph style={opt.id} active={active} />
                    <span className="text-[11px] font-medium whitespace-nowrap">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </InspectorSection>

          <InspectorSection title="Warna Spektrum" defaultOpen>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.08] cursor-pointer">
                <span className="text-xs text-zinc-300">Utama</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-zinc-400 uppercase">
                    {spectrum.primaryColor}
                  </span>
                  <input
                    type="color"
                    value={spectrum.primaryColor}
                    onChange={(e) => onUpdateSpectrum({ primaryColor: e.target.value })}
                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                </div>
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.08] cursor-pointer">
                <span className="text-xs text-zinc-300">Aksen</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-zinc-400 uppercase">
                    {spectrum.secondaryColor}
                  </span>
                  <input
                    type="color"
                    value={spectrum.secondaryColor}
                    onChange={(e) => onUpdateSpectrum({ secondaryColor: e.target.value })}
                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                </div>
              </label>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {COLOR_PALETTES.map((pal) => {
                const selected =
                  spectrum.primaryColor.toLowerCase() === pal.primary.toLowerCase() &&
                  spectrum.secondaryColor.toLowerCase() === pal.secondary.toLowerCase();
                return (
                  <button
                    key={pal.id}
                    type="button"
                    title={pal.name}
                    aria-label={`Terapkan warna ${pal.name}`}
                    onClick={() =>
                      onUpdateSpectrum({
                        primaryColor: pal.primary,
                        secondaryColor: pal.secondary,
                      })
                    }
                    className={`h-7 rounded-md border transition-transform hover:scale-105 cursor-pointer ${
                      selected ? 'border-white ring-1 ring-white/50' : 'border-white/15'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${pal.primary} 0%, ${pal.secondary} 100%)`,
                    }}
                  />
                );
              })}
            </div>
          </InspectorSection>

          <InspectorSection
            title="Posisi, Ukuran & Dinamika"
            meta={`${Math.round(spectrum.positionX)}% / ${Math.round(spectrum.positionY)}%`}
            defaultOpen
          >
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-[11px] text-zinc-500">
                Atau geser langsung spektrum di layar pratinjau
              </span>
              {(spectrum.positionX !== 50 || spectrum.positionY !== 50) && (
                <button
                  type="button"
                  onClick={() => onUpdateSpectrum({ positionX: 50, positionY: 50 })}
                  className="text-[11px] text-sky-400 hover:text-sky-300 font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Crosshair className="w-3 h-3" />
                  <span>Tengah</span>
                </button>
              )}
            </div>

            <SliderControl
              id="spec-size"
              label="Ukuran"
              min={0.3}
              max={1.5}
              step={0.02}
              value={spectrum.size}
              displayValue={`${Math.round(spectrum.size * 100)}%`}
              onChange={(size) => onUpdateSpectrum({ size })}
            />

            <SliderControl
              id="spec-height"
              label="Tinggi / Amplitudo"
              min={0.2}
              max={2.0}
              step={0.05}
              value={spectrum.height}
              displayValue={`${Math.round(spectrum.height * 100)}%`}
              onChange={(height) => onUpdateSpectrum({ height })}
            />

            <SliderControl
              id="spec-pos-x"
              label="Posisi Horizontal"
              min={10}
              max={90}
              step={1}
              value={spectrum.positionX}
              displayValue={`${Math.round(spectrum.positionX)}%`}
              onChange={(positionX) => onUpdateSpectrum({ positionX })}
            />

            <SliderControl
              id="spec-pos-y"
              label="Posisi Vertikal"
              min={10}
              max={90}
              step={1}
              value={spectrum.positionY}
              displayValue={`${Math.round(spectrum.positionY)}%`}
              onChange={(positionY) => onUpdateSpectrum({ positionY })}
            />

            <SliderControl
              id="spec-sensitivity"
              label="Sensitivitas"
              min={0.4}
              max={3.0}
              step={0.05}
              value={spectrum.sensitivity}
              displayValue={`${spectrum.sensitivity.toFixed(2)}×`}
              onChange={(sensitivity) => onUpdateSpectrum({ sensitivity })}
            />

            <SliderControl
              id="spec-glow"
              label="Cahaya (Glow)"
              min={0}
              max={40}
              step={1}
              value={spectrum.glow}
              displayValue={`${Math.round(spectrum.glow)} px`}
              onChange={(glow) => onUpdateSpectrum({ glow })}
            />

            <SliderControl
              id="spec-opacity"
              label="Transparansi"
              min={0.1}
              max={1.0}
              step={0.02}
              value={spectrum.opacity}
              displayValue={`${Math.round(spectrum.opacity * 100)}%`}
              onChange={(opacity) => onUpdateSpectrum({ opacity })}
            />
          </InspectorSection>
        </>
      )}
    </div>
  );
}
