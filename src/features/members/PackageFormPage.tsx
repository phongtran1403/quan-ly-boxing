import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import { formatDate, formatMonth, monthOf } from '../../domain/dates';
import { renewalEnd, type MemberView } from '../../domain/membership';
import type { Draft, Package } from '../../domain/schema';
import { useFeedback } from '../../ui/Feedback';
import { Chips, DateField, MoneyField, NumberField, TextArea, Toggle } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';

const DURATIONS = [1, 2, 3, 6];

export function NewPackagePage({ memberId }: { memberId: string }) {
  const { viewById, today, settings } = useAppData();
  const view = viewById.get(memberId);
  // Chụp gói trước đó một lần, để biểu mẫu không đổi khi dữ liệu nền cập nhật.
  const [initial] = useState<Draft<Package> | null>(() => {
    if (!view) return null;
    const previous = view.current;
    const bySessionOnly = previous?.totalSessions != null && !previous.endOn;
    return {
      id: newId(),
      memberId,
      paidOn: today,
      endOn: bySessionOnly ? null : renewalEnd(today, 1, previous?.endOn ?? null),
      totalSessions: previous?.totalSessions ?? null,
      usedBefore: 0,
      amount: previous?.amount || null,
      discount: previous?.discount ?? 0,
      note: '',
    };
  });
  if (!view || !initial) return <Redirect to="/members" replace />;
  return <PackageForm view={view} initial={initial} initialRate={settings.defaultRate} isNew />;
}

export function EditPackagePage({ memberId, id }: { memberId: string; id: string }) {
  const { viewById, revenues, settings } = useAppData();
  const view = viewById.get(memberId);
  const item = view?.packages.find((candidate) => candidate.id === id);
  if (!view || !item) return <Redirect to={`/members/${memberId}`} replace />;
  const linked = revenues.find((row) => row.packageId === id);
  return (
    <PackageForm
      view={view}
      initial={item}
      initialRate={linked?.rate ?? settings.defaultRate}
      countsAsRevenue={linked !== undefined}
    />
  );
}

/** Giá trước giảm, suy ngược từ số tiền thực thu và làm tròn đến nghìn đồng. */
function listPriceOf({ amount, discount }: Pick<Package, 'amount' | 'discount'>): number | null {
  if (amount === null || discount >= 1) return amount;
  return discount > 0 ? Math.round(amount / (1 - discount) / 1000) * 1000 : amount;
}

interface PackageFormProps {
  view: MemberView;
  initial: Draft<Package>;
  initialRate: number;
  countsAsRevenue?: boolean;
  isNew?: boolean;
}

function PackageForm({
  view,
  initial,
  initialRate,
  countsAsRevenue = true,
  isNew = false,
}: PackageFormProps) {
  const { member, current, sessionsLeft } = view;
  const { toast, confirm } = useFeedback();
  const goBack = useGoBack(`/members/${member.id}`);
  const [draft, setDraft] = useState(initial);
  const [listPrice, setListPrice] = useState(() => listPriceOf(initial));
  const [counted, setCounted] = useState(countsAsRevenue);
  const [rate, setRate] = useState<number | null>(initialRate);
  const set = (patch: Partial<Draft<Package>>) => setDraft({ ...draft, ...patch });

  const previousEnd = isNew ? (current?.endOn ?? null) : null;
  const paidOn = draft.paidOn;
  const months = paidOn
    ? DURATIONS.filter((count) => renewalEnd(paidOn, count, previousEnd) === draft.endOn)
    : [];
  const carriesOver = previousEnd !== null && paidOn !== null && previousEnd > paidOn;
  const leftover = isNew && sessionsLeft !== null && sessionsLeft > 0 ? sessionsLeft : 0;

  const applyPrice = (price: number | null, discount: number) => {
    setListPrice(price);
    set({ discount, amount: price === null ? null : Math.round(price * (1 - discount)) });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await repository.savePackage(draft, member.name, counted ? (rate ?? 0) : null);
    // Khách cũ đóng tiền lại nghĩa là đã tập lại.
    if (isNew && member.archived) await repository.save('members', { ...member, archived: false });
    toast(isNew ? `Đã ghi đóng tiền cho ${member.name}.` : 'Đã lưu thay đổi.');
    goBack();
  };

  const remove = async () => {
    const accepted = await confirm({
      title: 'Xoá lần đóng tiền này?',
      message: 'Dòng doanh thu đi kèm (nếu có) cũng bị xoá, hoa hồng của tháng sẽ giảm theo.',
      action: 'Xoá lần đóng tiền',
      danger: true,
    });
    if (!accepted) return;
    await repository.removePackage(draft.id);
    toast('Đã xoá lần đóng tiền.');
    goBack();
  };

  return (
    <Page
      title={isNew ? (current ? 'Gia hạn' : 'Ghi đóng tiền') : 'Sửa lần đóng tiền'}
      subtitle={member.name}
      backTo={`/members/${member.id}`}
    >
      <form className="form" onSubmit={(event) => void submit(event)}>
        <DateField
          label="Ngày đóng tiền"
          value={draft.paidOn}
          required={isNew}
          onChange={(value) =>
            set({
              paidOn: value,
              // Đang chọn theo tháng thì hạn mới chạy theo ngày đóng.
              ...(value && months[0] && { endOn: renewalEnd(value, months[0], previousEnd) }),
            })
          }
        />
        <div className="field-group">
          <DateField
            label="Ngày hết hạn"
            value={draft.endOn}
            onChange={(endOn) => set({ endOn })}
            hint={
              carriesOver
                ? `Gói cũ còn hạn đến ${formatDate(previousEnd)}, thời gian mới được cộng nối tiếp.`
                : 'Để trống nếu chỉ tính theo số buổi.'
            }
          />
          {paidOn && (
            <Chips
              label="Thời hạn"
              even
              options={DURATIONS.map((value) => ({ value, label: `${value} tháng` }))}
              selected={months}
              onSelect={(count) => set({ endOn: renewalEnd(paidOn, count, previousEnd) })}
            />
          )}
        </div>
        <NumberField
          label="Tổng số buổi"
          suffix="buổi"
          value={draft.totalSessions}
          onChange={(totalSessions) => set({ totalSessions: totalSessions || null })}
          hint={
            leftover > 0 ? (
              <>
                Gói cũ còn {leftover.toLocaleString('vi-VN')} buổi chưa tập.{' '}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => set({ totalSessions: (initial.totalSessions ?? 0) + leftover })}
                >
                  Cộng dồn sang gói mới
                </button>
              </>
            ) : (
              'Để trống nếu chỉ tính theo thời hạn.'
            )
          }
        />
        {draft.totalSessions !== null && (
          <NumberField
            label="Đã tập trước khi điểm danh bằng ứng dụng"
            suffix="buổi"
            value={draft.usedBefore}
            onChange={(usedBefore) => set({ usedBefore: usedBefore ?? 0 })}
          />
        )}
        <MoneyField
          label="Giá gói"
          value={listPrice}
          onChange={(price) => applyPrice(price, draft.discount)}
        />
        <NumberField
          label="Giảm giá"
          suffix="%"
          max={100}
          value={Math.round(draft.discount * 1000) / 10}
          onChange={(percent) => applyPrice(listPrice, (percent ?? 0) / 100)}
        />
        <MoneyField
          label="Số tiền thực thu"
          value={draft.amount}
          onChange={(amount) => set({ amount })}
        />
        <Toggle
          label={
            paidOn
              ? `Tính vào doanh thu ${formatMonth(monthOf(paidOn)).toLowerCase()}`
              : 'Tính vào doanh thu'
          }
          hint="Dùng để tính hoa hồng của tháng."
          checked={counted}
          onChange={setCounted}
        />
        {counted && (
          <NumberField
            label="Tỉ lệ hoa hồng"
            suffix="%"
            max={100}
            value={rate === null ? null : Math.round(rate * 1000) / 10}
            onChange={(percent) => setRate(percent === null ? null : percent / 100)}
          />
        )}
        <TextArea label="Ghi chú" value={draft.note} onChange={(note) => set({ note })} />
        <button type="submit" className="button primary">
          {isNew ? 'Ghi đóng tiền' : 'Lưu thay đổi'}
        </button>
        {!isNew && (
          <button type="button" className="button danger-text" onClick={() => void remove()}>
            Xoá lần đóng tiền
          </button>
        )}
      </form>
    </Page>
  );
}
