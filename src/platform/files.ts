/** Trên điện thoại mở bảng Chia sẻ (lưu vào Tệp, gửi Zalo…); trên máy tính tải thẳng về. */
export async function saveFile(content: Blob, name: string): Promise<void> {
  const file = new File([content], name, { type: content.type });
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      // Trình duyệt không cho chia sẻ loại file này: rơi xuống cách tải về.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Xin trình duyệt không tự dọn dữ liệu khi máy sắp đầy. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Trình duyệt cũ không hỗ trợ; ứng dụng vẫn chạy bình thường.
  }
}
