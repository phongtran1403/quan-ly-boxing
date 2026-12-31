/** Bao lâu thì thử lại sau khi máy chủ báo lỗi hoặc mất kết nối. */
export const RETRY_MS = 10_000;

/**
 * Nghe máy chủ liên tục: kênh nghe hỏng thì báo lỗi rồi tự mở kênh mới sau một lúc.
 * Trả về hàm dừng hẳn.
 */
export function keepWatching(
  watch: (onError: (error: unknown) => void) => () => void,
  onError: (error: unknown) => void,
): () => void {
  let retry: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;
  let close = (): void => undefined;
  const open = () => {
    close = watch((error) => {
      if (isStopped) return;
      onError(error);
      clearTimeout(retry);
      retry = setTimeout(() => {
        close();
        open();
      }, RETRY_MS);
    });
  };
  open();
  return () => {
    isStopped = true;
    clearTimeout(retry);
    close();
  };
}
