const selector = '[data-project-tabs]';

function select(root, name, focus = false) {
  for (const tab of root.querySelectorAll('[data-project-tab]')) {
    const active = tab.dataset.projectTab === name;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  }
  for (const panel of root.querySelectorAll('[data-project-pane]')) {
    panel.hidden = panel.dataset.projectPane !== name;
  }
  root.dispatchEvent(new CustomEvent('project-tab-change', {bubbles:true, detail:name}));
}

function mount(root) {
  const list = root.querySelector('[role="tablist"]');
  if (!list) return;
  const initial = list.querySelector('[aria-selected="true"]');
  select(root, initial.dataset.projectTab);
  list.hidden = false;
}

function scan(node) {
  if (node.matches?.(selector)) mount(node);
  node.querySelectorAll?.(selector).forEach(mount);
}

document.addEventListener('click', event => {
  const tab = event.target.closest('[data-project-tab]');
  if (tab) select(tab.closest(selector), tab.dataset.projectTab, true);
});

document.addEventListener('keydown', event => {
  const tab = event.target.closest('[data-project-tab]');
  const keys = ['ArrowLeft','ArrowRight','Home','End'];
  if (!tab || !keys.includes(event.key)) return;
  const tabs = [...tab.parentElement.querySelectorAll('[data-project-tab]')];
  const index = tabs.indexOf(tab);
  const direction = event.key === 'ArrowLeft' ? -1 : 1;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + direction + tabs.length) % tabs.length;
  event.preventDefault();
  select(tab.closest(selector), tabs[next].dataset.projectTab, true);
});

scan(document);
new MutationObserver(records => {
  for (const record of records) record.addedNodes.forEach(scan);
}).observe(document.documentElement, {subtree:true,childList:true});
