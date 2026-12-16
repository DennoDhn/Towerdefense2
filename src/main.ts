import './styles.css';
import { App } from './app';
import { registerSW } from 'virtual:pwa-register';

// Install-/offline support: the service worker precaches everything.
registerSW({ immediate: true });

const start = () => {
  const app = new App();
  (window as unknown as { boltwerk: App }).boltwerk = app;
};

// wait for fonts so canvas text uses them from the first frame
if (document.fonts?.ready) document.fonts.ready.then(start);
else start();
