import type {
  AudioFrameData,
  BackdropSettings,
  LyricLine,
  LyricsSettings,
  PhotoColorFilter,
  SpectrumSettings,
  TextOverlaySettings,
} from '../types/visualizer';
import type { SlideshowRenderState } from './beatDetector';
import { getActiveLyricAt } from './lyricsParser';

export type RenderCanvasContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Precomputed deterministic ambient particle seeds so live 60fps preview
 * and offline MP4 export render identical floating bokeh particles frame-for-frame.
 */
interface ParticleSeed {
  x0: number;
  y0: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  size: number;
  alpha: number;
}

const PARTICLE_SEEDS: ParticleSeed[] = Array.from({ length: 100 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 4.56) * 28461.1234;
  const s3 = Math.sin(i * 39.425 + 7.89) * 19384.6543;
  const frac = (n: number) => n - Math.floor(n);
  return {
    x0: frac(s1),
    y0: frac(s2),
    speedY: 0.022 + frac(s3) * 0.055,
    driftAmp: 0.012 + frac(s1 * 1.7) * 0.028,
    driftFreq: 0.35 + frac(s2 * 1.3) * 0.85,
    phase: frac(s3 * 2.1) * Math.PI * 2,
    size: 1.4 + frac(s1 * 2.9) * 3.4,
    alpha: 0.16 + frac(s2 * 3.1) * 0.44,
  };
});

/**
 * Stateful peak-hold tracker so bars and equalizer LED caps fall smoothly with gravity
 * in both live 60fps preview and deterministic offline MP4 export.
 */
export class PeakTracker {
  private peaks = new Float32Array(128);
  private velocities = new Float32Array(128);

  reset(): void {
    this.peaks.fill(0);
    this.velocities.fill(0);
  }

  update(index: number, value: number, dt: number): number {
    if (index >= this.peaks.length) return value;
    const clampedDt = Math.min(0.05, Math.max(0.008, dt));
    if (value >= this.peaks[index]) {
      this.peaks[index] = value;
      this.velocities[index] = 0;
    } else {
      this.velocities[index] += 1.9 * clampedDt;
      this.peaks[index] = Math.max(value, this.peaks[index] - this.velocities[index] * clampedDt);
    }
    return this.peaks[index];
  }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function buildFilterString(
  brightnessRatio: number,
  blurPx: number,
  colorFilter: PhotoColorFilter
): string {
  const parts: string[] = [`brightness(${Math.max(0.15, brightnessRatio).toFixed(3)})`];
  switch (colorFilter) {
    case 'cinematic':
      parts.push('contrast(1.12)', 'saturate(0.88)');
      break;
    case 'warm':
      parts.push('sepia(0.24)', 'saturate(1.18)', 'contrast(1.05)');
      break;
    case 'cool':
      parts.push('hue-rotate(12deg)', 'saturate(1.1)', 'contrast(1.06)');
      break;
    case 'mono':
      parts.push('grayscale(1)', 'contrast(1.18)');
      break;
    case 'vivid':
      parts.push('contrast(1.16)', 'saturate(1.32)');
      break;
    default:
      break;
  }
  if (blurPx > 0.1) {
    parts.push(`blur(${blurPx.toFixed(2)}px)`);
  }
  return parts.join(' ');
}

/**
 * Draws a single photo cover-fitted to the canvas with zoom, translation, rotation, opacity, and filter.
 */
function drawSinglePhotoLayer(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  photo: HTMLImageElement,
  options: {
    zoomScale: number;
    offsetX: number;
    offsetY: number;
    rotationRad: number;
    alpha: number;
    blurPx: number;
    brightnessRatio: number;
    colorFilter: PhotoColorFilter;
  }
): void {
  if (!photo || photo.naturalWidth <= 0 || photo.naturalHeight <= 0 || options.alpha <= 0.004) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, options.alpha));

  // Overscan guarantees neither Gaussian blur nor bass camera shake ever expose dark borders
  const blurOverscan =
    options.blurPx > 0 ? 1 + (options.blurPx * 2.6) / Math.min(width, height) : 1;
  const totalScale = options.zoomScale * blurOverscan;

  const imgRatio = photo.naturalWidth / photo.naturalHeight;
  const canvasRatio = width / height;
  let drawW: number;
  let drawH: number;

  if (imgRatio > canvasRatio) {
    drawH = height * totalScale;
    drawW = drawH * imgRatio;
  } else {
    drawW = width * totalScale;
    drawH = drawW / imgRatio;
  }

  ctx.translate(width * 0.5 + options.offsetX, height * 0.5 + options.offsetY);
  if (Math.abs(options.rotationRad) > 0.0001) {
    ctx.rotate(options.rotationRad);
  }

  ctx.filter = buildFilterString(options.brightnessRatio, options.blurPx, options.colorFilter);
  ctx.drawImage(photo, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.filter = 'none';
  ctx.restore();
}

/**
 * Draws the multi-photo backdrop with bass-reactive zoom, camera shake, flash pulse,
 * color grading, and beat-synced photo transitions.
 */
function drawBackdropWithTransitions(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  photos: HTMLImageElement[],
  backdrop: BackdropSettings,
  slideshow: SlideshowRenderState,
  scaleFactor: number
): void {
  ctx.save();
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, width, height);

  if (photos.length === 0) {
    // Clean dark studio canvas when user hasn't added photos yet
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, '#141720');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  // Bass-reactive zoom: scales directly from 0% up to user-configured bassZoomStrength (e.g. +18% to +40%)
  const bassExtraZoom = backdrop.bassZoom
    ? slideshow.bassZoomEnvelope * (backdrop.bassZoomStrength / 100)
    : 0;

  // Camera shake overscan & offsets
  const shakeStrength = backdrop.bassShake / 100;
  const shakeOverscan = shakeStrength > 0 ? 1 + shakeStrength * 0.065 : 1;
  const maxShakePx = Math.min(width, height) * 0.022 * shakeStrength;
  const shakeOffsetX = slideshow.shakeX * maxShakePx;
  const shakeOffsetY = slideshow.shakeY * maxShakePx;
  const shakeAngle = slideshow.shakeAngle * 0.022 * shakeStrength;

  const baseZoomScale = (backdrop.zoom / 100 + bassExtraZoom) * shakeOverscan;
  const baseBlurPx = backdrop.blur * scaleFactor;
  const flashBoost = (backdrop.bassFlash / 100) * slideshow.flashEnvelope;
  const baseBrightness = backdrop.brightness / 100 + flashBoost;

  const curIdx = Math.min(photos.length - 1, Math.max(0, slideshow.currentIndex));
  const prevIdx = Math.min(photos.length - 1, Math.max(0, slideshow.previousIndex));
  const curPhoto = photos[curIdx];
  const prevPhoto = photos[prevIdx];
  const isTransitioning = photos.length > 1 && curIdx !== prevIdx && slideshow.transitionProgress < 1;

  if (!isTransitioning) {
    drawSinglePhotoLayer(ctx, width, height, curPhoto, {
      zoomScale: baseZoomScale,
      offsetX: shakeOffsetX,
      offsetY: shakeOffsetY,
      rotationRad: shakeAngle,
      alpha: 1,
      blurPx: baseBlurPx,
      brightnessRatio: baseBrightness,
      colorFilter: backdrop.colorFilter,
    });
  } else {
    const rawT = Math.max(0, Math.min(1, slideshow.transitionProgress));
    const eased = easeOutCubic(rawT);

    switch (backdrop.transitionStyle) {
      case 'zoom-pop': {
        // Outgoing photo gently punches forward & fades out; incoming photo snaps cleanly from 1.24x -> 1.0x
        drawSinglePhotoLayer(ctx, width, height, prevPhoto, {
          zoomScale: baseZoomScale * (1 + eased * 0.14),
          offsetX: shakeOffsetX,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle,
          alpha: 1 - eased,
          blurPx: baseBlurPx + eased * 4 * scaleFactor,
          brightnessRatio: baseBrightness,
          colorFilter: backdrop.colorFilter,
        });
        drawSinglePhotoLayer(ctx, width, height, curPhoto, {
          zoomScale: baseZoomScale * (1 + (1 - eased) * 0.24),
          offsetX: shakeOffsetX,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle,
          alpha: Math.min(1, eased * 1.25),
          blurPx: baseBlurPx + (1 - eased) * 5 * scaleFactor,
          brightnessRatio: baseBrightness + (1 - eased) * 0.14,
          colorFilter: backdrop.colorFilter,
        });
        break;
      }

      case 'slide': {
        const dir = slideshow.direction || 1;
        drawSinglePhotoLayer(ctx, width, height, prevPhoto, {
          zoomScale: baseZoomScale,
          offsetX: shakeOffsetX - dir * eased * width,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle * 0.5,
          alpha: 1,
          blurPx: baseBlurPx,
          brightnessRatio: baseBrightness,
          colorFilter: backdrop.colorFilter,
        });
        drawSinglePhotoLayer(ctx, width, height, curPhoto, {
          zoomScale: baseZoomScale,
          offsetX: shakeOffsetX + dir * (1 - eased) * width,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle * 0.5,
          alpha: 1,
          blurPx: baseBlurPx,
          brightnessRatio: baseBrightness,
          colorFilter: backdrop.colorFilter,
        });
        break;
      }

      case 'flash-cut': {
        // Hard beat cut at t=0.22 wrapped in a bright luminous flash peak
        const showIncoming = rawT >= 0.22;
        const activeImg = showIncoming ? curPhoto : prevPhoto;
        const flashPeak = Math.sin(Math.min(1, rawT / 0.65) * Math.PI);
        drawSinglePhotoLayer(ctx, width, height, activeImg, {
          zoomScale: baseZoomScale * (showIncoming ? 1 + (1 - eased) * 0.14 : 1 + rawT * 0.12),
          offsetX: shakeOffsetX,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle,
          alpha: 1,
          blurPx: baseBlurPx,
          brightnessRatio: baseBrightness + flashPeak * 0.55,
          colorFilter: backdrop.colorFilter,
        });
        if (flashPeak > 0.01) {
          ctx.fillStyle = `rgba(255, 255, 255, ${(flashPeak * 0.42).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
        break;
      }

      case 'blur-whip': {
        const whipBell = Math.sin(rawT * Math.PI);
        const whipBlur = baseBlurPx + whipBell * 18 * scaleFactor;
        drawSinglePhotoLayer(ctx, width, height, prevPhoto, {
          zoomScale: baseZoomScale * (1 + eased * 0.08),
          offsetX: shakeOffsetX - eased * width * 0.12 * slideshow.direction,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle,
          alpha: 1 - eased,
          blurPx: whipBlur,
          brightnessRatio: baseBrightness,
          colorFilter: backdrop.colorFilter,
        });
        drawSinglePhotoLayer(ctx, width, height, curPhoto, {
          zoomScale: baseZoomScale * (1 + (1 - eased) * 0.08),
          offsetX: shakeOffsetX + (1 - eased) * width * 0.12 * slideshow.direction,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle,
          alpha: eased,
          blurPx: whipBlur,
          brightnessRatio: baseBrightness,
          colorFilter: backdrop.colorFilter,
        });
        break;
      }

      case 'crossfade':
      default: {
        drawSinglePhotoLayer(ctx, width, height, prevPhoto, {
          zoomScale: baseZoomScale,
          offsetX: shakeOffsetX,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle,
          alpha: 1 - eased,
          blurPx: baseBlurPx,
          brightnessRatio: baseBrightness,
          colorFilter: backdrop.colorFilter,
        });
        drawSinglePhotoLayer(ctx, width, height, curPhoto, {
          zoomScale: baseZoomScale,
          offsetX: shakeOffsetX,
          offsetY: shakeOffsetY,
          rotationRad: shakeAngle,
          alpha: eased,
          blurPx: baseBlurPx,
          brightnessRatio: baseBrightness,
          colorFilter: backdrop.colorFilter,
        });
        break;
      }
    }
  }

  // Subtle ambient screen flash highlight on heavy bass hits
  if (backdrop.bassFlash > 0 && slideshow.flashEnvelope > 0.05) {
    const flashAlpha = (backdrop.bassFlash / 100) * slideshow.flashEnvelope * 0.22;
    ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Measured contrast vignette scrim
  if (backdrop.vignette > 0) {
    const vAlpha = Math.min(0.88, (backdrop.vignette / 100) * 0.95);
    const rad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.22,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    rad.addColorStop(0, 'rgba(0,0,0,0)');
    rad.addColorStop(1, `rgba(0,0,0,${vAlpha.toFixed(3)})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

function drawRoundedRect(
  ctx: RenderCanvasContext,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBarsStyle(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  frame: AudioFrameData,
  spec: SpectrumSettings,
  peaks: PeakTracker,
  dt: number,
  scaleFactor: number
): void {
  const isPortrait = height > width;
  const barCount = isPortrait ? 44 : 68;
  const totalWidth = width * (isPortrait ? 0.86 : 0.78) * spec.size;
  const maxBarHeight = Math.min(width, height) * 0.42 * spec.height;
  const cx = (spec.positionX / 100) * width;
  const baseY = (spec.positionY / 100) * height + maxBarHeight * 0.18;
  const startX = cx - totalWidth / 2;

  const slotWidth = totalWidth / barCount;
  const barWidth = Math.max(2 * scaleFactor, slotWidth * 0.64);
  const gapOffset = (slotWidth - barWidth) / 2;

  const grad = ctx.createLinearGradient(0, baseY - maxBarHeight, 0, baseY);
  grad.addColorStop(0, spec.secondaryColor);
  grad.addColorStop(0.55, spec.primaryColor);
  grad.addColorStop(1, rgba(spec.primaryColor, 0.55));

  const reflGrad = ctx.createLinearGradient(0, baseY, 0, baseY + maxBarHeight * 0.28);
  reflGrad.addColorStop(0, rgba(spec.primaryColor, 0.3));
  reflGrad.addColorStop(1, rgba(spec.primaryColor, 0));

  ctx.save();
  ctx.globalAlpha = spec.opacity;

  ctx.fillStyle = rgba(spec.secondaryColor, 0.24);
  ctx.fillRect(startX, baseY + 1 * scaleFactor, totalWidth, Math.max(1, 1.5 * scaleFactor));

  const bandsLen = frame.bands.length;

  for (let i = 0; i < barCount; i++) {
    const bandIdx = Math.min(bandsLen - 1, Math.floor((i / barCount) * bandsLen));
    const raw = Math.min(1, frame.bands[bandIdx] * spec.sensitivity);
    const shaped = Math.pow(raw, 1.15);
    const peakVal = peaks.update(i, shaped, dt);

    const barH = Math.max(3 * scaleFactor, shaped * maxBarHeight);
    const x = startX + i * slotWidth + gapOffset;
    const y = baseY - barH;

    ctx.shadowColor = spec.primaryColor;
    ctx.shadowBlur = spec.glow * scaleFactor;
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, x, y, barWidth, barH, barWidth * 0.45);
    ctx.fill();

    const capH = Math.max(2.5 * scaleFactor, 3.2 * scaleFactor);
    const capY = baseY - Math.max(barH + 4 * scaleFactor, peakVal * maxBarHeight + 5 * scaleFactor);
    ctx.shadowBlur = spec.glow * 0.65 * scaleFactor;
    ctx.fillStyle = spec.secondaryColor;
    drawRoundedRect(ctx, x, capY, barWidth, capH, capH * 0.5);
    ctx.fill();

    ctx.shadowBlur = 0;
    const reflH = barH * 0.24;
    ctx.fillStyle = reflGrad;
    ctx.fillRect(x, baseY + 3 * scaleFactor, barWidth, reflH);
  }

  ctx.restore();
}

function drawCircularStyle(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  frame: AudioFrameData,
  spec: SpectrumSettings,
  peaks: PeakTracker,
  dt: number,
  scaleFactor: number,
  timeSec: number
): void {
  const minDim = Math.min(width, height);
  const cx = (spec.positionX / 100) * width;
  const cy = (spec.positionY / 100) * height;
  const baseRadius = minDim * 0.19 * spec.size;
  const bassRadiusPulse = frame.bass * 18 * spec.sensitivity * scaleFactor;
  const radius = baseRadius + bassRadiusPulse;
  const maxRay = minDim * 0.22 * spec.height * spec.size;
  const rayCount = 96;

  ctx.save();
  ctx.globalAlpha = spec.opacity;

  if (spec.glow > 0) {
    const aura = ctx.createRadialGradient(
      cx,
      cy,
      radius * 0.72,
      cx,
      cy,
      radius + maxRay * 0.85
    );
    aura.addColorStop(0, rgba(spec.primaryColor, 0.04 + frame.bass * 0.16));
    aura.addColorStop(0.5, rgba(spec.primaryColor, 0.08 + frame.bass * 0.12));
    aura.addColorStop(1, rgba(spec.primaryColor, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + maxRay * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  const halfCount = rayCount / 2;
  const bandsLen = frame.bands.length;
  const slowRot = timeSec * 0.14;

  ctx.lineCap = 'round';
  const lineWidth = Math.max(2 * scaleFactor, ((2 * Math.PI * radius) / rayCount) * 0.48);

  for (let i = 0; i < rayCount; i++) {
    const mirrorIdx = i < halfCount ? i : rayCount - 1 - i;
    const bandIdx = Math.min(bandsLen - 1, Math.floor((mirrorIdx / halfCount) * (bandsLen * 0.88)));
    const raw = Math.min(1, frame.bands[bandIdx] * spec.sensitivity);
    const shaped = Math.pow(raw, 1.12);
    const peakVal = peaks.update(i, shaped, dt);

    const angle = (i / rayCount) * Math.PI * 2 - Math.PI / 2 + slowRot;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const outLen = Math.max(4 * scaleFactor, shaped * maxRay);
    const inLen = outLen * 0.22;

    const x1 = cx + cosA * (radius - inLen);
    const y1 = cy + sinA * (radius - inLen);
    const x2 = cx + cosA * (radius + outLen);
    const y2 = cy + sinA * (radius + outLen);

    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, rgba(spec.primaryColor, 0.45));
    grad.addColorStop(0.55, spec.primaryColor);
    grad.addColorStop(1, spec.secondaryColor);

    ctx.shadowColor = spec.primaryColor;
    ctx.shadowBlur = spec.glow * scaleFactor;
    ctx.strokeStyle = grad;
    ctx.lineWidth = lineWidth;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const dotR = radius + Math.max(outLen + 6 * scaleFactor, peakVal * maxRay + 7 * scaleFactor);
    ctx.shadowBlur = spec.glow * 0.5 * scaleFactor;
    ctx.fillStyle = spec.secondaryColor;
    ctx.beginPath();
    ctx.arc(cx + cosA * dotR, cy + sinA * dotR, Math.max(1.4 * scaleFactor, lineWidth * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowColor = spec.secondaryColor;
  ctx.shadowBlur = spec.glow * 0.8 * scaleFactor;
  ctx.strokeStyle = rgba(spec.secondaryColor, 0.85);
  ctx.lineWidth = Math.max(1.5 * scaleFactor, 2.2 * scaleFactor);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba(spec.primaryColor, 0.35);
  ctx.lineWidth = 1.2 * scaleFactor;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawWaveformStyle(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  frame: AudioFrameData,
  spec: SpectrumSettings,
  scaleFactor: number
): void {
  const totalWidth = width * 0.86 * spec.size;
  const maxAmp = Math.min(width, height) * 0.25 * spec.height;
  const cx = (spec.positionX / 100) * width;
  const cy = (spec.positionY / 100) * height;
  const startX = cx - totalWidth / 2;

  const pts = frame.waveform;
  const len = pts.length;
  const bands = frame.bands;

  ctx.save();
  ctx.globalAlpha = spec.opacity;

  const envGrad = ctx.createLinearGradient(0, cy - maxAmp, 0, cy + maxAmp);
  envGrad.addColorStop(0, rgba(spec.secondaryColor, 0.28));
  envGrad.addColorStop(0.5, rgba(spec.primaryColor, 0.14));
  envGrad.addColorStop(1, rgba(spec.secondaryColor, 0.28));

  ctx.fillStyle = envGrad;
  ctx.beginPath();
  for (let i = 0; i < len; i++) {
    const t = i / (len - 1);
    const x = startX + t * totalWidth;
    const edgeWindow = Math.sin(t * Math.PI);
    const bIdx = Math.min(bands.length - 1, Math.floor(Math.abs(t - 0.5) * 2 * (bands.length * 0.75)));
    const amp = (Math.abs(pts[i]) * 0.65 + bands[bIdx] * 0.55) * spec.sensitivity * maxAmp * edgeWindow;
    if (i === 0) ctx.moveTo(x, cy - amp);
    else ctx.lineTo(x, cy - amp);
  }
  for (let i = len - 1; i >= 0; i--) {
    const t = i / (len - 1);
    const x = startX + t * totalWidth;
    const edgeWindow = Math.sin(t * Math.PI);
    const bIdx = Math.min(bands.length - 1, Math.floor(Math.abs(t - 0.5) * 2 * (bands.length * 0.75)));
    const amp = (Math.abs(pts[i]) * 0.65 + bands[bIdx] * 0.55) * spec.sensitivity * maxAmp * edgeWindow;
    ctx.lineTo(x, cy + amp);
  }
  ctx.closePath();
  ctx.fill();

  const lineGrad = ctx.createLinearGradient(startX, cy, startX + totalWidth, cy);
  lineGrad.addColorStop(0, rgba(spec.primaryColor, 0.2));
  lineGrad.addColorStop(0.2, spec.primaryColor);
  lineGrad.addColorStop(0.5, spec.secondaryColor);
  lineGrad.addColorStop(0.8, spec.primaryColor);
  lineGrad.addColorStop(1, rgba(spec.primaryColor, 0.2));

  const strokeRibbon = (
    ampScale: number,
    phaseOffset: number,
    strokeStyle: string | CanvasGradient,
    lw: number,
    blur: number
  ) => {
    ctx.shadowColor = spec.primaryColor;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.beginPath();
    let prevX = startX;
    let prevY = cy;
    for (let i = 0; i < len; i++) {
      const t = i / (len - 1);
      const x = startX + t * totalWidth;
      const edgeWindow = Math.pow(Math.sin(t * Math.PI), 0.75);
      const sampleIdx = (i + phaseOffset) % len;
      const rawWave = pts[sampleIdx];
      const y = cy + rawWave * maxAmp * ampScale * spec.sensitivity * edgeWindow;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        const midX = (prevX + x) * 0.5;
        const midY = (prevY + y) * 0.5;
        ctx.quadraticCurveTo(prevX, prevY, midX, midY);
      }
      prevX = x;
      prevY = y;
    }
    ctx.lineTo(prevX, prevY);
    ctx.stroke();
  };

  strokeRibbon(0.72, 8, rgba(spec.primaryColor, 0.45), 2.2 * scaleFactor, spec.glow * 0.5 * scaleFactor);
  strokeRibbon(1.15, 0, lineGrad, 3.4 * scaleFactor, spec.glow * scaleFactor);
  strokeRibbon(1.15, 0, rgba(spec.secondaryColor, 0.85), 1.2 * scaleFactor, 0);

  ctx.restore();
}

function drawEqualizerStyle(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  frame: AudioFrameData,
  spec: SpectrumSettings,
  peaks: PeakTracker,
  dt: number,
  scaleFactor: number
): void {
  const isPortrait = height > width;
  const columns = isPortrait ? 20 : 32;
  const rows = 18;
  const totalWidth = width * (isPortrait ? 0.84 : 0.76) * spec.size;
  const totalHeight = Math.min(width, height) * 0.4 * spec.height;
  const cx = (spec.positionX / 100) * width;
  const baseY = (spec.positionY / 100) * height + totalHeight * 0.28;
  const startX = cx - totalWidth / 2;

  const colSlot = totalWidth / columns;
  const cellW = Math.max(4 * scaleFactor, colSlot * 0.72);
  const colOffset = (colSlot - cellW) / 2;

  const rowSlot = totalHeight / rows;
  const cellH = Math.max(2.5 * scaleFactor, rowSlot * 0.64);
  const cornerR = Math.max(1.5 * scaleFactor, 2.2 * scaleFactor);

  const c1 = hexToRgb(spec.primaryColor);
  const c2 = hexToRgb(spec.secondaryColor);
  const bandsLen = frame.bands.length;

  ctx.save();
  ctx.globalAlpha = spec.opacity;

  for (let col = 0; col < columns; col++) {
    const bStart = Math.floor((col / columns) * bandsLen);
    const bEnd = Math.max(bStart + 1, Math.floor(((col + 1) / columns) * bandsLen));
    let sum = 0;
    for (let b = bStart; b < bEnd; b++) sum += frame.bands[b];
    const avg = sum / (bEnd - bStart);

    const level = Math.min(1, Math.pow(avg * spec.sensitivity, 1.05));
    const peakLevel = peaks.update(col, level, dt);
    const activeRows = Math.round(level * rows);
    const peakRow = Math.min(rows - 1, Math.max(activeRows, Math.floor(peakLevel * rows)));

    const x = startX + col * colSlot + colOffset;

    for (let row = 0; row < rows; row++) {
      const y = baseY - (row + 1) * rowSlot;
      const t = row / (rows - 1);

      if (row < activeRows) {
        const r = Math.round(c1.r + (c2.r - c1.r) * t);
        const g = Math.round(c1.g + (c2.g - c1.g) * t);
        const b = Math.round(c1.b + (c2.b - c1.b) * t);

        ctx.shadowColor = `rgb(${r}, ${g}, ${b})`;
        ctx.shadowBlur = spec.glow * 0.75 * scaleFactor;
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        drawRoundedRect(ctx, x, y, cellW, cellH, cornerR);
        ctx.fill();
      } else if (row === peakRow && peakLevel > 0.05) {
        ctx.shadowColor = spec.secondaryColor;
        ctx.shadowBlur = spec.glow * 0.9 * scaleFactor;
        ctx.fillStyle = spec.secondaryColor;
        drawRoundedRect(ctx, x, y, cellW, cellH, cornerR);
        ctx.fill();
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        drawRoundedRect(ctx, x, y, cellW, cellH, cornerR);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawMirrorBarsStyle(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  frame: AudioFrameData,
  spec: SpectrumSettings,
  peaks: PeakTracker,
  dt: number,
  scaleFactor: number
): void {
  const isPortrait = height > width;
  const barCount = isPortrait ? 44 : 64;
  const totalWidth = width * (isPortrait ? 0.86 : 0.8) * spec.size;
  const maxHalfH = Math.min(width, height) * 0.25 * spec.height;
  const cx = (spec.positionX / 100) * width;
  const cy = (spec.positionY / 100) * height;
  const startX = cx - totalWidth / 2;

  const slotWidth = totalWidth / barCount;
  const barWidth = Math.max(2 * scaleFactor, slotWidth * 0.62);
  const gapOffset = (slotWidth - barWidth) / 2;

  const grad = ctx.createLinearGradient(0, cy - maxHalfH, 0, cy + maxHalfH);
  grad.addColorStop(0, spec.secondaryColor);
  grad.addColorStop(0.5, spec.primaryColor);
  grad.addColorStop(1, spec.secondaryColor);

  ctx.save();
  ctx.globalAlpha = spec.opacity;

  // Crisp luminous center horizon axis
  ctx.fillStyle = rgba(spec.secondaryColor, 0.32);
  ctx.fillRect(startX, cy - 0.75 * scaleFactor, totalWidth, Math.max(1, 1.5 * scaleFactor));

  const bandsLen = frame.bands.length;
  const halfBars = barCount / 2;

  for (let i = 0; i < barCount; i++) {
    // Symmetrical center-out bass-to-treble mirror
    const distFromCenter = Math.abs(i - (halfBars - 0.5)) / halfBars;
    const bandIdx = Math.min(bandsLen - 1, Math.floor(distFromCenter * (bandsLen * 0.85)));
    const raw = Math.min(1, frame.bands[bandIdx] * spec.sensitivity);
    const shaped = Math.pow(raw, 1.12);
    const peakVal = peaks.update(i, shaped, dt);

    const halfH = Math.max(2.5 * scaleFactor, shaped * maxHalfH);
    const x = startX + i * slotWidth + gapOffset;

    ctx.shadowColor = spec.primaryColor;
    ctx.shadowBlur = spec.glow * scaleFactor;
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, x, cy - halfH, barWidth, halfH * 2, barWidth * 0.45);
    ctx.fill();

    // Floating mirror peak caps (top & bottom)
    const capH = Math.max(2 * scaleFactor, 2.6 * scaleFactor);
    const capDist = Math.max(halfH + 4 * scaleFactor, peakVal * maxHalfH + 5 * scaleFactor);
    ctx.shadowBlur = spec.glow * 0.55 * scaleFactor;
    ctx.fillStyle = spec.secondaryColor;
    drawRoundedRect(ctx, x, cy - capDist - capH, barWidth, capH, capH * 0.5);
    ctx.fill();
    drawRoundedRect(ctx, x, cy + capDist, barWidth, capH, capH * 0.5);
    ctx.fill();
  }

  ctx.restore();
}

function drawOrbitalStyle(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  frame: AudioFrameData,
  spec: SpectrumSettings,
  scaleFactor: number,
  timeSec: number
): void {
  const minDim = Math.min(width, height);
  const cx = (spec.positionX / 100) * width;
  const cy = (spec.positionY / 100) * height;
  const baseR = minDim * 0.18 * spec.size;
  const bassPulse = frame.bass * 20 * spec.sensitivity * scaleFactor;
  const radius = baseR + bassPulse;
  const maxAmp = minDim * 0.16 * spec.height * spec.size;
  const points = 72;
  const bandsLen = frame.bands.length;

  ctx.save();
  ctx.globalAlpha = spec.opacity;

  // Ambient inner bass halo
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.45, cx, cy, radius + maxAmp * 1.15);
  halo.addColorStop(0, rgba(spec.primaryColor, 0.02));
  halo.addColorStop(0.55, rgba(spec.primaryColor, 0.12 + frame.bass * 0.16));
  halo.addColorStop(1, rgba(spec.primaryColor, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + maxAmp * 1.15, 0, Math.PI * 2);
  ctx.fill();

  const drawHarmonicLoop = (
    phaseSpeed: number,
    ampScale: number,
    stroke: string,
    lw: number,
    glowScale: number
  ) => {
    const rot = timeSec * phaseSpeed;
    const coords: [number, number][] = [];
    for (let i = 0; i < points; i++) {
      const mirror = i < points / 2 ? i : points - i;
      const bIdx = Math.min(bandsLen - 1, Math.floor((mirror / (points / 2)) * (bandsLen * 0.82)));
      const level = Math.min(1, frame.bands[bIdx] * spec.sensitivity);
      const r = radius + Math.pow(level, 1.1) * maxAmp * ampScale;
      const angle = (i / points) * Math.PI * 2 - Math.PI / 2 + rot;
      coords.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
    }

    ctx.shadowColor = spec.primaryColor;
    ctx.shadowBlur = spec.glow * glowScale * scaleFactor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let i = 0; i < points; i++) {
      const curr = coords[i];
      const next = coords[(i + 1) % points];
      const midX = (curr[0] + next[0]) * 0.5;
      const midY = (curr[1] + next[1]) * 0.5;
      if (i === 0) {
        const prev = coords[points - 1];
        ctx.moveTo((prev[0] + curr[0]) * 0.5, (prev[1] + curr[1]) * 0.5);
      }
      ctx.quadraticCurveTo(curr[0], curr[1], midX, midY);
    }
    ctx.closePath();
    ctx.stroke();
  };

  drawHarmonicLoop(-0.22, 0.72, rgba(spec.primaryColor, 0.45), 2.2 * scaleFactor, 0.6);
  drawHarmonicLoop(0.16, 1.0, spec.primaryColor, 3.2 * scaleFactor, 1.1);
  drawHarmonicLoop(0.16, 1.0, rgba(spec.secondaryColor, 0.9), 1.3 * scaleFactor, 0.3);

  // Orbiting bass energy nodes
  const nodeCount = 12;
  ctx.shadowColor = spec.secondaryColor;
  ctx.shadowBlur = spec.glow * 0.8 * scaleFactor;
  ctx.fillStyle = spec.secondaryColor;
  for (let i = 0; i < nodeCount; i++) {
    const bIdx = Math.min(bandsLen - 1, Math.floor((i / nodeCount) * (bandsLen * 0.6)));
    const level = Math.min(1, frame.bands[bIdx] * spec.sensitivity);
    const angle = (i / nodeCount) * Math.PI * 2 + timeSec * 0.35;
    const nodeR = radius + (0.28 + level * 0.95) * maxAmp;
    const dotSize = (2.2 + level * 3.2) * scaleFactor;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * nodeR, cy + Math.sin(angle) * nodeR, dotSize, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAmbientParticles(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  backdrop: BackdropSettings,
  frame: AudioFrameData,
  specColor: string,
  timeSec: number,
  scaleFactor: number
): void {
  if (!backdrop.particles) return;
  const count = Math.max(12, Math.min(PARTICLE_SEEDS.length, Math.round(backdrop.particleDensity)));
  const bassBoost = 1 + frame.bass * 1.45;

  ctx.save();
  for (let i = 0; i < count; i++) {
    const p = PARTICLE_SEEDS[i];
    const yNorm = 1 - ((p.y0 + timeSec * p.speedY * (1 + frame.energy * 0.55)) % 1);
    const xNorm =
      (p.x0 + Math.sin(timeSec * p.driftFreq + p.phase) * p.driftAmp + 1) % 1;
    const x = xNorm * width;
    const y = yNorm * height;
    const r = p.size * scaleFactor * (0.85 + frame.bass * 0.45);
    const alpha = Math.min(0.85, p.alpha * bassBoost);

    ctx.fillStyle = i % 3 === 0 ? rgba(specColor, alpha) : `rgba(244, 244, 245, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTextOverlay(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  overlay: TextOverlaySettings,
  scaleFactor: number
): void {
  if (!overlay.enabled) return;
  const title = overlay.title.trim();
  const subtitle = overlay.subtitle.trim();
  if (!title && !subtitle) return;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const titleSize = Math.round(36 * scaleFactor);
  const subSize = Math.round(18 * scaleFactor);
  const y =
    overlay.position === 'top'
      ? height * 0.13
      : overlay.position === 'center'
        ? height * 0.5
        : height * 0.87;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 16 * scaleFactor;
  ctx.shadowOffsetY = 2 * scaleFactor;

  if (title) {
    ctx.font = `600 ${titleSize}px "Outfit", system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(250, 250, 252, 0.96)';
    ctx.fillText(title, width * 0.5, subtitle ? y - subSize * 0.65 : y, width * 0.86);
  }

  if (subtitle) {
    ctx.font = `500 ${subSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(212, 212, 216, 0.86)';
    ctx.fillText(subtitle, width * 0.5, title ? y + titleSize * 0.55 : y, width * 0.82);
  }

  ctx.restore();
}

function wrapCanvasText(
  ctx: RenderCanvasContext,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawTimedLyrics(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  lyricLines: LyricLine[],
  lyrics: LyricsSettings,
  songTimeSec: number,
  scaleFactor: number
): void {
  if (!lyrics.enabled || lyricLines.length === 0) return;

  const active = getActiveLyricAt(lyricLines, songTimeSec, lyrics.timeOffset);
  if (!active || active.alpha <= 0.01) return;

  const fontSize = Math.round(lyrics.fontSize * scaleFactor);
  const lineHeight = Math.round(fontSize * 1.32);
  const maxTextWidth = width * 0.82;

  ctx.save();
  ctx.font = `600 ${fontSize}px "Outfit", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const wrapped = wrapCanvasText(ctx, active.current.text, maxTextWidth);
  if (wrapped.length === 0) {
    ctx.restore();
    return;
  }

  // Smooth subtle upward settle on lyric entry
  const slideProgress = Math.min(1, active.elapsed / 0.24);
  const slideOffset = (1 - easeOutCubic(slideProgress)) * 10 * scaleFactor;

  const fallbackYPercent =
    lyrics.position === 'top' ? 14 : lyrics.position === 'center' ? 50 : 86;
  const posYPercent =
    lyrics.position === 'custom' ||
    (typeof lyrics.positionY === 'number' && Number.isFinite(lyrics.positionY))
      ? Math.max(5, Math.min(95, lyrics.positionY ?? fallbackYPercent))
      : fallbackYPercent;
  const posXPercent =
    typeof lyrics.positionX === 'number' && Number.isFinite(lyrics.positionX)
      ? Math.max(5, Math.min(95, lyrics.positionX))
      : 50;

  const baseAnchorY = (posYPercent / 100) * height;
  const totalTextHeight = wrapped.length * lineHeight;
  const padX = Math.round(22 * scaleFactor);
  const padY = Math.round(12 * scaleFactor);
  const edgeMargin = Math.round(4 * scaleFactor);
  const verticalPad = lyrics.showBackdrop ? padY : 0;

  // Allow pushing lyrics all the way close to top/bottom edge without clipping out of frame
  const rawTopY = baseAnchorY - totalTextHeight * 0.5;
  const minTopY = edgeMargin + verticalPad;
  const maxTopY = Math.max(minTopY, height - totalTextHeight - verticalPad - edgeMargin);
  const clampedTopY = Math.max(minTopY, Math.min(maxTopY, rawTopY));
  const topY = clampedTopY + slideOffset * (posYPercent > 92 ? 0.35 : 1);

  let widest = 0;
  for (const line of wrapped) {
    const w = ctx.measureText(line).width;
    if (w > widest) widest = w;
  }

  const boxW = Math.min(width * 0.9, widest + padX * 2);
  const desiredAnchorX = (posXPercent / 100) * width;
  const halfSpan = lyrics.showBackdrop ? boxW * 0.5 : Math.min(maxTextWidth, widest) * 0.5;
  const minAnchorX = edgeMargin + halfSpan;
  const maxAnchorX = Math.max(minAnchorX, width - edgeMargin - halfSpan);
  const anchorX = Math.max(minAnchorX, Math.min(maxAnchorX, desiredAnchorX));

  ctx.globalAlpha = Math.max(0, Math.min(1, active.alpha));

  if (lyrics.showBackdrop) {
    const boxH = totalTextHeight + padY * 2;
    const boxX = anchorX - boxW * 0.5;
    const boxY = topY - padY;

    ctx.fillStyle = 'rgba(9, 9, 11, 0.62)';
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10 * scaleFactor);
    ctx.fill();
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 14 * scaleFactor;
  ctx.shadowOffsetY = 2 * scaleFactor;
  ctx.fillStyle = lyrics.color || '#F4F4F5';

  for (let i = 0; i < wrapped.length; i++) {
    const y = topY + i * lineHeight + lineHeight * 0.5;
    ctx.fillText(wrapped[i], anchorX, y, maxTextWidth);
  }

  ctx.restore();
}

/**
 * Deterministic master frame renderer shared identically between live 60fps preview
 * and offline frame-by-frame HD MP4 export (720p / 1080p, 16:9 / 9:16 / 1:1).
 */
export function renderVisualizerFrame(
  ctx: RenderCanvasContext,
  width: number,
  height: number,
  photos: HTMLImageElement[],
  slideshow: SlideshowRenderState,
  frame: AudioFrameData,
  spectrum: SpectrumSettings,
  backdrop: BackdropSettings,
  textOverlay: TextOverlaySettings,
  lyricLines: LyricLine[],
  lyricsSettings: LyricsSettings,
  peaks: PeakTracker,
  dt: number,
  timeSec: number,
  songTimeSec: number
): void {
  const scaleFactor = Math.min(width, height) / 720;

  drawBackdropWithTransitions(ctx, width, height, photos, backdrop, slideshow, scaleFactor);
  drawAmbientParticles(
    ctx,
    width,
    height,
    backdrop,
    frame,
    spectrum.primaryColor,
    timeSec,
    scaleFactor
  );

  if (spectrum.enabled) {
    switch (spectrum.style) {
      case 'bars':
        drawBarsStyle(ctx, width, height, frame, spectrum, peaks, dt, scaleFactor);
        break;
      case 'mirror-bars':
        drawMirrorBarsStyle(ctx, width, height, frame, spectrum, peaks, dt, scaleFactor);
        break;
      case 'circular':
        drawCircularStyle(ctx, width, height, frame, spectrum, peaks, dt, scaleFactor, timeSec);
        break;
      case 'orbital':
        drawOrbitalStyle(ctx, width, height, frame, spectrum, scaleFactor, timeSec);
        break;
      case 'waveform':
        drawWaveformStyle(ctx, width, height, frame, spectrum, scaleFactor);
        break;
      case 'equalizer':
        drawEqualizerStyle(ctx, width, height, frame, spectrum, peaks, dt, scaleFactor);
        break;
    }
  }

  drawTextOverlay(ctx, width, height, textOverlay, scaleFactor);
  drawTimedLyrics(ctx, width, height, lyricLines, lyricsSettings, songTimeSec, scaleFactor);
}
