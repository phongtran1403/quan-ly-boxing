import { test as base } from '@playwright/test';
import { preview } from 'vite';
import { AUTH_HOST, FIRESTORE_HOST } from '../emulator/emulator';
import { Phone } from './phone';

const PORT = 4174;
const PORTS = [PORT, ...[AUTH_HOST, FIRESTORE_HOST].map((host) => Number(host.split(':')[1]))];

export const APP_URL = `http://localhost:${PORT}/`;

/** Trang web của ứng dụng; tắt đi thì với điện thoại cũng như mất mạng. */
interface Site {
  start(): Promise<void>;
  stop(): Promise<void>;
}

type Step = (title: string, body: () => Promise<void>) => Promise<void>;

export const test = base.extend<{ step: Step }, { site: Site; phone: Phone }>({
  site: [
    async ({ playwright: _ }, use) => {
      const open = () =>
        preview({
          build: { outDir: 'dist-emulator' },
          preview: { host: '127.0.0.1', port: PORT, strictPort: true },
        });
      let server: Awaited<ReturnType<typeof open>> | null = await open();
      const stop = async () => {
        await server?.close();
        server = null;
      };
      await use({
        start: async () => void (server ??= await open()),
        stop,
      });
      await stop();
    },
    { scope: 'worker' },
  ],

  phone: [
    async ({ site: _ }, use, { project }) =>
      use(await Phone.connect(project.name === 'iPhone', PORTS)),
    { scope: 'worker', timeout: 30 * 60_000 },
  ],

  /** Mỗi bước xong, dù đạt hay không, đều chụp lại màn hình. */
  step: async ({ phone }, use, { title }) => {
    const code = title.split(' ')[0] ?? title;
    let count = 0;
    await use((name, body) =>
      base.step(name, async () => {
        count++;
        try {
          await body();
        } finally {
          await phone.photo(`${code}-${count}`);
        }
      }),
    );
  },
});
