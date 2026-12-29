import './style.css';
import './drive.css';

const select = document.getElementById('envSel');
const status = document.getElementById('startup');
const url = new URL(location.href);
const environment = url.searchParams.get('environment') === 'apartment' ? 'apartment' : 'track';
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
  const room = environment === 'track' ? await import('./track.js') : await import('./main.js');
  status.textContent = 'Preparing surfaces and physics…';
  await room.roomReady;
  document.getElementById('bDrive').click();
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
  status.replaceChildren('The 3D room needs WebGL. ', Object.assign(document.createElement('a'), {
    href: './verification.html', textContent: 'Open numerical verification',
  }));
});
