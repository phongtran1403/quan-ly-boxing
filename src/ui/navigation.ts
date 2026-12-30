import { useCallback } from 'react';
import { useLocation } from 'wouter';

/** Quay lại màn hình trước; mở thẳng từ liên kết thì về `fallback`. */
export function useGoBack(fallback: string): () => void {
  const [, navigate] = useLocation();
  return useCallback(() => {
    if (window.history.length > 1) window.history.back();
    else navigate(fallback, { replace: true });
  }, [fallback, navigate]);
}
