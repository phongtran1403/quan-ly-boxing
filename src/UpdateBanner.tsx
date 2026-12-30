import { useRegisterSW } from 'virtual:pwa-register/react';

const UPDATE_CHECK_MS = 60 * 60_000;

/**
 * Cho bản mới chạy rồi tải lại trang. Không dùng `updateServiceWorker` của thư viện vì nó
 * không tải lại khi trang được mở từ trước lúc service worker đầu tiên cài xong.
 */
async function applyUpdate(): Promise<void> {
  const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
  if (!waiting) {
    window.location.reload();
    return;
  }
  waiting.addEventListener('statechange', () => {
    if (waiting.state === 'activated') window.location.reload();
  });
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

/** Tự tìm phiên bản mới mỗi giờ và mỗi lần mở lại; chỉ đổi bản khi người dùng đồng ý. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => undefined);
      };
      setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
  if (!needRefresh) return null;
  return (
    <div className="update-banner" role="status">
      <p>Có phiên bản mới của Sổ Boxing.</p>
      <button type="button" className="button primary small" onClick={() => void applyUpdate()}>
        Cập nhật
      </button>
      <button type="button" className="button small" onClick={() => setNeedRefresh(false)}>
        Để sau
      </button>
    </div>
  );
}
