import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import { WEEKDAYS, weekdayLong } from '../../domain/dates';
import type { Shift } from '../../domain/schema';
import { Field, NumberField, TextField } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';

export function ClassRulesPage() {
  return (
    <Page title="Ca tập và quy định" backTo="/settings">
      <RulesSection />
      <ShiftsSection />
      <WeekFocusSection />
    </Page>
  );
}

function RulesSection() {
  const { settings } = useAppData();
  // Ô nhập chạy theo bản nháp để không giật chữ trong lúc chờ kho lưu xong.
  const [draft, setDraft] = useState({
    defaultRate: settings.defaultRate,
    warnDays: settings.warnDays,
    warnSessions: settings.warnSessions,
  });
  const change = (patch: Partial<typeof draft>) => {
    setDraft({ ...draft, ...patch });
    void repository.updateSettings(patch);
  };
  return (
    <Section title="Quy định của lớp">
      <div className="form">
        <NumberField
          label="Tỉ lệ hoa hồng mặc định"
          suffix="%"
          max={100}
          value={Math.round(draft.defaultRate * 1000) / 10}
          onChange={(percent) => change({ defaultRate: (percent ?? 0) / 100 })}
        />
        <div className="pair">
          <NumberField
            label="Báo khi còn"
            suffix="ngày"
            value={draft.warnDays}
            onChange={(days) => change({ warnDays: Math.round(days ?? 0) })}
          />
          <NumberField
            label="hoặc còn"
            suffix="buổi"
            value={draft.warnSessions}
            onChange={(count) => change({ warnSessions: Math.round(count ?? 0) })}
          />
        </div>
      </div>
    </Section>
  );
}

function ShiftsSection() {
  const { settings } = useAppData();
  const { shifts } = settings;
  const update = (next: Shift[]) => void repository.updateSettings({ shifts: next });
  const patch = (id: string, change: Partial<Shift>) =>
    update(shifts.map((shift) => (shift.id === id ? { ...shift, ...change } : shift)));

  return (
    <Section title="Ca tập">
      <div className="stack">
        {shifts.map((shift) => (
          <fieldset key={shift.id} className="group-box">
            <legend>{shift.name}</legend>
            <ShiftNameField
              key={shift.name}
              shift={shift}
              onSave={(name) => patch(shift.id, { name })}
            />
            <div className="pair">
              {(['start', 'end'] as const).map((edge) => (
                <Field key={edge} label={edge === 'start' ? 'Bắt đầu' : 'Kết thúc'}>
                  {(id) => (
                    <input
                      id={id}
                      type="time"
                      value={shift[edge]}
                      onChange={(event) =>
                        event.target.value && patch(shift.id, { [edge]: event.target.value })
                      }
                    />
                  )}
                </Field>
              ))}
            </div>
            <button
              type="button"
              className="button danger-text"
              onClick={() => update(shifts.filter((item) => item.id !== shift.id))}
            >
              <Trash2 aria-hidden /> Bỏ ca này
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          className="button"
          onClick={() =>
            update([
              ...shifts,
              { id: newId(), name: `Ca ${shifts.length + 1}`, start: '06:00', end: '07:15' },
            ])
          }
        >
          <Plus aria-hidden /> Thêm ca
        </button>
      </div>
    </Section>
  );
}

function ShiftNameField({ shift, onSave }: { shift: Shift; onSave(name: string): void }) {
  const [name, setName] = useState(shift.name);
  return (
    <TextField
      label="Tên ca"
      value={name}
      onChange={setName}
      onBlur={() => {
        const trimmed = name.trim();
        if (!trimmed) setName(shift.name);
        else if (trimmed !== shift.name) onSave(trimmed);
      }}
    />
  );
}

function WeekFocusSection() {
  const { settings } = useAppData();
  const [draft, setDraft] = useState(settings.weekFocus);
  return (
    <Section title="Nội dung tập trong tuần">
      <div className="form">
        <p className="hint">Quyết định giáo án nào hiện ở màn hình Hôm nay. Để trống nếu nghỉ.</p>
        <div className="pair">
          {WEEKDAYS.map((day) => (
            <TextField
              key={day}
              label={weekdayLong(day)}
              autoComplete="off"
              value={draft[`${day}`] ?? ''}
              onChange={(focus) => setDraft({ ...draft, [day]: focus })}
              onBlur={() => void repository.updateSettings({ weekFocus: draft })}
            />
          ))}
        </div>
      </div>
    </Section>
  );
}
