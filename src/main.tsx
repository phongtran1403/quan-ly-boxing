import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/alfa-slab-one/vietnamese-400.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import './styles/app.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { requestPersistentStorage } from './platform/files';
import { syncSession } from './sync/session';

const root = document.getElementById('root');
if (!root) throw new Error('Thiếu phần tử #root');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void requestPersistentStorage();
// Đồng bộ là phần thêm: lỗi mạng hay cấu hình không được chặn ứng dụng mở lên.
syncSession.open().catch((error: unknown) => console.error('Không mở được đồng bộ', error));
