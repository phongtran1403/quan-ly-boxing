import { build, type Plugin } from 'vite';

const MODULE = 'virtual:apps-script';

/** Apps Script chỉ chạy được các hàm khai báo ở ngoài cùng, nên đặt hai cửa vào sau phần đóng gói. */
const ENTRY_POINTS = `
function caiDat() {
  SoBoxing.install();
}
function ghiVaoSheets() {
  SoBoxing.run();
}
`;

/** Đóng gói mã Apps Script thành một chuỗi để ứng dụng đưa cho người dùng chép. */
export function appsScript(): Plugin {
  return {
    name: 'so-boxing:apps-script',
    resolveId: (id) => (id === MODULE ? `\0${MODULE}` : undefined),
    async load(id) {
      if (id !== `\0${MODULE}`) return undefined;
      const output = await build({
        configFile: false,
        logLevel: 'warn',
        build: {
          write: false,
          minify: false,
          target: 'es2020',
          lib: { entry: 'apps-script/main.ts', name: 'SoBoxing', formats: ['iife'] },
        },
      });
      const [result] = Array.isArray(output) ? output : [output];
      const chunk = result && 'output' in result ? result.output[0] : undefined;
      if (!chunk) throw new Error('Không đóng gói được mã Apps Script.');
      return `export default ${JSON.stringify(chunk.code + ENTRY_POINTS)}`;
    },
  };
}
