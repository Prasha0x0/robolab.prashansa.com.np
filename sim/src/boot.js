import './style.css';
import './drive.css';

function graphicsMode() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) return 'unavailable';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const driver = String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software|softpipe|basic render/i.test(driver) ? 'software' : 'gpu';
}

function showFallback(detail) {
  document.body.dataset.room = 'unavailable';
  document.getElementById('startup').remove();
  if (detail) document.getElementById('room-fallback-detail').textContent = detail;
  document.getElementById('room-fallback').hidden = false;
  document.getElementById('room-fallback-title').focus();
}

const graphics = graphicsMode();
if (graphics === 'unavailable') showFallback();
else boot(graphics);

function boot(graphics) {
  document.body.dataset.graphics = graphics;
  if (graphics === 'software') {
    const preview = document.getElementById('enable-preview');
    document.getElementById('software-preview').hidden = false;
    preview.onchange = () => document.body.toggleAttribute('data-live-preview', preview.checked);
  }
  const select = document.getElementById('envSel');
  const status = document.getElementById('startup');
  const url = new URL(location.href);
  const requested = url.searchParams.get('environment');
  const environment = Array.from(select.options).some(o => o.value === requested) ? requested : 'track';
  localStorage.removeItem('rsw_users');
  sessionStorage.removeItem('rsw_user');
  sessionStorage.setItem('rsw_env', environment);
  select.value = environment;
  select.onchange = () => {
    url.searchParams.set('environment', select.value);
    location.assign(url);
  };

  async function start() {
    status.textContent = 'Loading ' + select.selectedOptions[0].text + '…';
    const room = environment === 'track' ? await import('./track.js') : environment === 'canteen' ? await import('./canteen.js') : await import('./apartment.js');
    status.textContent = 'Preparing surfaces and physics…';
    await room.roomReady;
    document.getElementById('bDrive').click();
    document.body.dataset.room = 'ready';
    status.remove();
  }

  const panels = document.getElementById('panels');
  panels.onclick = () => {
    const open = document.body.classList.toggle('panels-open');
    panels.setAttribute('aria-expanded', String(open));
  };

  const held = new Map();
  function release(id) {
    const code = held.get(id);
    if (code) window.dispatchEvent(new KeyboardEvent('keyup', {code}));
    held.delete(id);
  }
  for (const button of document.querySelectorAll('[data-key]')) {
    button.onpointerdown = event => {
      event.preventDefault();
      if (!document.getElementById('bDrive').classList.contains('on')) document.getElementById('bDrive').click();
      button.setPointerCapture(event.pointerId);
      held.set(event.pointerId, button.dataset.key);
      window.dispatchEvent(new KeyboardEvent('keydown', {code: button.dataset.key}));
    };
    button.onlostpointercapture = event => release(event.pointerId);
  }
  window.addEventListener('blur', () => { for (const id of held.keys()) release(id); });
  start().catch(error => {
    console.error(error);
    showFallback('The simulator could not finish loading. Try reloading, or use the range lab and recorded drives.');
  });
}
