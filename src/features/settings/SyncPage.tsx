import { useState, type FormEvent } from 'react';
import { loadFirebaseConfig, parseFirebaseConfig } from '../../sync/firebaseConfig';
import { describeSyncError, syncSession } from '../../sync/session';
import { useFeedback } from '../../ui/Feedback';
import { TextArea, TextField } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { describeSyncState, useSyncState } from './useSyncState';

export function SyncPage() {
  const sync = useSyncState();
  return (
    <Page title="Đồng bộ nhiều máy" backTo="/settings">
      {sync.state === 'off' && <ConnectForm />}
      {sync.state === 'signed-out' && <SignInForm />}
      {sync.state === 'signed-in' && (
        <Section title="Đang đồng bộ">
          <dl className="facts">
            <div>
              <dt>Tài khoản</dt>
              <dd>{sync.email}</dd>
            </div>
            <div>
              <dt>Tình trạng</dt>
              <dd>{describeSyncState(sync).text}</dd>
            </div>
          </dl>
          {sync.status.state === 'error' && (
            <p className="error" role="alert">
              {sync.status.message}
            </p>
          )}
          <button type="button" className="button" onClick={() => void syncSession.signOut()}>
            Đăng xuất
          </button>
        </Section>
      )}
      {sync.state !== 'off' && <ConnectionTools />}
    </Page>
  );
}

function ConnectForm() {
  const { toast } = useFeedback();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const config = parseFirebaseConfig(text);
    if (!config) {
      setError('Đoạn này thiếu apiKey hoặc projectId. Hãy chép lại toàn bộ phần firebaseConfig.');
      return;
    }
    try {
      await syncSession.connect(config);
      toast('Đã lưu mã kết nối. Đăng nhập để bắt đầu đồng bộ.');
    } catch (cause) {
      setError(describeSyncError(cause));
    }
  };

  return (
    <form className="form" onSubmit={(event) => void submit(event)}>
      <p className="lead">
        Bật đồng bộ để dữ liệu luôn giống nhau trên mọi máy và không mất khi đổi điện thoại. Cần một
        dự án Firebase miễn phí của riêng bạn; các bước tạo nằm trong README của dự án, mục "Đồng bộ
        nhiều máy".
      </p>
      <TextArea
        label="Mã kết nối"
        rows={8}
        value={text}
        onChange={(value) => {
          setText(value);
          setError(null);
        }}
        hint="Dán đoạn firebaseConfig chép từ trang Firebase, hoặc mã sao chép từ máy đã kết nối."
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button primary" disabled={!text.trim()}>
        Kết nối
      </button>
    </form>
  );
}

function SignInForm() {
  const { toast } = useFeedback();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const run = async (action: 'signIn' | 'signUp') => {
    setIsBusy(true);
    setError(null);
    try {
      await syncSession[action](email.trim(), password);
      toast(
        action === 'signIn' ? 'Đã đăng nhập, đang đồng bộ.' : 'Đã tạo tài khoản, đang đồng bộ.',
      );
    } catch (cause) {
      setError(describeSyncError(cause));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        void run('signIn');
      }}
    >
      <p className="lead">Dùng cùng một tài khoản trên mọi máy để thấy cùng dữ liệu.</p>
      <TextField
        label="Email"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={setEmail}
      />
      <TextField
        label="Mật khẩu"
        type="password"
        autoComplete="current-password"
        required
        minLength={6}
        value={password}
        onChange={setPassword}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button primary" disabled={isBusy}>
        Đăng nhập
      </button>
      <button
        type="button"
        className="button"
        disabled={isBusy || !email.trim() || password.length < 6}
        onClick={() => void run('signUp')}
      >
        Tạo tài khoản mới
      </button>
    </form>
  );
}

function ConnectionTools() {
  const { toast, confirm } = useFeedback();
  const copy = () =>
    navigator.clipboard
      .writeText(JSON.stringify(loadFirebaseConfig()))
      .then(() => toast('Đã chép mã kết nối. Gửi sang máy kia rồi dán vào màn hình này.'))
      .catch(() => toast('Trình duyệt không cho chép. Hãy chép lại từ trang Firebase.'));
  const disconnect = async () => {
    const accepted = await confirm({
      title: 'Tắt đồng bộ trên máy này?',
      message:
        'Dữ liệu trên máy này và trên máy chủ đều giữ nguyên, nhưng thay đổi mới sẽ không được gửi đi.',
      action: 'Tắt đồng bộ',
    });
    if (accepted) await syncSession.disconnect();
  };
  return (
    <Section title="Kết nối">
      <div className="stack">
        <button type="button" className="button" onClick={() => void copy()}>
          Sao chép mã kết nối cho máy khác
        </button>
        <button type="button" className="button danger-text" onClick={() => void disconnect()}>
          Tắt đồng bộ
        </button>
      </div>
    </Section>
  );
}
