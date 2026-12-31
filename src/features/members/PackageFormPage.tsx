import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import { firstOpenMonth, isMonthLocked, suggestedRate } from '../../domain/commission';
import { formatDate, formatMonth, monthOf } from '../../domain/dates';
import { countingStart, renewalEnd, type MemberView } from '../../domain/membership';
import { formatMoney, formatPercent } from '../../domain/money';
import type { Draft, Package, Revenue } from '../../domain/schema';
import { useFeedback } from '../../ui/Feedback';
import { Chips, DateField, MoneyField, NumberField, TextArea, Toggle } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';
import { CoachField } from '../CoachField';
import { useAction } from '../useAction';
import { useCanEditPackage } from './useCanEditPackage';

const DURATIONS = [1, 2, 3, 6];
const TICKET_SIZES = [10, 12, 15, 20, 24, 30];
const NO_END = 0;

export function NewPackagePage({ memberId }: { memberId: string }) {
  const { viewById, today } = useAppData();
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
      extensions: [],
    };
  });
  if (!view || !initial) return <Redirect to="/members" replace />;
  return <PackageForm view={view} initial={initial} isNew />;
}

export function EditPackagePage({ memberId, id }: { memberId: string; id: string }) {
  const { viewById, books } = useAppData();
  const canEdit = useCanEditPackage(id);
  const view = viewById.get(memberId);
  const item = view?.packages.find((candidate) => candidate.id === id);
  if (!view || !item || !canEdit) return <Redirect to={`/members/${memberId}`} replace />;
  const linked = books.revenues.find((row) => row.packageId === id) ?? null;
  return <PackageForm view={view} initial={item} linked={linked} />;
}

/** Giá trước giảm, suy ngược từ số tiền thực thu và làm tròn đến nghìn đồng. */
function listPriceOf({ amount, discount }: Pick<Package, 'amount' | 'discount'>): number | null {
  if (amount === null || discount >= 1) return amount;
  return discount > 0 ? Math.round(amount / (1 - discount) / 1000) * 1000 : amount;
}

/** Khoản hoa hồng đi kèm lần đóng tiền. */
interface Commission {
  isCounted: boolean;
  coachId: string;
  rate: number;
}

interface PackageFormProps {
  view: MemberView;
  initial: Draft<Package>;
  /** Khoản thu đang gắn với lần đóng tiền này. */
  linked?: Revenue | null;
  isNew?: boolean;
}

function PackageForm({ view, initial, linked = null, isNew = false }: PackageFormProps) {
  const { access, books, coaches, settings } = useAppData();
  const { member, current } = view;
  const { toast, confirm } = useFeedback();
  const { run, isBusy } = useAction();
  const goBack = useGoBack(`/members/${member.id}`);
  const [draft, setDraft] = useState(initial);
  const [listPrice, setListPrice] = useState(() => listPriceOf(initial));
  const [commission, setCommission] = useState<Commission>(() => {
    if (linked) return { isCounted: true, coachId: linked.coachId, rate: linked.rate };
    if (!access.isAdmin)
      return { isCounted: true, coachId: access.coachId ?? '', rate: access.rate };
    // Khách cũ thì thường vẫn do HLV lần trước phụ trách.
    const previous = books.revenues.find((row) => row.packageId === current?.id);
    const active = coaches.filter((coach) => !coach.archived);
    const coachId = active.some((coach) => coach.id === previous?.coachId)
      ? (previous?.coachId ?? '')
      : (active[0]?.id ?? '');
    return {
      isCounted: isNew,
      coachId,
      rate: suggestedRate(books.revenues, coachId, settings.defaultRate),
    };
  });
  const isSettled = linked !== null && isMonthLocked(books.payrolls, linked.month, linked.coachId);
  const set = (patch: Partial<Draft<Package>>) => setDraft({ ...draft, ...patch });

  const applyPrice = (price: number | null, discount: number) => {
    setListPrice(price);
    set({ discount, amount: price === null ? null : Math.round(price * (1 - discount)) });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { isCounted, coachId, rate } = commission;
    const countFrom = isNew && countingStart(view);
    const saved = await run(async () => {
      await repository.savePackage(
        { ...draft, ...(countFrom && { countFrom }) },
        member.name,
        isSettled ? undefined : isCounted ? { coachId, rate } : null,
      );
      // Khách cũ đóng tiền lại nghĩa là đã tập lại.
      if (isNew && member.archived)
        await repository.save('members', { ...member, archived: false });
    });
    if (!saved) return;
    toast(isNew ? `Đã ghi đóng tiền cho ${member.name}.` : 'Đã lưu thay đổi.');
    goBack();
  };

  const remove = async () => {
    const accepted = await confirm({
      title: 'Xoá lần đóng tiền này?',
      message: isSettled
        ? 'Khoản thu đi kèm thuộc tháng đã chốt nên vẫn được giữ trong sổ hoa hồng.'
        : 'Khoản thu đi kèm (nếu có) cũng bị xoá, hoa hồng của tháng sẽ giảm theo.',
      action: 'Xoá lần đóng tiền',
      danger: true,
    });
    if (!accepted || !(await run(() => repository.removePackage(draft.id)))) return;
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
        <TermFields view={view} draft={draft} isNew={isNew} onChange={set} />
        <MoneyField
          label="Giá gói"
          value={listPrice}
          onChange={(price) => applyPrice(price, draft.discount)}
        />
        <div className="pair">
          <NumberField
            label="Giảm giá"
            suffix="%"
            max={100}
            value={Math.round(draft.discount * 1000) / 10}
            onChange={(percent) => applyPrice(listPrice, (percent ?? 0) / 100)}
          />
          <MoneyField
            label="Thực thu"
            value={draft.amount}
            onChange={(amount) => set({ amount })}
          />
        </div>
        {isSettled ? (
          <p className="hint">
            Khoản thu này thuộc {formatMonth(linked.month).toLowerCase()} đã nhận tiền, nên hoa hồng
            không đổi dù sửa ở đây.
          </p>
        ) : (
          <CommissionFields draft={draft} value={commission} onChange={setCommission} />
        )}
        <TextArea label="Ghi chú" value={draft.note} onChange={(note) => set({ note })} />
        <button type="submit" className="button primary" disabled={isBusy}>
          {isNew ? 'Ghi đóng tiền' : 'Lưu thay đổi'}
        </button>
        {!isNew && access.isAdmin && (
          <button type="button" className="button danger-text" onClick={() => void remove()}>
            Xoá lần đóng tiền
          </button>
        )}
      </form>
    </Page>
  );
}

/** Gói theo tháng thì cần ngày hết hạn; vé tích thì cần số buổi, có thể kèm hạn dùng. */
function TermFields({
  view,
  draft,
  isNew,
  onChange,
}: {
  view: MemberView;
  draft: Draft<Package>;
  isNew: boolean;
  onChange(patch: Partial<Draft<Package>>): void;
}) {
  const { paidOn, endOn, totalSessions } = draft;
  // Nhớ số buổi để bấm nhầm loại rồi bấm lại không phải nhập lần nữa.
  const [ticketSize, setTicketSize] = useState(totalSessions ?? view.current?.totalSessions ?? 12);
  const [isTicket, setIsTicket] = useState(totalSessions !== null);

  const previousEnd = isNew ? (view.current?.endOn ?? null) : null;
  const durations = paidOn
    ? DURATIONS.filter((count) => renewalEnd(paidOn, count, previousEnd) === endOn)
    : [];
  const carriesOver = previousEnd !== null && paidOn !== null && previousEnd > paidOn;
  const leftover = isNew ? Math.max(0, view.sessionsLeft ?? 0) : 0;

  const resize = (size: number | null) => {
    if (size) setTicketSize(size);
    onChange({ totalSessions: size || null });
  };
  const switchKind = (next: boolean) => {
    setIsTicket(next);
    onChange(
      next
        ? { totalSessions: ticketSize }
        : {
            totalSessions: null,
            usedBefore: 0,
            endOn: endOn ?? (paidOn && renewalEnd(paidOn, 1, previousEnd)),
          },
    );
  };

  return (
    <>
      <Chips
        even
        label="Loại gói"
        options={[
          { value: 0, label: 'Theo tháng' },
          { value: 1, label: 'Vé tích' },
        ]}
        selected={[isTicket ? 1 : 0]}
        onSelect={(value) => switchKind(value === 1)}
      />
      {isTicket && (
        <div className="field-group">
          <NumberField
            label="Số buổi trên vé"
            suffix="buổi"
            value={totalSessions}
            onChange={resize}
            hint={
              leftover > 0 ? (
                <>
                  Vé cũ còn {leftover.toLocaleString('vi-VN')} buổi chưa tập.{' '}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => resize(ticketSize + leftover)}
                  >
                    Cộng dồn sang vé mới
                  </button>
                </>
              ) : (
                'Đi tập ngày nào thì tích ngày đó, hết ô là hết vé.'
              )
            }
          />
          <Chips
            even
            label="Số buổi thường dùng"
            options={TICKET_SIZES.map((value) => ({ value, label: String(value) }))}
            selected={totalSessions ? [totalSessions] : []}
            onSelect={(size) => resize(size)}
          />
        </div>
      )}
      <DateField
        label="Ngày đóng tiền"
        value={paidOn}
        required={isNew}
        onChange={(value) =>
          onChange({
            paidOn: value,
            // Đang chọn theo tháng thì hạn mới chạy theo ngày đóng.
            ...(value && durations[0] && { endOn: renewalEnd(value, durations[0], previousEnd) }),
          })
        }
      />
      <div className="field-group">
        <DateField
          label={isTicket ? 'Vé dùng đến ngày' : 'Ngày hết hạn'}
          value={endOn}
          required={isNew && !isTicket}
          onChange={(value) => onChange({ endOn: value })}
          hint={
            carriesOver
              ? `Gói cũ còn hạn đến ${formatDate(previousEnd)}, thời gian mới được cộng nối tiếp.`
              : isTicket && 'Để trống nếu vé không có hạn dùng.'
          }
        />
        {paidOn && (
          <Chips
            label="Thời hạn"
            even
            options={[
              ...DURATIONS.map((value) => ({ value, label: `${value} tháng` })),
              ...(isTicket ? [{ value: NO_END, label: 'Không hạn' }] : []),
            ]}
            selected={endOn === null ? [NO_END] : durations}
            onSelect={(count) =>
              onChange({
                endOn: count === NO_END ? null : renewalEnd(paidOn, count, previousEnd),
              })
            }
          />
        )}
      </div>
      {isTicket && !isNew && (
        <NumberField
          label="Đã tập trước khi tích bằng ứng dụng"
          suffix="buổi"
          value={draft.usedBefore}
          onChange={(usedBefore) => onChange({ usedBefore: usedBefore ?? 0 })}
        />
      )}
    </>
  );
}

function CommissionFields({
  draft,
  value,
  onChange,
}: {
  draft: Draft<Package>;
  value: Commission;
  onChange(value: Commission): void;
}) {
  const { access, books, settings } = useAppData();
  const { isCounted, coachId, rate } = value;
  const month =
    draft.paidOn && formatMonth(firstOpenMonth(books.payrolls, monthOf(draft.paidOn), coachId));
  const earned = formatMoney((draft.amount ?? 0) * rate);

  if (!access.isAdmin)
    return (
      <p className="hint">
        Hoa hồng của bạn: {formatPercent(rate)} = {earned}
        {month && `, tính vào ${month.toLowerCase()}`}.
      </p>
    );
  return (
    <>
      <Toggle
        label={month ? `Tính hoa hồng ${month.toLowerCase()}` : 'Tính hoa hồng'}
        checked={isCounted}
        onChange={(checked) => onChange({ ...value, isCounted: checked })}
      />
      {isCounted && (
        <>
          <CoachField
            label="Hoa hồng của"
            value={coachId}
            onChange={(next) =>
              onChange({
                ...value,
                coachId: next,
                rate: suggestedRate(books.revenues, next, settings.defaultRate),
              })
            }
          />
          <NumberField
            label="Tỉ lệ hoa hồng"
            suffix="%"
            max={100}
            value={Math.round(rate * 1000) / 10}
            onChange={(percent) => onChange({ ...value, rate: (percent ?? 0) / 100 })}
            hint={`Hoa hồng: ${earned}`}
          />
        </>
      )}
    </>
  );
}
