import { useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { repository } from '../../data';
import {
  hasBuiltInConfig,
  loadFirebaseConfig,
  parseFirebaseConfig,
} from '../../sync/firebaseConfig';
import { describeSyncError, syncSession } from '../../sync/session';
import { useFeedback } from '../../ui/Feedback';
import { TextArea } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { SignInForm } from '../account/SignInForm';
import { useAppData } from '../AppData';
import { describeSyncState, useSyncState } from '../syncState';
import { useAction } from '../useAction';

export function AccountPage() {
  const sync = useSyncState();
  const { access } = useAppData();
  return (
    <Page title="Tài khoản" backTo="/settings">
      {sync.state === 'off' && <ConnectForm />}
      {sync.state === 'signed-out' && (
        <>
          <p className="lead">
            Đăng nhập để dữ liệu giống nhau trên mọi máy và không mất khi đổi điện thoại.
          </p>
          <SignInForm notice={sync.notice} />
        </>
      )}
      {sync.state === 'signed-in' && <SignedIn email={sync.email} />}
      {sync.state !== 'off' && access.isAdmin && !hasBuiltInConfig() && <ConnectionTools />}
      {sync.state !== 'signed-in' && <WipeButton />}
    </Page>
  );
}

function SignedIn({ email }: { email: string }) {
  const sync = useSyncState();
  const { access, coaches } = useAppData();
  const { toast, confirm } = useFeedback();
  const { run, isBusy } = useAction();
  const [, navigate] = useLocation();
  const status = sync.state === 'signed-in' ? sync.status : null;
  const { text, tone } = describeSyncState(sync);
  const coach = coaches.find((item) => item.id === access.coachId);

  const signOut = async () => {
    const unsent = await syncSession.countUnsent();
    const accepted = await confirm({
      title: 'Đăng xuất khỏi máy này?',
      message:
        unsent > 0
          ? `Còn ${unsent} thay đổi chưa gửi lên máy chủ, đăng xuất bây giờ sẽ mất. Nên đợi có mạng rồi đăng xuất.`
          : 'Dữ liệu trên máy này được dọn đi, sổ vẫn còn đủ trên máy chủ. Đăng nhập lại là thấy.',
      action: unsent > 0 ? 'Vẫn đăng xuất' : 'Đăng xuất',
      danger: unsent > 0,
    });
    // Người đăng nhập sau bắt đầu từ Hôm nay, không phải từ trang này.
    if (accepted && (await run(() => syncSession.signOut()))) navigate('/', { replace: true });
  };

  const discard = async () => {
    const accepted = await confirm({
      title: 'Bỏ các thay đổi bị từ chối?',
      message: 'Những thay đổi này sẽ trở về như trên máy chủ.',
      action: 'Bỏ các thay đổi này',
      danger: true,
    });
    if (accepted) await run(() => syncSession.discardRejected());
  };

  return (
    <>
      <dl className="facts">
        <div>
          <dt>Email</dt>
          <dd>{email}</dd>
        </div>
        <div>
          <dt>Vai trò</dt>
          <dd>
            {[access.isAdmin && 'Quản trị', coach && access.coachId && `HLV ${coach.name}`]
              .filter(Boolean)
              .join(', ')}
          </dd>
        </div>
        <div>
          <dt>Đồng bộ</dt>
          <dd className={`sync ${tone}`}>{text}</dd>
        </div>
      </dl>
      {status?.state === 'error' && (
        <p className="error" role="alert">
          {status.message}
        </p>
      )}
      {status?.state === 'rejected' && (
        <div className="notice">
          <p>
            Máy chủ không nhận {status.count} thay đổi, thường vì tài khoản không có quyền hoặc
            tháng đó đã chốt.
          </p>
          <button type="button" className="button" disabled={isBusy} onClick={() => void discard()}>
            Bỏ các thay đổi này
          </button>
        </div>
      )}
      <button
        type="button"
        className="button"
        disabled={isBusy}
        onClick={() =>
          void run(async () => {
            await syncSession.sendPasswordReset(email);
            toast('Đã gửi email đổi mật khẩu. Xem cả hộp thư rác.');
          })
        }
      >
        Đổi mật khẩu qua email
      </button>
      <button
        type="button"
        className="button danger-text"
        disabled={isBusy}
        onClick={() => void signOut()}
      >
        Đăng xuất
      </button>
    </>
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
        Bật đồng bộ để dữ liệu giống nhau trên mọi máy, và để mỗi HLV có tài khoản riêng. Cần một dự
        án Firebase miễn phí của riêng bạn; các bước tạo nằm trong README của dự án.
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

/** Máy đang đăng nhập thì "Đăng xuất" đã dọn dữ liệu, nên nút này chỉ dành cho sổ dùng riêng. */
function WipeButton() {
  const { views } = useAppData();
  const { toast, confirm } = useFeedback();
  if (views.length === 0) return null;
  const wipe = async () => {
    const accepted = await confirm({
      title: 'Xoá hết dữ liệu trên máy này?',
      message: 'Những gì chưa đồng bộ sẽ mất hẳn. Hãy tạo bản sao lưu ở Cài đặt trước.',
      action: 'Xoá hết',
      danger: true,
    });
    if (!accepted) return;
    await repository.wipeLocal();
    toast('Đã xoá dữ liệu trên máy này.');
  };
  return (
    <button type="button" className="button danger-text" onClick={() => void wipe()}>
      Xoá dữ liệu trên máy này
    </button>
  );
}
