import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import type { Account } from '../../domain/access';
import { suggestedRate } from '../../domain/commission';
import type { Coach, Draft } from '../../domain/schema';
import { hasMarks, nameKey } from '../../domain/text';
import { syncSession } from '../../sync/session';
import { useFeedback } from '../../ui/Feedback';
import { PlainField, TextField } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { useSyncState } from '../syncState';
import { useAction } from '../useAction';
import { defaultGrants, PermissionFields, type Grants } from './PermissionFields';

export function NewCoachPage() {
  const { coaches } = useAppData();
  const { run, isBusy } = useAction();
  const [id] = useState(newId);
  const [name, setName] = useState('');
  const isTaken = coaches.some((coach) => nameKey(coach.name) === nameKey(name));

  // Lưu xong, khi HLV mới đã có trong kho thì sang bước tạo tài khoản.
  if (coaches.some((coach) => coach.id === id))
    return <Redirect to={`/settings/coaches/${id}`} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isTaken) return;
    const order = Math.max(...coaches.map((coach) => coach.order)) + 1;
    await run(() => repository.saveCoach({ id, name: trimmed, archived: false, order }));
  };

  return (
    <Page title="Thêm HLV" backTo="/settings/coaches">
      <form className="form" onSubmit={(event) => void submit(event)}>
        <TextField
          label="Tên HLV"
          required
          autoComplete="off"
          value={name}
          onChange={setName}
          hint={isTaken ? 'Đã có HLV tên này.' : 'Bước sau sẽ tạo tài khoản và chọn quyền.'}
        />
        <button type="submit" className="button primary" disabled={isBusy || isTaken}>
          Tiếp tục
        </button>
      </form>
    </Page>
  );
}

export function CoachPage({ id }: { id: string }) {
  const { coaches, accounts } = useAppData();
  const sync = useSyncState();
  const coach = coaches.find((item) => item.id === id);
  if (!coach) return <Redirect to="/settings/coaches" replace />;
  const account = accounts.find((item) => item.coachId === id);
  return (
    <Page title={coach.name} subtitle="Huấn luyện viên" backTo="/settings/coaches">
      <NameForm key={coach.name} coach={coach} />
      {!coach.archived && (
        <Section title="Tài khoản đăng nhập">
          {account ? (
            <AccountForm key={account.uid} account={account} />
          ) : sync.state === 'signed-in' ? (
            <NewAccountForm coach={coach} />
          ) : (
            <p className="empty-line">
              Hãy đăng nhập ở Cài đặt, mục Tài khoản, rồi quay lại đây để tạo tài khoản cho HLV.
            </p>
          )}
        </Section>
      )}
      <ArchiveButton coach={coach} account={account} />
    </Page>
  );
}

function NameForm({ coach }: { coach: Draft<Coach> }) {
  const { toast } = useFeedback();
  const { run, isBusy } = useAction();
  const [name, setName] = useState(coach.name);
  const trimmed = name.trim();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => repository.saveCoach({ ...coach, name: trimmed }))) toast('Đã đổi tên.');
  };
  return (
    <form className="form" onSubmit={(event) => void submit(event)}>
      <TextField label="Tên HLV" required autoComplete="off" value={name} onChange={setName} />
      {trimmed && trimmed !== coach.name && (
        <button type="submit" className="button primary" disabled={isBusy}>
          Lưu tên
        </button>
      )}
    </form>
  );
}

function NewAccountForm({ coach }: { coach: Draft<Coach> }) {
  const { books, settings } = useAppData();
  const { toast } = useFeedback();
  const { run, isBusy } = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [grants, setGrants] = useState(() =>
    defaultGrants(suggestedRate(books.revenues, coach.id, settings.defaultRate)),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const created = await run(() =>
      syncSession.createAccount(password, {
        ...grants,
        email: email.trim(),
        coachId: coach.id,
        active: true,
      }),
    );
    if (created) toast(`Đã tạo tài khoản cho ${coach.name}.`);
  };

  return (
    <form className="form" onSubmit={(event) => void submit(event)}>
      <PlainField
        label="Email của HLV"
        type="email"
        autoComplete="off"
        required
        value={email}
        onChange={setEmail}
        hint="Dùng email thật để HLV tự đặt lại được mật khẩu khi quên."
      />
      <PlainField
        label="Mật khẩu"
        autoComplete="off"
        autoCapitalize="none"
        required
        minLength={6}
        value={password}
        onChange={setPassword}
        hint="Ít nhất 6 ký tự, không dấu. Bạn gửi mật khẩu này cho HLV."
      />
      <PermissionFields value={grants} onChange={setGrants} />
      <button
        type="submit"
        className="button primary"
        disabled={isBusy || hasMarks(email) || hasMarks(password)}
      >
        {isBusy ? 'Đang tạo…' : 'Tạo tài khoản'}
      </button>
    </form>
  );
}

function AccountForm({ account }: { account: Account }) {
  const { toast } = useFeedback();
  const { run, isBusy } = useAction();
  const [grants, setGrants] = useState<Grants>(account);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { admin, rate, permissions } = grants;
    if (await run(() => syncSession.saveAccount({ ...account, admin, rate, permissions })))
      toast('Đã lưu phân quyền.');
  };
  const copyInvitation = () =>
    navigator.clipboard
      .writeText(
        `Mở ${window.location.origin}${import.meta.env.BASE_URL} rồi đăng nhập bằng email ${account.email}.`,
      )
      .then(() => toast('Đã chép. Dán vào Zalo để gửi, nhớ gửi kèm mật khẩu.'))
      .catch(() => toast('Trình duyệt không cho chép.'));

  return (
    <form className="form" onSubmit={(event) => void submit(event)}>
      <dl className="facts">
        <div>
          <dt>Email</dt>
          <dd>{account.email}</dd>
        </div>
      </dl>
      <PermissionFields value={grants} onChange={setGrants} />
      <button type="submit" className="button primary" disabled={isBusy}>
        Lưu phân quyền
      </button>
      <div className="button-grid">
        <button type="button" className="button" onClick={() => void copyInvitation()}>
          Chép lời mời
        </button>
        <button
          type="button"
          className="button"
          disabled={isBusy}
          onClick={() =>
            void run(async () => {
              await syncSession.sendPasswordReset(account.email);
              toast(`Đã gửi email đặt lại mật khẩu tới ${account.email}.`);
            })
          }
        >
          Đặt lại mật khẩu
        </button>
      </div>
    </form>
  );
}

/** Cho nghỉ dạy là khoá luôn tài khoản; sổ hoa hồng cũ vẫn giữ nguyên. */
function ArchiveButton({ coach, account }: { coach: Draft<Coach>; account: Account | undefined }) {
  const { coaches } = useAppData();
  const { toast, confirm } = useFeedback();
  const { run, isBusy } = useAction();
  const { archived } = coach;
  const isOnlyCoach = !archived && coaches.filter((item) => !item.archived).length < 2;
  if (isOnlyCoach) return null;

  const change = async () => {
    const accepted = await confirm({
      title: archived ? `Cho ${coach.name} dạy lại?` : `Cho ${coach.name} nghỉ dạy?`,
      message: archived
        ? 'Tài khoản đăng nhập (nếu có) được mở lại với các quyền như trước.'
        : 'Tài khoản đăng nhập bị khoá ngay. Sổ hoa hồng các tháng vẫn giữ nguyên.',
      action: archived ? 'Dạy lại' : 'Nghỉ dạy',
      danger: !archived,
    });
    if (!accepted) return;
    const saved = await run(async () => {
      // Khoá tài khoản trước: không có mạng thì dừng ở đây, không để người đã nghỉ còn vào được.
      if (account) await syncSession.saveAccount({ ...account, active: archived });
      await repository.saveCoach({ ...coach, archived: !archived });
    });
    if (saved) toast(archived ? `${coach.name} đã dạy lại.` : `${coach.name} đã nghỉ dạy.`);
  };

  return (
    <button
      type="button"
      className={archived ? 'button' : 'button danger-text'}
      disabled={isBusy}
      onClick={() => void change()}
    >
      {archived ? 'Cho dạy lại' : 'Cho nghỉ dạy và khoá tài khoản'}
    </button>
  );
}
