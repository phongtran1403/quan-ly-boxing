import { useCallback, useLayoutEffect } from 'react';
import { useLocation } from 'wouter';

/** Quay lại màn hình trước; mở thẳng từ liên kết thì về `fallback`. */
export function useGoBack(fallback: string): () => void {
  const [, navigate] = useLocation();
  return useCallback(() => {
    if (window.history.length > 1) window.history.back();
    else navigate(fallback, { replace: true });
  }, [fallback, navigate]);
}

const scrollPositions = new Map<string, number>();
let isGoingBack = false;
// Trình duyệt chỉ báo popstate khi lùi/tiến, không báo khi mở trang mới.
window.addEventListener('popstate', () => {
  isGoingBack = true;
});

/** Mở trang mới thì về đầu trang; quay lại thì về đúng chỗ đang xem dở. */
export function useScrollMemory(): void {
  const [location] = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, isGoingBack ? (scrollPositions.get(location) ?? 0) : 0);
    isGoingBack = false;
    return () => {
      scrollPositions.set(location, window.scrollY);
    };
  }, [location]);
}
