const hostSelector = '[data-photo-zoom]';
const zoom = 2.5;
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
  const active = () => host.hasAttribute('data-zoom-active');
  function draw() {
    const photo = host.querySelector('.service-record-slide.is-active img, :scope > img');
    lens.hidden = !active() || !photo?.naturalWidth;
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
    if (!active() || event.target.closest('button')) return;
    const box = host.getBoundingClientRect();
    const clamp = value => Math.min(1, Math.max(0, value));
    x = clamp((event.clientX - box.left) / box.width);
    y = clamp((event.clientY - box.top) / box.height);
    draw();
  }

  button.addEventListener('click', () => setActive(!active()));
  host.addEventListener('pointermove', point);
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
  if (host.matches('.service-record-viewport')) {
    new MutationObserver(() => {
      if (active() && host.classList.contains('is-adjusting')) setActive(false);
      else if (active()) draw();
    }).observe(host, { subtree:true, attributes:true, attributeFilter:['aria-hidden','class'] });
  }
}

function scan(node) {
  if (node.matches?.(hostSelector)) mount(node);
  node.querySelectorAll?.(hostSelector).forEach(mount);
}
scan(document);
new MutationObserver(records => {
  for (const record of records) record.addedNodes.forEach(scan);
}).observe(document.documentElement, { subtree:true, childList:true });
