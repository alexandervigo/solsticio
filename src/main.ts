/// <reference types="vite/client" />
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/eb-garamond/600.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/controls.css';
import './styles/title.css';
import './styles/hub.css';
import './styles/hud.css';
import './styles/overlays.css';
import './styles/cinematics.css';
import './styles/mobile.css';
import { mountApp } from './ui/app';

const root = document.getElementById('app');
let cleanup: (() => void) | undefined;
if (root) {
  cleanup = mountApp(root);
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    cleanup?.();
  });
}
