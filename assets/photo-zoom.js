const hostSelector = '[data-photo-zoom]';
const zoom = 2.5;
const photoIn = host => host.querySelector('.service-record-slide.is-active img, :scope > img');
const mounted = new WeakSet();

function mount(host) {
  if (mounted.has(host)) return;
  mounted.add(host);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'photo-zoom-toggle';
  button.textContent = 'Zoom';
  button.setAttribute('aria-label', 'Lupa da foto');
  button.setAttribute('aria-pressed', 'false');
  button.title = 'Use o ponteiro ou as setas para mover a lupa. Esc para fechar.';
  const lens = document.createElement('span');
  lens.className = 'photo-zoom-lens';
  lens.setAttribute('aria-hidden', 'true');
  lens.hidden = true;
  host.append(button, lens);

  let x = .5;
  let y = .5;
  let hovered = false;
  const active = () => host.hasAttribute('data-zoom-active');
  function draw() {
    const photo = photoIn(host);
    lens.hidden = !(active() || hovered) || !photo?.naturalWidth;
    if (lens.hidden) return;
    const box = photo.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    const size = lens.offsetWidth;
    const scale = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
    const width = photo.naturalWidth * scale;
    const height = photo.naturalHeight * scale;
    const [left, top] = getComputedStyle(photo).objectPosition.split(' ').map(value => parseFloat(value) / 100);
    const sampleX = x * box.width + (width - box.width) * left;
    const sampleY = y * box.height + (height - box.height) * top;
    const lensX = Math.max(0, Math.min(frame.width - size, box.left - frame.left + x * box.width - size / 2));
    const lensY = Math.max(0, Math.min(frame.height - size, box.top - frame.top + y * box.height - size / 2));
    lens.style.left = `${lensX}px`;
    lens.style.top = `${lensY}px`;
    lens.style.backgroundImage = `url(${JSON.stringify(photo.currentSrc || photo.src)})`;
    lens.style.backgroundSize = `${width * zoom}px ${height * zoom}px`;
    lens.style.backgroundPosition = `${size / 2 - sampleX * zoom}px ${size / 2 - sampleY * zoom}px`;
  }

  function setActive(enabled) {
    host.toggleAttribute('data-zoom-active', enabled);
    button.setAttribute('aria-pressed', String(enabled));
    if (enabled) { x = .5; y = .5; }
    draw();
  }
  function point(event) {
    if (event.pointerType==='mouse') hovered = !event.target.closest('button');
    if (!(active() || hovered) || event.target.closest('button')) { draw(); return; }
    const box = host.getBoundingClientRect();
    const clamp = value => Math.min(1, Math.max(0, value));
    x = clamp((event.clientX - box.left) / box.width);
    y = clamp((event.clientY - box.top) / box.height);
    draw();
  }

  button.addEventListener('click', () => setActive(!active()));
  host.addEventListener('pointerenter', point);
  host.addEventListener('pointermove', point);
  host.addEventListener('pointerleave',()=>{
    hovered=false;
    draw();
  });
  host.addEventListener('pointerdown', event => {
    if (active() && event.pointerType !== 'mouse' && !event.target.closest('button')) {
      host.setPointerCapture(event.pointerId);
      point(event);
    }
  });
  host.addEventListener('keydown', event => {
    if (!active() || ![host, button].includes(event.target)) return;
    const movement = { ArrowLeft: [-.08, 0], ArrowRight: [.08, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] };
    if (event.key === 'Escape') setActive(false);
    else if (Object.hasOwn(movement, event.key)) {
      const [dx, dy] = movement[event.key];
      x = Math.min(1, Math.max(0, x + dx));
      y = Math.min(1, Math.max(0, y + dy));
      draw();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });
  host.addEventListener('load', draw, true);
  host.addEventListener('error', draw, true);
  if (host.matches('[data-gallery-carousel]')) {
    new MutationObserver(() => {
      if (host.classList.contains('is-adjusting')) {
        hovered = false;
        setActive(false);
      } else draw();
    }).observe(host, {subtree:true,attributes:true,attributeFilter:['class','aria-hidden']});
  }
}

function scan(node) {
  if (node.matches?.(hostSelector)) mount(node);
  node.querySelectorAll?.(hostSelector).forEach(mount);
  if (node.matches?.(galleryHostSelector)) mountGalleryTrigger(node);
  node.querySelectorAll?.(galleryHostSelector).forEach(mountGalleryTrigger);
}

const galleryHostSelector = '[data-gallery-photo], [data-gallery-carousel]';
const galleryTriggers = new WeakSet();
const viewer = document.createElement('dialog');
viewer.className = 'project-photo-viewer';
viewer.setAttribute('aria-label', 'Galeria de fotos');
viewer.innerHTML = `
  <header class="project-photo-viewer-header">
    <output aria-live="polite"></output>
    <button type="button" data-photo-close>Fechar <span aria-hidden="true">×</span></button>
  </header>
  <div class="project-photo-viewer-stage">
    <button type="button" data-photo-prev aria-label="Foto anterior">‹</button>
    <div class="project-photo-viewer-frame"><img alt=""></div>
    <button type="button" data-photo-next aria-label="Próxima foto">›</button>
  </div>
  <footer class="project-photo-viewer-caption"></footer>`;
const viewerPhoto = viewer.querySelector('img');
const viewerCount = viewer.querySelector('output');
const caption = viewer.querySelector('footer');
const previous = viewer.querySelector('[data-photo-prev]');
const next = viewer.querySelector('[data-photo-next]');
const closeButton = viewer.querySelector('[data-photo-close]');
let trigger;
let photos = [];
let index = 0;
let enteredFullscreen = false;

function showPhoto(position) {
  index = (position + photos.length) % photos.length;
  const photo = photos[index];
  viewerPhoto.src = photo.src;
  viewerPhoto.alt = photo.alt;
  viewerCount.value = `${index+1} / ${photos.length}`;
  caption.textContent = photo.alt;
  previous.disabled = next.disabled = photos.length < 2;
}

async function openGallery(host, button) {
  const current = photoIn(host);
  if (!current?.getAttribute('src')) return;
  const pane = host.closest('[data-project-pane]');
  const root = host.closest('[data-project-tabs]');
  const hosts = [...root.querySelectorAll(galleryHostSelector)].filter(item =>
    item.closest('[data-project-pane]')?.dataset.projectPane === pane.dataset.projectPane);
  const sources = [...new Set(hosts.flatMap(item => item.matches('[data-gallery-carousel]')
    ? [...item.querySelectorAll('.service-record-slide > img')]
    : [photoIn(item)]))].filter(image => image?.getAttribute('src'));
  const sourceOf = image => image.currentSrc || image.src;
  const unique = new Map();
  for (const image of sources) {
    const src = sourceOf(image);
    if (!unique.has(src)) unique.set(src, {src, alt:image.alt});
  }
  photos = [...unique.values()];
  trigger = button;
  showPhoto(photos.findIndex(photo => photo.src === sourceOf(current)));
  if (!document.fullscreenElement && document.fullscreenEnabled) {
    try {
      await document.documentElement.requestFullscreen();
      enteredFullscreen = document.fullscreenElement===document.documentElement;
    } catch {}
  }
  if (!viewer.open) viewer.showModal();
  closeButton.focus();
}

function mountGalleryTrigger(host) {
  if (galleryTriggers.has(host)) return;
  galleryTriggers.add(host);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'project-photo-open';
  button.setAttribute('aria-label','Abrir foto em tela cheia');
  button.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg>';
  button.addEventListener('click',()=>openGallery(host,button));
  host.append(button);
}

previous.addEventListener('click',()=>showPhoto(index-1));
next.addEventListener('click',()=>showPhoto(index+1));
closeButton.addEventListener('click',()=>viewer.close());
viewer.addEventListener('keydown',event=>{
  if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
  event.preventDefault();
  showPhoto(index+(event.key==='ArrowLeft'?-1:1));
});
let swipe;
const stage = viewer.querySelector('.project-photo-viewer-frame');
stage.addEventListener('pointerdown',event=>{
  if (event.pointerType==='touch') swipe=event.clientX;
});
stage.addEventListener('pointerup',event=>{
  if (event.pointerType==='touch' && swipe!==undefined && Math.abs(event.clientX-swipe)>45) {
    showPhoto(index+(event.clientX<swipe?1:-1));
  }
  swipe=undefined;
});
stage.addEventListener('pointercancel',()=>{swipe=undefined;});
document.addEventListener('fullscreenchange',()=>{
  if (enteredFullscreen && !document.fullscreenElement) {
    enteredFullscreen=false;
    if (viewer.open) viewer.close();
  }
});
viewer.addEventListener('close',()=>{
  if (enteredFullscreen && document.fullscreenElement===document.documentElement) document.exitFullscreen().catch(()=>{});
  enteredFullscreen=false;
  trigger?.focus();
  viewerPhoto.removeAttribute('src');
  photos=[];
});
document.body.append(viewer);

scan(document);
new MutationObserver(records => {
  for (const record of records) record.addedNodes.forEach(scan);
}).observe(document.documentElement, { subtree:true, childList:true });
