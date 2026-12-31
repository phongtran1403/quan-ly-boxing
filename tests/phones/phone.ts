import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keyboardIn, type Keyboard } from './keyboard';
import { pick, readScreen, type Shown } from './screen';
import { call } from './webdriver';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * `IOS=26.2` để chọn bản iOS khác. `WDA` là đường dẫn tới công cụ điều khiển dựng sẵn; không có
 * thì Appium tự dựng, lần đầu mất vài phút.
 */
export const { IOS = '26.5', WDA } = process.env;

// Không khai ứng dụng nào: khai Safari thì lúc iOS tự đóng Safari chạy nền, mọi lệnh sau đều lỗi.
const IPHONE = {
  platformName: 'iOS',
  'appium:automationName': 'XCUITest',
  'appium:deviceName': 'iPhone 17',
  'appium:platformVersion': IOS,
  'appium:language': 'vi',
  'appium:locale': 'vi_VN',
  'appium:reduceMotion': true,
  'appium:simulatorStartupTimeout': 600_000,
  'appium:wdaLaunchTimeout': 300_000,
  'appium:wdaConnectionTimeout': 300_000,
  ...(WDA && { 'appium:usePreinstalledWDA': true, 'appium:prebuiltWDAPath': WDA }),
};
const ANDROID = {
  platformName: 'Android',
  'appium:automationName': 'UiAutomator2',
  'appium:language': 'vi',
  'appium:locale': 'VN',
  'appium:adbExecTimeout': 240_000,
  'appium:uiautomator2ServerInstallTimeout': 240_000,
  'appium:uiautomator2ServerLaunchTimeout': 240_000,
};

const SAFARI = 'com.apple.mobilesafari';
const CHROME = 'com.android.chrome';
/** iPhone chạy mọi ứng dụng web ngoài màn hình chính dưới tên này. */
const IPHONE_WEB_APP = 'com.apple.webapp';
const APP_NAME = 'Sổ Boxing';
/** Phiên điều khiển đang mở. Mở phiên mới trên iPhone ảo mất vài phút nên các case dùng chung. */
const SESSION_FILE = join(tmpdir(), 'so-boxing-phien-appium.txt');

type Find = (screen: Shown[]) => Shown | undefined;

function adb(...command: string[]): string {
  return execFileSync('adb', command).toString();
}

/**
 * Điện thoại ảo chạy hệ điều hành thật: iPhone trên Xcode, Android trên máy ảo của Google.
 * Mọi thao tác đi qua ngón tay, bàn phím và những gì đang hiện, như người dùng thật.
 */
export class Phone {
  private constructor(
    readonly isIPhone: boolean,
    private readonly session: string,
    private readonly size: { width: number; height: number },
  ) {}

  static async connect(isIPhone: boolean, ports: readonly number[]): Promise<Phone> {
    const open = existsSync(SESSION_FILE) && readFileSync(SESSION_FILE, 'utf8');
    const size =
      open && (await call<Phone['size']>('GET', `${open}/window/rect`).catch(() => undefined));
    if (size) return new Phone(isIPhone, open, size);

    if (!isIPhone) {
      // Bỏ qua những lời chào và câu hỏi của Chrome trong lần mở đầu tiên.
      const flags = 'chrome --disable-fre --no-first-run --no-default-browser-check';
      adb('shell', `echo '${flags}' > /data/local/tmp/chrome-command-line`);
      adb('shell', `am set-debug-app --persistent ${CHROME}`);
      adb('shell', `pm grant ${CHROME} android.permission.POST_NOTIFICATIONS`);
      // Cho máy ảo thấy các máy chủ đang chạy ở đây.
      for (const port of ports) adb('reverse', `tcp:${port}`, `tcp:${port}`);
    }
    const start = () =>
      call<{ sessionId: string }>('POST', '/session', {
        capabilities: {
          alwaysMatch: {
            ...(isIPhone ? IPHONE : ANDROID),
            'appium:noReset': true,
            'appium:newCommandTimeout': 900,
          },
        },
      });
    // Máy vừa bật lên có lúc chưa nhận công cụ điều khiển vừa cài, đợi một chút là được.
    const { sessionId } = await start().catch(() => wait(10_000).then(start));
    const session = `/session/${sessionId}`;
    // Nút chưa hiện thì Appium tự đợi. Bảng Chia sẻ của iPhone ảo có lúc trắng hơn nửa phút.
    await call('POST', `${session}/timeouts`, { implicit: 150_000 });
    // Hai thuộc tính này không dùng tới, mà tính chúng thì mỗi lần đọc màn hình mất cả chục giây.
    if (isIPhone)
      await call('POST', `${session}/appium/settings`, {
        settings: { pageSourceExcludedAttributes: 'visible,accessible' },
      });
    writeFileSync(SESSION_FILE, session);
    return new Phone(isIPhone, session, await call('GET', `${session}/window/rect`));
  }

  private mobile<T = unknown>(name: string, args: object = {}): Promise<T> {
    const body = { script: `mobile: ${name}`, args: [args] };
    return call<T>('POST', `${this.session}/execute/sync`, body);
  }

  // ---------- Nhìn ----------

  /** Cây giao diện của Appium. Đúng lúc đổi ứng dụng thì có khi phải đọc lại. */
  private async source(): Promise<string> {
    const read = () => call<string>('GET', `${this.session}/source`);
    return read().catch(() => wait(2000).then(read));
  }

  /** Mọi thứ đang hiện, kể cả của trình duyệt và của hệ điều hành. */
  async look(): Promise<Shown[]> {
    return readScreen(await this.source());
  }

  /** Đợi tới khi màn hình đúng như mong đợi, rồi trả về thứ tìm được. */
  async until<T>(
    what: string,
    find: (screen: Shown[]) => T | undefined,
    seconds = this.isIPhone ? 60 : 25,
  ): Promise<T> {
    const deadline = Date.now() + seconds * 1000;
    for (let looks = 1; ; looks++) {
      const screen = await this.look();
      const found = find(screen);
      if (found) return found;
      // Máy ảo chậm có khi nhìn một lần đã hết giờ.
      if (looks >= 3 && Date.now() > deadline) {
        const labels = screen.map(({ label, value }) => label || value).filter(Boolean);
        throw new Error(`Không thấy ${what}. Đang hiện: ${[...new Set(labels)].join(' | ')}`);
      }
      await wait(500);
    }
  }

  see(text: string, seconds?: number): Promise<Shown> {
    return this.until(`"${text}"`, (screen) => pick(screen, text), seconds);
  }

  async isShowing(text: string): Promise<boolean> {
    return pick(await this.look(), text) !== undefined;
  }

  valueOf(field: string): Promise<string> {
    return this.until(`ô "${field}"`, (screen) => pick(screen, field, 'field')).then(
      ({ value }) => value,
    );
  }

  /** Phần màn hình không bị đồng hồ, tai thỏ ở trên và thanh vuốt ở dưới che. */
  async safeArea(): Promise<{ top: number; bottom: number }> {
    if (this.isIPhone) {
      const info = await this.mobile<{ statusBarSize: { height: number } }>('deviceScreenInfo');
      return { top: info.statusBarSize.height, bottom: this.size.height - 34 };
    }
    const bars = await this.mobile<{
      statusBar: { height: number };
      navigationBar: { y: number };
    }>('getSystemBars');
    return { top: bars.statusBar.height, bottom: bars.navigationBar.y };
  }

  /** Bấm vào ô nhập rồi cho biết bàn phím loại nào mở ra. */
  async openKeyboard(field: string): Promise<Keyboard> {
    await this.tap(field, 'field');
    const kind = await this.keyboard();
    // Khép lại để lần thử sau bàn phím mở ra từ đầu.
    if (kind === 'chưa mở') await this.hideKeyboard();
    return kind;
  }

  private async keyboard(): Promise<Keyboard> {
    if (this.isIPhone) {
      // Đợi bàn phím trượt lên hết.
      await wait(2000);
      return keyboardIn(await this.screenshot());
    }
    const state = adb('shell', 'dumpsys input_method');
    if (!/mInputShown=true/.test(state)) return 'chưa mở';
    const type = Number(/inputType=(0x[\da-f]+)/.exec(state)?.[1]);
    if ([2, 3].includes(type & 0xf)) return 'số';
    return [0x20, 0xd0].includes(type & 0xff0) ? 'email' : 'chữ';
  }

  private async screenshot(): Promise<Buffer> {
    return Buffer.from(await call<string>('GET', `${this.session}/screenshot`), 'base64');
  }

  async photo(name: string): Promise<void> {
    // Máy ảo vẽ chậm hơn cây giao diện một chút.
    await wait(1000);
    const file = `ket-qua/anh/${name}`;
    mkdirSync('ket-qua/anh', { recursive: true });
    writeFileSync(`${file}.png`, await this.screenshot());
    writeFileSync(`${file}.xml`, await this.source());
  }

  // ---------- Chạm ----------

  private async finger(...path: [x: number, y: number][]): Promise<void> {
    const [start = [0, 0], ...rest] = path;
    const move = ([x, y]: [number, number], duration: number) => ({
      ...{ type: 'pointerMove', origin: 'viewport', duration },
      x: Math.round(x),
      y: Math.round(y),
    });
    await call('POST', `${this.session}/actions`, {
      actions: [
        {
          ...{ type: 'pointer', id: 'ngon-tay', parameters: { pointerType: 'touch' } },
          actions: [
            move(start, 0),
            { type: 'pointerDown', button: 0 },
            { type: 'pause', duration: 80 },
            ...rest.flatMap((point) => [move(point, 500), { type: 'pause', duration: 200 }]),
            { type: 'pointerUp', button: 0 },
          ],
        },
      ],
    });
    await wait(600);
  }

  /** Đợi thứ cần bấm hiện ra và đứng yên rồi mới bấm, vì trang mới, hộp hỏi đều trượt vào. */
  async press(what: string, find: Find): Promise<Shown> {
    let last: Shown | undefined;
    const item = await this.until(what, (screen) => {
      const now = find(screen);
      const isStill = now && now.left === last?.left && now.top === last.top;
      last = now;
      return isStill ? now : undefined;
    });
    await this.finger([item.left + item.width / 2, item.top + item.height / 2]);
    return item;
  }

  /**
   * Bấm nút của chính iPhone. Trong bảng Chia sẻ, vị trí đọc được tính từ góc của bảng chứ không
   * từ góc màn hình, nên phải nhờ Xcode bấm hộ.
   */
  async pressSystem(query: string): Promise<void> {
    await call('POST', `${await this.element(query)}/click`, {});
    await wait(600);
  }

  /** Tìm trên iPhone theo cú pháp "class chain" của Appium. */
  private async element(query: string): Promise<string> {
    const found = await call<Record<string, string>>('POST', `${this.session}/element`, {
      using: '-ios class chain',
      value: query,
    }).catch(async () => {
      const labels = (await this.look()).map((item) => item.label).filter(Boolean);
      throw new Error(`Không thấy ${query}. Đang hiện: ${[...new Set(labels)].join(' | ')}`);
    });
    return `${this.session}/element/${Object.values(found)[0]}`;
  }

  /** Bấm vào một dòng chữ, một nút hay một ô trong ứng dụng, cuộn xuống tìm nếu chưa thấy. */
  async tap(text: string, kind?: Shown['kind']): Promise<void> {
    const middle = this.size.width / 2;
    let floor = this.size.height;
    const find: Find = (screen) => {
      // Thanh thẻ của ứng dụng, thanh địa chỉ của Safari nằm đè lên phần cuối trang.
      const bars = screen.filter(
        (item) => this.isTab(item, 'Học viên') || item.id === 'TabBarItemTitle',
      );
      floor = Math.min(this.size.height, ...bars.map((bar) => bar.top));
      const item = pick(screen, text, kind);
      return item && item.top + item.height / 2 < floor ? item : undefined;
    };
    let found = await this.until(text, find, 6).catch(() => undefined);
    for (let i = 0; i < 5 && !found; i++) {
      await this.finger([middle, floor * 0.7], [middle, floor * 0.3]);
      found = find(await this.look());
    }
    await this.press(`"${text}"`, find);
  }

  private isTab({ label, top }: Shown, name: string): boolean {
    return label === name && top > this.size.height * 0.8;
  }

  /** Đổi màn hình bằng thanh thẻ dưới cùng. */
  async openTab(name: string): Promise<void> {
    await this.press(`thẻ ${name}`, (screen) => screen.find((item) => this.isTab(item, name)));
    // Đợi trang mới hiện hẳn, kẻo bước sau bấm theo chỗ của trang cũ.
    await this.until(`trang ${name}`, (screen) =>
      screen.find(({ label, top }) => label === name && top < this.size.height * 0.2),
    );
  }

  /** Gõ bằng bàn phím của máy vào ô có nhãn này. */
  async type(field: string, text: string): Promise<void> {
    await this.tap(field, 'field');
    if (this.isIPhone) {
      const input = await this.element(
        `**/XCUIElementTypeAny[\`label == "${field}" AND type ENDSWITH "TextField"\`]`,
      );
      await call('POST', `${input}/value`, { text });
    } else if (/^[\w@.-]+$/.test(text)) adb('shell', 'input', 'text', text);
    else {
      const path = `${this.session}/element`;
      const input = await call<Record<string, string>>('GET', `${path}/active`);
      await call('POST', `${path}/${Object.values(input)[0]}/value`, { text });
    }
    await this.hideKeyboard();
  }

  private async hideKeyboard(): Promise<void> {
    // Trên iPhone thì bấm vào lề trái của trang, chỗ không có nút hay ô nào.
    if (this.isIPhone) await this.finger([8, this.size.height * 0.35]);
    else await this.mobile('hideKeyboard').catch(() => undefined);
    await wait(700);
  }

  // ---------- Trình duyệt và màn hình chính ----------

  async openInBrowser(url: string): Promise<void> {
    if (this.isIPhone) await this.mobile('deepLink', { url, bundleId: SAFARI });
    else adb('shell', `am start -a android.intent.action.VIEW -d '${url}' ${CHROME}`);
  }

  async goHome(): Promise<void> {
    if (this.isIPhone) await this.mobile('pressButton', { name: 'home' });
    else await this.mobile('pressKey', { keycode: 3 });
    await wait(1500);
  }

  /** Lật các trang của màn hình chính tới khi thấy biểu tượng của ứng dụng. */
  async findIcon(seconds = 30): Promise<void> {
    const [y, left, right] = [this.size.height / 2, this.size.width * 0.1, this.size.width * 0.9];
    const deadline = Date.now() + seconds * 1000;
    do {
      await this.goHome();
      for (let page = 0; page < 3; page++) {
        if (await this.isShowing(APP_NAME)) return;
        await this.finger([right, y], [left, y]);
      }
    } while (Date.now() < deadline);
    throw new Error('Không thấy biểu tượng Sổ Boxing ngoài màn hình chính');
  }

  /** Tắt hẳn ứng dụng rồi mở lại từ màn hình chính. */
  async restartApp(): Promise<void> {
    if (this.isIPhone) await this.mobile('terminateApp', { bundleId: IPHONE_WEB_APP });
    else adb('shell', `am force-stop ${CHROME}`);
    await this.findIcon();
    await this.press('biểu tượng Sổ Boxing', (screen) => pick(screen, APP_NAME));
    // Đọc màn hình đúng lúc ứng dụng đang mở lên thì có khi cả hai cùng đứng đợi vài phút.
    if (this.isIPhone) await wait(5000);
  }
}
