/** Một thứ đang hiện trên màn hình, đọc theo cách trình đọc màn hình của điện thoại đọc. */
export interface Shown {
  /** Tên kỹ thuật, dùng cho nút của trình duyệt không có chữ. */
  id: string;
  label: string;
  /** Chữ đang có trong ô nhập. */
  value: string;
  kind: 'field' | 'button' | 'text';
  isOn: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
}

type Attributes = Partial<Record<string, string>>;

const ENTITIES: Attributes = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (text: string) =>
  text.replace(/&(#?)(\w+);/g, (all, hash: string, code: string) =>
    hash
      ? String.fromCodePoint(Number(code.startsWith('x') ? `0${code}` : code))
      : (ENTITIES[code] ?? all),
  );

function fromIPhone(type: string, item: Attributes): Shown {
  return {
    id: item.name ?? '',
    label: item.label ?? '',
    value: item.value ?? '',
    kind: /Text(Field|View)$|SearchField$/.test(type)
      ? 'field'
      : /(Button|Link|Switch|CheckBox)$/.test(type)
        ? 'button'
        : 'text',
    isOn: item.value === '1',
    left: Number(item.x),
    top: Number(item.y),
    width: Number(item.width),
    height: Number(item.height),
  };
}

function fromAndroid(type: string, item: Attributes): Shown {
  const [left = 0, top = 0, right = 0, bottom = 0] = (item.bounds?.match(/\d+/g) ?? []).map(Number);
  const isField = type.endsWith('EditText');
  return {
    id: item['resource-id'] ?? '',
    label: (isField ? item.hint : item.text || item['content-desc']) ?? '',
    value: isField ? (item.text ?? '') : '',
    kind: isField ? 'field' : item.clickable === 'true' ? 'button' : 'text',
    isOn: item.checked === 'true',
    left,
    top,
    width: right - left,
    height: bottom - top,
  };
}

/** Đọc cây giao diện mà Appium trả về, bỏ những thứ nằm ngoài màn hình. */
export function readScreen(xml: string): Shown[] {
  const items = [...xml.matchAll(/<([\w.]+)((?:\s+[\w:.-]+="[^"]*")+)\s*\/?>/g)].flatMap(
    ([, type = '', list = '']) => {
      const item = Object.fromEntries(
        [...list.matchAll(/([\w:.-]+)="([^"]*)"/g)].map(([, name = '', value = '']) => [
          name,
          decode(value),
        ]),
      );
      const shown = type.startsWith('XCUI') ? fromIPhone(type, item) : fromAndroid(type, item);
      return shown.width > 0 && shown.height > 0 ? [shown] : [];
    },
  );
  // Thứ đầu tiên bao trọn những thứ còn lại: cả ứng dụng, hoặc hộp hỏi đang mở.
  const [all] = items;
  if (!all) return [];
  return items.filter((item) => {
    const x = item.left + item.width / 2 - all.left;
    const y = item.top + item.height / 2 - all.top;
    return x > 0 && x < all.width && y > 0 && y < all.height;
  });
}

/**
 * Thứ mang dòng chữ này: ưu tiên đúng nguyên chữ, rồi mở đầu bằng chữ đó, rồi tới nút bấm, rồi
 * tới cái nhỏ nhất. Ô nhập thì phải nói rõ `kind`.
 */
export function pick(
  screen: readonly Shown[],
  text: string,
  kind?: Shown['kind'],
): Shown | undefined {
  const rank = ({ label, kind: found, width, height }: Shown) =>
    (label === text ? 0 : label.startsWith(text) ? 2e9 : 4e9) +
    (found === 'button' ? 0 : 1e9) +
    width * height;
  return screen
    .filter((item) => (kind ? item.kind === kind : item.kind === 'button' || item.kind === 'text'))
    .filter((item) => item.label.includes(text))
    .sort((a, b) => rank(a) - rank(b))[0];
}
