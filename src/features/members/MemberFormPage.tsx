import { useState, type FormEvent } from 'react';
import { Redirect, useLocation } from 'wouter';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import { WEEKDAYS, weekdayShort, type Weekday } from '../../domain/dates';
import { formatClock, scheduledDays } from '../../domain/schedule';
import type { Draft, Member, Schedule } from '../../domain/schema';
import { nameKey, normalizePhone } from '../../domain/text';
import { useFeedback } from '../../ui/Feedback';
import { Chips, DateField, Field, TextArea, TextField, Toggle } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';

const EMPTY: Omit<Draft<Member>, 'id'> = {
  name: '',
  phone: '',
  birthday: null,
  schedule: {},
  scheduleNote: '',
  goal: '',
  note: '',
  starred: false,
  archived: false,
};

export function NewMemberPage() {
  return <MemberForm initial={{ id: newId(), ...EMPTY }} isNew />;
}

export function EditMemberPage({ id }: { id: string }) {
  const view = useAppData().viewById.get(id);
  return view ? <MemberForm initial={view.member} /> : <Redirect to="/members" replace />;
}

function MemberForm({ initial, isNew = false }: { initial: Draft<Member>; isNew?: boolean }) {
  const { views, viewById, access, allows } = useAppData();
  const { toast, confirm } = useFeedback();
  const [, navigate] = useLocation();
  const goBack = useGoBack('/members');
  // Giữ một bản nháp duy nhất; mã học viên mới không đổi giữa các lần vẽ lại.
  const [draft, setDraft] = useState(initial);
  const set = (patch: Partial<Draft<Member>>) => setDraft({ ...draft, ...patch });

  const sameName = views.find(
    (view) =>
      view.member.id !== draft.id &&
      draft.name.trim() &&
      nameKey(view.member.name) === nameKey(draft.name),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = draft.name.trim().replace(/\s+/g, ' ');
    if (!name) return;
    await repository.save('members', { ...draft, name, phone: normalizePhone(draft.phone) });
    toast(`Đã lưu ${name}.`);
    if (!isNew) goBack();
  };

  // Lưu xong, khi hồ sơ mới đã có trong kho thì sang bước ghi đóng tiền.
  if (isNew && viewById.has(draft.id))
    return (
      <Redirect
        to={allows('packages') ? `/members/${draft.id}/packages/new` : `/members/${draft.id}`}
        replace
      />
    );

  const remove = async () => {
    const accepted = await confirm({
      title: `Xoá ${initial.name}?`,
      message:
        'Hồ sơ, các gói tập và điểm danh sẽ bị xoá. Doanh thu và hoa hồng các tháng giữ nguyên. Nếu khách chỉ tạm nghỉ, hãy dùng "Chuyển sang Đã nghỉ".',
      action: 'Xoá học viên',
      danger: true,
    });
    if (!accepted) return;
    await repository.removeMember(draft.id);
    toast(`Đã xoá ${initial.name}.`);
    navigate('/members', { replace: true });
  };

  return (
    <Page title={isNew ? 'Thêm học viên' : 'Sửa hồ sơ'} backTo="/members">
      <form className="form" onSubmit={(event) => void submit(event)}>
        <TextField
          label="Tên"
          value={draft.name}
          onChange={(name) => set({ name })}
          required
          autoComplete="off"
          hint={
            sameName &&
            `Đã có học viên tên "${sameName.member.name}". Thêm đặc điểm để dễ phân biệt.`
          }
        />
        <TextField
          label="Số điện thoại"
          type="tel"
          autoComplete="off"
          value={draft.phone}
          onChange={(phone) => set({ phone })}
        />
        <ScheduleEditor schedule={draft.schedule} onChange={(schedule) => set({ schedule })} />
        <TextField
          label="Ghi chú lịch tập"
          placeholder="Ví dụ: 3 buổi linh hoạt"
          value={draft.scheduleNote}
          onChange={(scheduleNote) => set({ scheduleNote })}
        />
        <DateField
          label="Ngày sinh"
          value={draft.birthday}
          onChange={(birthday) => set({ birthday })}
        />
        <TextField
          label="Mong muốn tập luyện"
          list="goals"
          value={draft.goal}
          onChange={(goal) => set({ goal })}
        />
        <datalist id="goals">
          {[...new Set(views.map((view) => view.member.goal).filter(Boolean))].map((goal) => (
            <option key={goal} value={goal} />
          ))}
        </datalist>
        <TextArea label="Ghi chú" value={draft.note} onChange={(note) => set({ note })} />
        <Toggle
          label="Đánh dấu sao"
          checked={draft.starred}
          onChange={(starred) => set({ starred })}
        />
        <button type="submit" className="button primary">
          {isNew && allows('packages') ? 'Lưu và ghi đóng tiền' : 'Lưu hồ sơ'}
        </button>
        {!isNew && access.isAdmin && (
          <button type="button" className="button danger-text" onClick={() => void remove()}>
            Xoá học viên
          </button>
        )}
      </form>
    </Page>
  );
}

const FALLBACK_TIME = '17:30';

function ScheduleEditor({
  schedule,
  onChange,
}: {
  schedule: Schedule;
  onChange(schedule: Schedule): void;
}) {
  const { settings } = useAppData();
  const days = scheduledDays(schedule);
  const times = days.map((day) => schedule[`${day}`] as string);
  const [time, setTime] = useState(times[0] ?? settings.shifts[0]?.start ?? FALLBACK_TIME);
  const [perDay, setPerDay] = useState(new Set(times).size > 1);

  const applyToAll = (value: string) => {
    setTime(value);
    onChange(Object.fromEntries(days.map((day) => [day, value])));
  };
  const toggleDay = (day: Weekday) => {
    const others = Object.entries(schedule).filter(([key]) => key !== String(day));
    onChange(Object.fromEntries(days.includes(day) ? others : [...others, [day, time]]));
  };

  return (
    <fieldset className="schedule-editor">
      <legend>Lịch tập</legend>
      <Chips
        label="Ngày tập"
        even
        options={WEEKDAYS.map((day) => ({ value: day, label: weekdayShort(day) }))}
        selected={days}
        onSelect={toggleDay}
      />
      {perDay ? (
        days.map((day) => (
          <Field key={day} label={`Giờ tập ${weekdayShort(day)}`}>
            {(id) => (
              <input
                id={id}
                type="time"
                required
                value={schedule[`${day}`]}
                onChange={(event) =>
                  event.target.value && onChange({ ...schedule, [day]: event.target.value })
                }
              />
            )}
          </Field>
        ))
      ) : (
        <>
          <Chips
            label="Chọn ca"
            options={settings.shifts.map((shift) => ({
              value: shift.start,
              label: `${shift.name} ${formatClock(shift.start)}`,
            }))}
            selected={[time]}
            onSelect={applyToAll}
          />
          <Field label="Giờ tập">
            {(id) => (
              <input
                id={id}
                type="time"
                required
                value={time}
                onChange={(event) => event.target.value && applyToAll(event.target.value)}
              />
            )}
          </Field>
        </>
      )}
      <Toggle
        label="Mỗi ngày một giờ khác nhau"
        checked={perDay}
        onChange={(value) => {
          setPerDay(value);
          if (!value) applyToAll(time);
        }}
      />
    </fieldset>
  );
}
