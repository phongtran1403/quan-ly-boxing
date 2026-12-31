import { useSyncExternalStore } from 'react';
import { syncSession, type SyncState } from '../sync/session';

export function useSyncState(): SyncState {
  return useSyncExternalStore(syncSession.subscribe, syncSession.getState);
}

export type SyncTone = 'ok' | 'wait' | 'bad' | 'off';

export function describeSyncState(sync: SyncState): { text: string; tone: SyncTone } {
  switch (sync.state) {
    case 'off':
      return { text: 'Chỉ lưu trên máy này', tone: 'off' };
    case 'opening':
      return { text: 'Đang mở kết nối', tone: 'wait' };
    case 'signed-out':
      return { text: 'Chưa đăng nhập', tone: 'bad' };
    case 'no-access':
      return { text: 'Tài khoản chưa được cấp quyền', tone: 'bad' };
    case 'signed-in':
      break;
  }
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
    case 'rejected':
      return { text: `${status.count} thay đổi bị từ chối`, tone: 'bad' };
    case 'error':
      return { text: 'Đồng bộ gặp lỗi', tone: 'bad' };
    case 'synced':
      return {
        text: `Đã đồng bộ lúc ${new Date(status.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
        tone: 'ok',
      };
  }
}
