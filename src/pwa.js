export function shouldShowInstallHint({ standalone, dismissed, canInstall, isiOS }) {
  return !standalone && !dismissed && (canInstall || isiOS);
}

export function setupInstallHint() {
  const hint = document.getElementById('install-hint');
  const install = document.getElementById('install-app');
  const message = document.getElementById('install-message');
  const key = 'my-kitchen:install-dismissed';
  const displayMode = matchMedia('(display-mode: standalone)');
  const agent = navigator.userAgent;
  const appleMobile = /iPhone|iPad|iPod/.test(agent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isiOS = appleMobile && /Version\/.*Safari\//.test(agent)
    && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(agent);
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(key) === 'yes';
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
  let promptEvent;

  function render() {
    const canInstall = Boolean(promptEvent);
    hint.hidden = !shouldShowInstallHint({
      standalone: navigator.standalone === true || displayMode.matches,
      dismissed,
      canInstall,
      isiOS,
    });
    install.hidden = !canInstall;
    message.textContent = canInstall ? 'Install My Kitchen' : 'Install Kitchen from Safari: Share → Add to Home Screen';
  }

  function dismiss() {
    dismissed = true;
    promptEvent = undefined;
    try {
      localStorage.setItem(key, 'yes');
    } catch {
      // Dismissal still lasts for this visit.
    }
    render();
  }

  document.getElementById('dismiss-install').addEventListener('click', dismiss);
  displayMode.addEventListener('change', render);
  window.addEventListener('appinstalled', dismiss);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    if (dismissed) return;
    promptEvent = event;
    render();
  });
  install.addEventListener('click', async () => {
    const event = promptEvent;
    if (!event) return;
    install.disabled = true;
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'accepted') dismiss();
    } catch (error) {
      console.error(error);
    } finally {
      if (promptEvent === event) promptEvent = undefined;
      install.disabled = false;
      render();
    }
  });
  render();
}

export async function setupWorkerUpdates(workers) {
  const notice = document.getElementById('worker-update');
  const refresh = document.getElementById('refresh-app');
  let dismissed;
  let refreshing = false;

  workers.addEventListener('controllerchange', () => {
    if (refreshing) location.reload();
    else notice.hidden = true;
  });

  const registration = await workers.register('./sw.js', { scope: './' });
  function showWaiting() {
    const waiting = registration.waiting;
    notice.hidden = !(workers.controller && waiting && waiting !== dismissed);
  }

  function watchInstalling() {
    registration.installing?.addEventListener('statechange', showWaiting);
  }

  document.getElementById('dismiss-update').addEventListener('click', () => {
    dismissed = registration.waiting;
    showWaiting();
  });
  refresh.addEventListener('click', () => {
    const waiting = registration.waiting;
    if (refreshing || !workers.controller || !waiting) return;
    refreshing = true;
    refresh.disabled = true;
    waiting.postMessage('SKIP_WAITING');
  });

  registration.addEventListener('updatefound', watchInstalling);
  watchInstalling();
  showWaiting();
}
