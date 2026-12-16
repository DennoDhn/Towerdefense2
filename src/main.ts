import './styles.css';
import { App } from './app';
import { registerSW } from 'virtual:pwa-register';

let app: App | null = null;

/**
 * Install/offline support: the service worker precaches everything. Updates are never
 * applied in the middle of a battle: a new version waits until the player is in the
 * menus and then offers a one-tap restart (the save lives in localStorage and survives).
 */
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    const bar = document.createElement('div');
    bar.className = 'update-bar';
    bar.innerHTML = '<span>Neue Version von Boltwerk verfügbar.</span>';
    const btn = document.createElement('button');
    btn.className = 'btn small';
    btn.textContent = 'Jetzt aktualisieren';
    btn.addEventListener('click', () => {
      app?.persist(true);
      updateSW(true);
    });
    const later = document.createElement('button');
    later.className = 'btn dark small';
    later.textContent = 'Später';
    later.addEventListener('click', () => bar.remove());
    bar.append(btn, later);
    const show = () => {
      const inBattle = !!app && !!app.game && !app.attract;
      if (inBattle) { setTimeout(show, 3000); return; }
      document.body.append(bar);
    };
    show();
  },
  onRegisteredSW(_url, reg) {
    // installed PWAs can stay open for days: look for updates every hour
    if (reg) setInterval(() => reg.update().catch(() => undefined), 60 * 60 * 1000);
  },
});

const start = () => {
  app = new App();
  (window as unknown as { boltwerk: App }).boltwerk = app;
};

// wait for fonts so canvas text uses them from the first frame
if (document.fonts?.ready) document.fonts.ready.then(start);
else start();
