import { useSyncExternalStore } from 'react';
import { syncSession, type SyncState } from '../../sync/session';

export function useSyncState(): SyncState {
  return useSyncExternalStore(syncSession.subscribe, syncSession.getState);
}

export function describeSyncState(sync: SyncState): {
  text: string;
  tone: 'ok' | 'wait' | 'bad' | 'off';
} {
  if (sync.state === 'off') return { text: 'Chỉ lưu trên máy này', tone: 'off' };
  if (sync.state === 'signed-out') return { text: 'Chưa đăng nhập đồng bộ', tone: 'wait' };
  const { status } = sync;
  switch (status.state) {
    case 'connecting':
      return { text: 'Đang kết nối', tone: 'wait' };
    case 'pending':
      return { text: `Đang gửi ${status.count} thay đổi`, tone: 'wait' };
    case 'offline':
      return {
        text: status.count > 0 ? `Mất mạng, ${status.count} thay đổi chờ gửi` : 'Mất mạng',
        tone: 'wait',
      };
    case 'error':
      return { text: 'Đồng bộ gặp lỗi', tone: 'bad' };
    case 'synced':
      return {
        text: `Đã đồng bộ lúc ${new Date(status.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
        tone: 'ok',
      };
  }
}
