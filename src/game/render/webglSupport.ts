export { isWebGLHardwareSupported } from '../perf';

export function isLowPowerWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) ||
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: true });
    if (!gl) return true;
    let isSoftware = false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(renderer)) {
        isSoftware = true;
      }
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoftware;
  } catch {
    return true;
  }
}
