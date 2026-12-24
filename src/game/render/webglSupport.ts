/**
 * Detección obligatoria de GPU real (descarta SwiftShader / llvmpipe / renderizadores por software).
 */
export function isWebGLHardwareSupported(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) ||
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(renderer)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
