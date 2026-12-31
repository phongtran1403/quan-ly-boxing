import sharp from 'sharp';

export type Keyboard = 'chữ' | 'email' | 'số' | 'chưa mở';

/**
 * Nhìn ảnh chụp iPhone để biết bàn phím loại nào đang mở. Appium không dùng được cho việc này:
 * iOS 26.2 không cho nó thấy phím nào, iOS 26.5 thì lúc thấy lúc không.
 */
export async function keyboardIn(photo: Buffer): Promise<Keyboard> {
  const { data, info } = await sharp(photo)
    .removeAlpha()
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });
  /** Số phím mà một đường kẻ ngang đi qua. Phím trắng tinh, nền bàn phím xám. */
  const keysAt = (height: number) => {
    const start = Math.round(height * info.height) * info.width;
    const line = data.subarray(start, start + info.width).toString('latin1');
    const isKey = (white: string) => white.length > info.width / 20;
    return (line.match(/[\xfa-\xff]+/g) ?? []).filter(isKey).length;
  };
  // Bàn phím chiếm gần một phần ba màn hình bên dưới.
  const rows = Array.from({ length: 25 }, (_, i) => keysAt(0.67 + i * 0.01));
  const most = Math.max(...rows);
  if (most < 3) return 'chưa mở';
  if (most < 7) return 'số';
  // Hàng dưới cùng có 123, dấu cách, xuống dòng. Bàn phím email có thêm @ và dấu chấm.
  return keysAt(0.868) < 5 ? 'chữ' : 'email';
}
