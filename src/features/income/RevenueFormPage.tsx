import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import { commissionOf } from '../../domain/commission';
import { formatMonth, type MonthKey } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import type { Draft, Revenue } from '../../domain/schema';
import { useFeedback } from '../../ui/Feedback';
import { Field, MoneyField, NumberField, TextField, Toggle } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';

export function NewRevenuePage({ month }: { month: MonthKey }) {
  const { settings } = useAppData();
  const [initial] = useState<Draft<Revenue>>(() => ({
    id: newId(),
    month,
    payer: '',
    memberId: null,
    packageId: null,
    amount: 0,
    rate: settings.defaultRate,
    note: '',
    order: 0,
  }));
  return <RevenueForm initial={initial} isNew />;
}

export function EditRevenuePage({ id }: { id: string }) {
  const row = useAppData().revenues.find((item) => item.id === id);
  return row ? <RevenueForm initial={row} /> : <Redirect to="/income" replace />;
}

function RevenueForm({ initial, isNew = false }: { initial: Draft<Revenue>; isNew?: boolean }) {
  const { views } = useAppData();
  const { toast, confirm } = useFeedback();
  const goBack = useGoBack('/income');
  const [draft, setDraft] = useState(initial);
  const [amount, setAmount] = useState<number | null>(
    initial.amount ? Math.abs(initial.amount) : null,
  );
  const [isRefund, setIsRefund] = useState(initial.amount < 0);
  const set = (patch: Partial<Draft<Revenue>>) => setDraft({ ...draft, ...patch });
  const signed = (isRefund ? -1 : 1) * (amount ?? 0);

  const pickMember = (memberId: string) => {
    const member = views.find((view) => view.member.id === memberId)?.member;
    set({ memberId: member?.id ?? null, payer: draft.payer || (member?.name ?? '') });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const payer = draft.payer.trim();
    if (!payer) return;
    const order =
      isNew || draft.month !== initial.month
        ? await repository.nextRevenueOrder(draft.month)
        : draft.order;
    await repository.save('revenues', { ...draft, payer, amount: signed, order });
    toast('Đã lưu khoản thu.');
    goBack();
  };

  const remove = async () => {
    const accepted = await confirm({
      title: 'Xoá khoản thu này?',
      message: `${initial.payer}, ${formatMoney(initial.amount)}. Hoa hồng của tháng sẽ được tính lại.`,
      action: 'Xoá khoản thu',
      danger: true,
    });
    if (!accepted) return;
    await repository.remove('revenues', [initial.id]);
    toast('Đã xoá khoản thu.');
    goBack();
  };

  return (
    <Page
      title={isNew ? 'Thêm khoản thu' : 'Sửa khoản thu'}
      subtitle={formatMonth(draft.month)}
      backTo="/income"
    >
      <form className="form" onSubmit={(event) => void submit(event)}>
        <Field label="Học viên">
          {(id) => (
            <select
              id={id}
              value={draft.memberId ?? ''}
              onChange={(event) => pickMember(event.target.value)}
            >
              <option value="">Không gắn với ai</option>
              {views.map(({ member }) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.archived ? ' (đã nghỉ)' : ''}
                </option>
              ))}
            </select>
          )}
        </Field>
        <TextField
          label="Tên ghi trong sổ"
          required
          autoComplete="off"
          value={draft.payer}
          onChange={(payer) => set({ payer })}
        />
        <MoneyField label="Số tiền" value={amount} onChange={setAmount} />
        <Toggle
          label="Hoàn tiền cho khách"
          hint="Trừ vào doanh thu tháng."
          checked={isRefund}
          onChange={setIsRefund}
        />
        <NumberField
          label="Tỉ lệ hoa hồng"
          suffix="%"
          max={100}
          value={Math.round(draft.rate * 1000) / 10}
          onChange={(percent) => set({ rate: (percent ?? 0) / 100 })}
          hint={`Hoa hồng: ${formatMoney(commissionOf({ amount: signed, rate: draft.rate }))}`}
        />
        <Field label="Tính vào tháng">
          {(id) => (
            <input
              id={id}
              type="month"
              required
              value={draft.month}
              onChange={(event) => event.target.value && set({ month: event.target.value })}
            />
          )}
        </Field>
        <TextField label="Ghi chú" value={draft.note} onChange={(note) => set({ note })} />
        <button type="submit" className="button primary">
          Lưu khoản thu
        </button>
        {!isNew && (
          <button type="button" className="button danger-text" onClick={() => void remove()}>
            Xoá khoản thu
          </button>
        )}
      </form>
    </Page>
  );
}
