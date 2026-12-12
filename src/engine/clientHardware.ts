import type { ClientHardwareInfo, EncoderMode } from '../types/visualizer';

const H264_PROBE_CODECS = [
  'avc1.4d002a', // Main Profile Level 4.2
  'avc1.64002a', // High Profile Level 4.2
  'avc1.42002a', // Baseline Profile Level 4.2
  'avc1.4d0028', // Main Profile Level 4.0
];

function detectClientGpu(): { renderer: string; vendor: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { renderer: 'Canvas 2D (WebGL tidak aktif)', vendor: 'Perangkat Lokal' };
    }

    let renderer = String(gl.getParameter(gl.RENDERER) || 'GPU Lokal');
    let vendor = String(gl.getParameter(gl.VENDOR) || '');

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugExt) {
      const unmaskedRenderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
      const unmaskedVendor = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL);
      if (typeof unmaskedRenderer === 'string' && unmaskedRenderer.trim()) {
        renderer = unmaskedRenderer.trim();
      }
      if (typeof unmaskedVendor === 'string' && unmaskedVendor.trim()) {
        vendor = unmaskedVendor.trim();
      }
    }

    // Release temporary WebGL context cleanly
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    // Clean up ANGLE wrapper string for readability while preserving real GPU model name
    const angleMatch = renderer.match(/ANGLE\s*\(([^,]+),\s*([^,(]+)/i);
    if (angleMatch) {
      const cleanModel = angleMatch[2].trim();
      if (cleanModel) renderer = cleanModel;
    }

    return { renderer, vendor };
  } catch {
    return { renderer: 'GPU Perangkat Lokal', vendor: '' };
  }
}

function detectClientPlatform(): string {
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  if (nav.userAgentData?.platform) {
    return nav.userAgentData.platform;
  }
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return navigator.platform || 'Desktop';
}

async function probeH264Support(
  hardwareAcceleration: HardwareAcceleration
): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  for (const codec of H264_PROBE_CODECS) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width: 1280,
        height: 720,
        bitrate: 5_000_000,
        framerate: 30,
        hardwareAcceleration,
        avc: { format: 'avc' },
      });
      if (res.supported) return true;
    } catch {
      // try next profile
    }
  }
  return false;
}

async function probeAacSupport(): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined') return false;
  try {
    const res = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: 48000,
      numberOfChannels: 2,
      bitrate: 256_000,
    });
    return Boolean(res.supported);
  } catch {
    return false;
  }
}

/**
 * Detects the user's local computer hardware directly in the browser (GPU, CPU threads, RAM,
 * WebCodecs GPU/CPU H.264 & AAC encoding capabilities) without contacting any server.
 */
export async function detectClientHardware(): Promise<ClientHardwareInfo> {
  const { renderer, vendor } = detectClientGpu();
  const cpuThreads = navigator.hardwareConcurrency || 4;
  const navWithMem = navigator as Navigator & { deviceMemory?: number };
  const deviceMemoryGb =
    typeof navWithMem.deviceMemory === 'number' && navWithMem.deviceMemory > 0
      ? navWithMem.deviceMemory
      : null;
  const platform = detectClientPlatform();
  const hasWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  const [supportsHardwareH264, supportsSoftwareH264, supportsAacEncoder] = await Promise.all([
    probeH264Support('prefer-hardware'),
    probeH264Support('prefer-software'),
    probeAacSupport(),
  ]);

  const recommendedMode: EncoderMode = supportsHardwareH264
    ? 'gpu'
    : supportsSoftwareH264
      ? 'cpu'
      : 'auto';

  return {
    gpuRenderer: renderer,
    gpuVendor: vendor,
    cpuThreads,
    deviceMemoryGb,
    platform,
    hasWebCodecs,
    supportsHardwareH264,
    supportsSoftwareH264,
    supportsAacEncoder,
    recommendedMode,
  };
}
