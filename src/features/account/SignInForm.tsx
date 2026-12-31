import { useState } from 'react';
import { hasMarks } from '../../domain/text';
import { syncSession } from '../../sync/session';
import { useFeedback } from '../../ui/Feedback';
import { PlainField } from '../../ui/fields';
import { useAction } from '../useAction';

/** Đăng nhập cho cả quản trị lẫn HLV. `notice` là lý do vừa bị đăng xuất, nếu có. */
export function SignInForm({ notice }: { notice: string | null }) {
  const { toast } = useFeedback();
  const { isBusy, run } = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => syncSession.signIn(email.trim(), password));
      }}
    >
      {notice && (
        <p className="error" role="alert">
          {notice}
        </p>
      )}
      <PlainField
        label="Email"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={setEmail}
      />
      <PlainField
        label="Mật khẩu"
        type="password"
        autoComplete="current-password"
        required
        minLength={6}
        value={password}
        onChange={setPassword}
      />
      <button type="submit" className="button primary" disabled={isBusy || hasMarks(email)}>
        {isBusy ? 'Đang đăng nhập…' : 'Đăng nhập'}
      </button>
      <button
        type="button"
        className="button plain"
        disabled={isBusy || hasMarks(email)}
        onClick={() =>
          void run(async () => {
            await syncSession.sendPasswordReset(email);
            toast('Đã gửi email đặt lại mật khẩu. Xem cả hộp thư rác.');
          })
        }
      >
        Quên mật khẩu
      </button>
      <details className="disclosure">
        <summary>Chưa có tài khoản?</summary>
        <div className="stack">
          <p className="hint">
            HLV: nhờ quản trị tạo tài khoản ở Cài đặt, mục HLV và phân quyền. Chủ phòng tập dùng lần
            đầu: điền email và mật khẩu mới ở trên rồi bấm nút dưới đây.
          </p>
          <button
            type="button"
            className="button"
            disabled={
              isBusy ||
              !email.trim() ||
              password.length < 6 ||
              hasMarks(email) ||
              hasMarks(password)
            }
            onClick={() => void run(() => syncSession.signUp(email.trim(), password))}
          >
            Tạo tài khoản chủ phòng tập
          </button>
        </div>
      </details>
    </form>
  );
}
