// Query the driver off the main thread before starting the live scene.
const gl = new OffscreenCanvas(1,1).getContext('webgl2', {failIfMajorPerformanceCaveat:true,powerPreference:'low-power'});
const extension = gl?.getExtension('WEBGL_debug_renderer_info');
const renderer = gl ? String(gl.getParameter(extension?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)) : '';
self.postMessage(gl !== null && !/swiftshader|llvmpipe|software|softpipe|basic render/i.test(renderer));
gl?.getExtension('WEBGL_lose_context')?.loseContext();
