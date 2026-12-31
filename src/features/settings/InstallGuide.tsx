import { Share, SquarePlus } from 'lucide-react';
import { promptInstall } from '../../platform/install';
import { useInstallMode } from './useInstallMode';

/** Hướng dẫn đưa ứng dụng ra màn hình chính; tự ẩn khi đã chạy như ứng dụng đã cài. */
export function InstallGuide() {
  const mode = useInstallMode();
  if (mode === 'installed') return null;
  return (
    <div className="notice">
      <h2>Cài vào điện thoại</h2>
      {mode === 'prompt' && (
        <button type="button" className="button primary" onClick={() => void promptInstall()}>
          Cài Sổ Boxing
        </button>
      )}
      {mode === 'ios' && (
        <>
          <ol>
            <li>
              Mở trang này bằng Safari, bấm nút Chia sẻ{' '}
              <Share aria-label="hình ô vuông có mũi tên lên" />. Không thấy nút đó thì bấm ⋯ trước
            </li>
            <li>
              Chọn Thêm vào Màn hình chính <SquarePlus aria-hidden />, rồi bấm Thêm. Không thấy mục
              đó thì bấm nút cuối cùng ở góc dưới bên phải (Xem thêm hoặc Thêm) trước
            </li>
            <li>Mở Sổ Boxing từ màn hình chính rồi mới nhập dữ liệu</li>
          </ol>
          <p className="hint">
            Trên iPhone, ứng dụng ngoài màn hình chính và trang trong Safari cất dữ liệu ở hai nơi
            riêng.
          </p>
        </>
      )}
      {mode === 'manual' && (
        <p>
          Trên Android, mở trang này bằng Chrome, bấm nút ⋮, chọn Thêm vào Màn hình chính, rồi bấm
          Cài đặt.
        </p>
      )}
    </div>
  );
}
