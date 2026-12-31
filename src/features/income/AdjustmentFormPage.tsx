import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import { canDecide } from '../../domain/access';
import { firstOpenMonth, isMonthLocked } from '../../domain/commission';
import { formatMonth, monthOf, type MonthKey } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import type { Adjustment, Draft } from '../../domain/schema';
import { useFeedback } from '../../ui/Feedback';
import { Chips, DateField, MoneyField, TextField } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';
import { CoachField } from '../CoachField';
import { useAction } from '../useAction';

const KINDS = [
  { value: 'expense', label: 'Khoản chi' },
  { value: 'deduction', label: 'Khoản trừ' },
  { value: 'bonus', label: 'Cộng thêm' },
] as const;

const EXPLANATIONS: Record<Adjustment['kind'], string> = {
  expense: 'HLV đã bỏ tiền túi ra mua đồ cho phòng tập, cuối tháng được trả lại.',
  deduction: 'Phòng tập trừ vào tiền trả HLV, ví dụ đi chơi, ứng trước.',
  bonus: 'Phòng tập thưởng hoặc trả thêm cho HLV.',
};

const PLACEHOLDERS: Record<Adjustment['kind'], string> = {
  expense: 'Ví dụ: mua găng tay, nước uống',
  deduction: 'Ví dụ: đi Sapa, ứng trước',
  bonus: 'Ví dụ: thưởng tháng',
};

export function NewAdjustmentPage({ coachId, month }: { coachId: string; month: MonthKey }) {
  const { access, books, coaches, today } = useAppData();
  const [initial] = useState<Draft<Adjustment>>(() => ({
    id: newId(),
    coachId,
    month: firstOpenMonth(books.payrolls, month, coachId),
    date: monthOf(today) === month ? today : null,
    kind: access.isAdmin ? 'deduction' : 'expense',
    label: '',
    amount: 0,
    note: '',
    status: 'pending',
    decidedOn: null,
  }));
  if (!coaches.some((coach) => coach.id === coachId)) return <Redirect to="/income" replace />;
  return <AdjustmentForm initial={initial} isNew />;
}

export function EditAdjustmentPage({ id }: { id: string }) {
  const { access, books } = useAppData();
  const item = books.adjustments.find((row) => row.id === id);
  const isFinal =
    item?.status === 'approved' && isMonthLocked(books.payrolls, item.month, item.coachId);
  const canEdit =
    item && !isFinal && (access.isAdmin || (item.kind === 'expense' && item.status !== 'approved'));
  return canEdit ? <AdjustmentForm initial={item} /> : <Redirect to="/income" replace />;
}

function AdjustmentForm({
  initial,
  isNew = false,
}: {
  initial: Draft<Adjustment>;
  isNew?: boolean;
}) {
  const { access, hasAccount, books, coaches, today } = useAppData();
  const { toast, confirm } = useFeedback();
  const { run, isBusy } = useAction();
  const goBack = useGoBack('/income');
  const [draft, setDraft] = useState(initial);
  const [amount, setAmount] = useState<number | null>(initial.amount || null);
  const set = (patch: Partial<Draft<Adjustment>>) => setDraft({ ...draft, ...patch });

  const { kind, coachId } = draft;
  // Đổi HLV hoặc tháng đã chốt thì khoản này rơi vào tháng gần nhất còn mở.
  const month = firstOpenMonth(books.payrolls, draft.month, coachId);
  const isFinal = kind === 'bonus' || canDecide(access, draft, hasAccount);
  const coachName = coaches.find((coach) => coach.id === coachId)?.name ?? 'HLV';
  const approval = isFinal
    ? 'Lưu xong là tính luôn vào tiền tháng.'
    : kind === 'deduction'
      ? `${coachName} phải duyệt thì mới bị trừ.`
      : 'Gửi quản trị duyệt, duyệt xong mới tính vào tiền cuối tháng.';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const label = draft.label.trim();
    if (!label || !amount) {
      toast('Hãy ghi nội dung và số tiền.');
      return;
    }
    const saved = await run(() =>
      repository.saveAdjustment({
        ...draft,
        month,
        label,
        amount,
        note: draft.note.trim(),
        status: isFinal ? 'approved' : 'pending',
        decidedOn: isFinal ? today : null,
      }),
    );
    if (!saved) return;
    toast(isFinal ? 'Đã lưu và tính vào tiền tháng.' : 'Đã gửi duyệt.');
    goBack();
  };

  const remove = async () => {
    const accepted = await confirm({
      title: 'Xoá khoản này?',
      message: `${initial.label}, ${formatMoney(initial.amount)}.`,
      action: 'Xoá khoản này',
      danger: true,
    });
    if (accepted && (await run(() => repository.removeAdjustment(initial.id)))) {
      toast('Đã xoá.');
      goBack();
    }
  };

  return (
    <Page
      title={access.isAdmin ? 'Khoản chi, khoản trừ' : 'Khoản chi'}
      subtitle={formatMonth(month)}
      backTo="/income"
    >
      <form className="form" onSubmit={(event) => void submit(event)}>
        {isNew && <CoachField value={coachId} onChange={(next) => set({ coachId: next })} />}
        {access.isAdmin && (
          <div className="field-group">
            <Chips
              even
              label="Loại"
              options={KINDS}
              selected={[kind]}
              onSelect={(next) => set({ kind: next })}
            />
            <p className="hint">{EXPLANATIONS[kind]}</p>
          </div>
        )}
        <TextField
          label="Nội dung"
          required
          autoComplete="off"
          placeholder={PLACEHOLDERS[kind]}
          value={draft.label}
          onChange={(label) => set({ label })}
        />
        <MoneyField label="Số tiền" value={amount} onChange={setAmount} />
        <DateField label="Ngày" value={draft.date} onChange={(date) => set({ date })} />
        <TextField label="Ghi chú" value={draft.note} onChange={(note) => set({ note })} />
        <p className="hint">{approval}</p>
        <button type="submit" className="button primary" disabled={isBusy}>
          {isFinal ? 'Lưu' : 'Gửi duyệt'}
        </button>
        {!isNew && (
          <button type="button" className="button danger-text" onClick={() => void remove()}>
            Xoá khoản này
          </button>
        )}
      </form>
    </Page>
  );
}
