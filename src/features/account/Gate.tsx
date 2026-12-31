import { useState, type ReactNode } from 'react';
import { syncSession } from '../../sync/session';
import { useAppData } from '../AppData';
import { describeSyncState, useSyncState } from '../syncState';
import { SignInForm } from './SignInForm';

const LOCAL_ONLY_KEY = 'so-boxing.local-only';

/**
 * Máy chưa có dữ liệu thì phải đăng nhập và tải xong sổ, hoặc chọn dùng riêng, trước khi vào các
 * màn hình. Vào sớm hơn thì người dùng tưởng sổ trống.
 */
export function Gate({ children }: { children: ReactNode }) {
  const sync = useSyncState();
  const { isBlank } = useAppData();
  const [isLocalOnly, setIsLocalOnly] = useState(
    () => localStorage.getItem(LOCAL_ONLY_KEY) !== null,
  );

  if (sync.state === 'no-access')
    return (
      <Poster>
        <h2>Tài khoản chưa được cấp quyền</h2>
        <p>
          {sync.email} chưa được mở, hoặc đã bị khoá. Nhờ quản trị kiểm tra ở Cài đặt, mục HLV và
          phân quyền.
        </p>
        <SignOutButton />
      </Poster>
    );
  if (!isBlank || isLocalOnly || sync.state === 'off') return children;
  if (sync.state === 'signed-out')
    return (
      <Poster>
        <SignInForm notice={sync.notice} />
        <button
          type="button"
          className="button plain"
          onClick={() => {
            localStorage.setItem(LOCAL_ONLY_KEY, '1');
            setIsLocalOnly(true);
          }}
        >
          Dùng riêng trên máy này, không cần tài khoản
        </button>
      </Poster>
    );
  const isFailing = sync.state === 'signed-in' && sync.status.state === 'error';
  return (
    <Poster>
      {isFailing ? (
        <>
          <p className="error" role="alert">
            {sync.status.state === 'error' && sync.status.message}
          </p>
          <SignOutButton />
        </>
      ) : (
        <p role="status">{describeSyncState(sync).text}…</p>
      )}
    </Poster>
  );
}

function SignOutButton() {
  return (
    <button type="button" className="button" onClick={() => void syncSession.signOut()}>
      Đăng xuất
    </button>
  );
}

function Poster({ children }: { children: ReactNode }) {
  return (
    <main className="poster">
      <h1>
        Sổ <span>Boxing</span>
      </h1>
      <div className="ropes" aria-hidden />
      {children}
    </main>
  );
}
