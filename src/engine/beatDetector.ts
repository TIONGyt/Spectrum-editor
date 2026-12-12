import type { BackdropSettings } from '../types/visualizer';

export interface SlideshowRenderState {
  currentIndex: number;
  previousIndex: number;
  /** 0 = just switched (previous visible), 1 = transition finished (only current visible) */
  transitionProgress: number;
  /** Direction (+1 or -1) for slide transitions */
  direction: number;
  /** Smoothly decaying 0..1 bass-reactive zoom envelope */
  bassZoomEnvelope: number;
  /** Sharp decaying 0..1 flash pulse on beat/bass peaks */
  flashEnvelope: number;
  /** Normalized -1..1 deterministic camera shake offsets */
  shakeX: number;
  shakeY: number;
  shakeAngle: number;
  /** True on exact frame a bass beat triggered a photo change */
  beatTriggered: boolean;
}

/**
 * Deterministic Bass-Beat Detector & Multi-Photo Slideshow Transition Controller.
 * Shared identically between live 60fps preview and offline frame-by-frame MP4 export
 * so photo switches, bass zooms, shakes, and flashes match 1:1 in the exported video.
 */
export class PhotoSlideshowController {
  private currentIndex = 0;
  private previousIndex = 0;
  private transitionProgress = 1;
  private direction = 1;
  private timeSinceLastSwitch = 99;
  private rollingBassAvg = 0;
  private prevBass = 0;
  private bassZoomEnvelope = 0;
  private flashEnvelope = 0;
  private beatCount = 0;

  reset(initialIndex = 0): void {
    this.currentIndex = Math.max(0, initialIndex);
    this.previousIndex = this.currentIndex;
    this.transitionProgress = 1;
    this.direction = 1;
    this.timeSinceLastSwitch = 99;
    this.rollingBassAvg = 0;
    this.prevBass = 0;
    this.bassZoomEnvelope = 0;
    this.flashEnvelope = 0;
    this.beatCount = 0;
  }

  /**
   * Manually jumps to a photo with a smooth transition (e.g., when user clicks a photo thumbnail).
   */
  jumpTo(index: number, photoCount: number): void {
    if (photoCount <= 0) return;
    const safeIdx = ((index % photoCount) + photoCount) % photoCount;
    if (safeIdx === this.currentIndex) return;
    this.previousIndex = this.currentIndex;
    this.currentIndex = safeIdx;
    this.transitionProgress = 0;
    this.direction = 1;
    this.timeSinceLastSwitch = 0;
  }

  /**
   * Advances beat detection, transition progress, bass zoom envelope, flash, and camera shake by dt seconds.
   */
  step(
    bass: number,
    dt: number,
    timeSec: number,
    photoCount: number,
    settings: BackdropSettings,
    isActiveAudio: boolean
  ): SlideshowRenderState {
    const safeDt = Math.min(0.05, Math.max(0.004, dt));

    // Clamp indices if user deleted photos
    if (photoCount > 0) {
      if (this.currentIndex >= photoCount) this.currentIndex = 0;
      if (this.previousIndex >= photoCount) this.previousIndex = this.currentIndex;
    } else {
      this.currentIndex = 0;
      this.previousIndex = 0;
    }

    // Update rolling bass average (~0.45s exponential window)
    const avgAlpha = 1 - Math.exp(-safeDt / 0.45);
    this.rollingBassAvg = this.rollingBassAvg * (1 - avgAlpha) + bass * avgAlpha;

    // Smooth bass-zoom envelope: instant punchy attack, musical elastic release
    if (bass > this.bassZoomEnvelope) {
      const attackAlpha = 1 - Math.exp(-safeDt / 0.025);
      this.bassZoomEnvelope += (bass - this.bassZoomEnvelope) * attackAlpha;
    } else {
      const releaseAlpha = 1 - Math.exp(-safeDt / 0.16);
      this.bassZoomEnvelope += (bass - this.bassZoomEnvelope) * releaseAlpha;
    }

    // Beat onset detection: bass crosses threshold AND rises above rolling baseline
    this.timeSinceLastSwitch += safeDt;
    const bassDelta = bass - this.prevBass;
    const dynamicGate = Math.max(settings.beatThreshold, this.rollingBassAvg * 1.14);
    const isStrongOnset =
      isActiveAudio &&
      bass >= dynamicGate &&
      bass >= settings.beatThreshold &&
      (bassDelta > 0.015 || bass > settings.beatThreshold + 0.14);

    let beatTriggered = false;
    if (
      isStrongOnset &&
      this.timeSinceLastSwitch >= settings.minBeatInterval
    ) {
      beatTriggered = true;
      this.timeSinceLastSwitch = 0;
      this.beatCount++;
      this.flashEnvelope = Math.min(1, 0.72 + bass * 0.28);

      if (settings.autoSwitchOnBass && photoCount > 1) {
        this.previousIndex = this.currentIndex;
        this.currentIndex = (this.currentIndex + 1) % photoCount;
        this.transitionProgress = 0;
        this.direction = this.beatCount % 2 === 0 ? -1 : 1;
      }
    } else {
      // Smooth flash decay (~0.18s)
      this.flashEnvelope *= Math.exp(-safeDt / 0.14);
      // Also allow continuous subtle flash when bass is very high
      if (isActiveAudio && bass > settings.beatThreshold + 0.18) {
        this.flashEnvelope = Math.max(this.flashEnvelope, (bass - settings.beatThreshold) * 0.8);
      }
    }

    this.prevBass = bass;

    // Advance transition progress
    if (this.transitionProgress < 1) {
      const dur = Math.max(0.12, settings.transitionDuration);
      this.transitionProgress = Math.min(1, this.transitionProgress + safeDt / dur);
    }

    // Deterministic rhythmic camera shake driven by bass energy & beat flash
    const shakeDrive = isActiveAudio
      ? Math.max(0, bass - 0.28) * 1.15 + this.flashEnvelope * 0.55
      : 0;
    const clampedShake = Math.min(1, shakeDrive);
    const shakeX = Math.sin(timeSec * 39.7 + this.beatCount * 2.1) * clampedShake;
    const shakeY = Math.cos(timeSec * 47.3 + this.beatCount * 1.7) * clampedShake;
    const shakeAngle = Math.sin(timeSec * 29.1 + this.beatCount * 1.3) * clampedShake;

    return {
      currentIndex: this.currentIndex,
      previousIndex: this.previousIndex,
      transitionProgress: this.transitionProgress,
      direction: this.direction,
      bassZoomEnvelope: this.bassZoomEnvelope,
      flashEnvelope: this.flashEnvelope,
      shakeX,
      shakeY,
      shakeAngle,
      beatTriggered,
    };
  }
}
