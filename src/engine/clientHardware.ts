import type { ClientHardwareInfo, EncoderMode, GpuTier } from '../types/visualizer';

const H264_PROBE_CODECS = [
  'avc1.4d002a', // Main Profile Level 4.2
  'avc1.64002a', // High Profile Level 4.2
  'avc1.42002a', // Baseline Profile Level 4.2
  'avc1.4d0028', // Main Profile Level 4.0
];

interface GpuCandidate {
  renderer: string;
  vendor: string;
  tier: GpuTier;
}

const DISCRETE_GPU_REGEX =
  /\b(nvidia|geforce|gtx|rtx|quadro|tesla|titan|radeon\s*rx|radeon\s*pro|radeon\s*r[79]|firepro|arc\s*a\d|arc\s*b\d|rx\s*\d{3,4})/i;

const INTEGRATED_GPU_REGEX =
  /\b(radeon\s*\(tm\)\s*graphics|amd\s*radeon\s*graphics|radeon\s*vega|ryzen|intel.*(uhd|hd\s*graphics|iris|graphics)|apple\s*m\d|swiftshader|llvmpipe|microsoft\s*basic|angle.*warp)/i;

function classifyGpuTier(renderer: string, vendor: string): GpuTier {
  const combined = `${vendor} ${renderer}`.trim();
  if (!combined) return 'unknown';
  if (DISCRETE_GPU_REGEX.test(combined)) return 'dedicated';
  if (INTEGRATED_GPU_REGEX.test(combined)) return 'integrated';
  return 'unknown';
}

function cleanGpuLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Clean up ANGLE wrapper string while keeping exact hardware model name (e.g. NVIDIA GeForce GTX 1650)
  const angleMatch = trimmed.match(/ANGLE\s*\(([^,]+),\s*([^,(]+)/i);
  if (angleMatch) {
    const cleanModel = angleMatch[2].trim();
    if (cleanModel) return cleanModel;
  }
  return trimmed;
}

/**
 * Probes WebGPU with `powerPreference: 'high-performance'` so dual-GPU laptops
 * (e.g. Ryzen 5 4600H + NVIDIA GTX 1650) surface the dedicated discrete GPU adapter.
 */
async function probeWebGpuDedicated(): Promise<GpuCandidate | null> {
  try {
    type WebGpuAdapterInfo = {
      description?: string;
      device?: string;
      vendor?: string;
      architecture?: string;
    };
    type WebGpuAdapterLike = {
      info?: WebGpuAdapterInfo;
      requestAdapterInfo?: () => Promise<WebGpuAdapterInfo>;
    };
    const navGpu = (
      navigator as unknown as {
        gpu?: {
          requestAdapter?: (opts?: {
            powerPreference?: 'high-performance' | 'low-power';
          }) => Promise<WebGpuAdapterLike | null>;
        };
      }
    ).gpu;

    if (!navGpu?.requestAdapter) return null;

    const adapter = await navGpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;

    const info =
      adapter.info ?? (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : undefined);
    if (!info) return null;

    const rawName = (info.description || info.device || '').trim();
    const vendor = (info.vendor || '').trim();
    const label = cleanGpuLabel(rawName || `${vendor} ${info.architecture || ''}`.trim());
    if (!label) return null;

    return {
      renderer: label,
      vendor,
      tier: classifyGpuTier(label, vendor),
    };
  } catch {
    return null;
  }
}

/**
 * Probes WebGL2/WebGL explicitly with `powerPreference: 'high-performance'`
 * to request the discrete dedicated GPU instead of integrated processor graphics.
 */
function probeWebGlHighPerformance(): GpuCandidate | null {
  try {
    const canvas = document.createElement('canvas');
    const glOpts: WebGLContextAttributes = {
      powerPreference: 'high-performance',
      antialias: false,
      depth: false,
      stencil: false,
    };
    const gl =
      (canvas.getContext('webgl2', glOpts) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', glOpts) as WebGLRenderingContext | null);
    if (!gl) return null;

    let renderer = String(gl.getParameter(gl.RENDERER) || '');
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

    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const cleaned = cleanGpuLabel(renderer) || 'GPU Lokal';
    return {
      renderer: cleaned,
      vendor,
      tier: classifyGpuTier(cleaned, vendor),
    };
  } catch {
    return null;
  }
}

async function detectPreferredClientGpu(): Promise<GpuCandidate> {
  const [webGpu, webGl] = await Promise.all([
    probeWebGpuDedicated(),
    Promise.resolve(probeWebGlHighPerformance()),
  ]);

  // Strongly prioritize dedicated discrete GPU (e.g. NVIDIA GTX 1650 / RTX / Radeon RX)
  // over integrated CPU graphics (e.g. Ryzen Radeon Graphics / Intel UHD).
  if (webGpu?.tier === 'dedicated') return webGpu;
  if (webGl?.tier === 'dedicated') return webGl;
  if (webGl && webGl.renderer) return webGl;
  if (webGpu && webGpu.renderer) return webGpu;

  return {
    renderer: 'Canvas 2D (GPU Lokal)',
    vendor: 'Perangkat Lokal',
    tier: 'unknown',
  };
}

/**
 * Acquires a lightweight high-performance GPU hint session during local MP4 export so
 * switchable-graphics laptops (e.g. Ryzen + NVIDIA GTX/RTX) keep the dedicated GPU active.
 * Returns a cleanup callback to release resources immediately when export completes.
 */
export async function engageDedicatedGpuSession(): Promise<() => void> {
  const cleanups: (() => void)[] = [];

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const gl = canvas.getContext('webgl2', {
      powerPreference: 'high-performance',
      antialias: false,
      depth: false,
    }) as WebGL2RenderingContext | null;
    if (gl) {
      cleanups.push(() => {
        try {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // ignore
        }
      });
    }
  } catch {
    // ignore
  }

  try {
    const navGpu = (
      navigator as Navigator & {
        gpu?: {
          requestAdapter?: (opts?: { powerPreference?: 'high-performance' }) => Promise<{
            requestDevice?: () => Promise<{ destroy?: () => void }>;
          } | null>;
        };
      }
    ).gpu;
    if (navGpu?.requestAdapter) {
      const adapter = await navGpu.requestAdapter({ powerPreference: 'high-performance' });
      const device = adapter?.requestDevice ? await adapter.requestDevice() : null;
      if (device?.destroy) {
        cleanups.push(() => {
          try {
            device.destroy?.();
          } catch {
            // ignore
          }
        });
      }
    }
  } catch {
    // ignore
  }

  return () => {
    for (const fn of cleanups) fn();
  };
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
 * Detects the user's local computer hardware directly in the browser (prioritizing dedicated GPU,
 * CPU threads, RAM, and local WebCodecs GPU/CPU H.264 & AAC encoders) without contacting any server.
 */
export async function detectClientHardware(): Promise<ClientHardwareInfo> {
  const [gpu, supportsHardwareH264, supportsSoftwareH264, supportsAacEncoder] = await Promise.all([
    detectPreferredClientGpu(),
    probeH264Support('prefer-hardware'),
    probeH264Support('prefer-software'),
    probeAacSupport(),
  ]);

  const cpuThreads = navigator.hardwareConcurrency || 4;
  const navWithMem = navigator as Navigator & { deviceMemory?: number };
  const deviceMemoryGb =
    typeof navWithMem.deviceMemory === 'number' && navWithMem.deviceMemory > 0
      ? navWithMem.deviceMemory
      : null;
  const platform = detectClientPlatform();
  const hasWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  const recommendedMode: EncoderMode = supportsHardwareH264
    ? 'gpu'
    : supportsSoftwareH264
      ? 'cpu'
      : 'auto';

  return {
    gpuRenderer: gpu.renderer,
    gpuVendor: gpu.vendor,
    gpuTier: gpu.tier,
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

