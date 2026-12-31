import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { db, repository } from '../../data';
import { createBackup, parseBackup, restoreBackup } from '../../data/backup';
import { newId } from '../../data/repository';
import { formatDate, WEEKDAYS, weekdayLong, type ISODate } from '../../domain/dates';
import type { Shift } from '../../domain/schema';
import { saveFile } from '../../platform/files';
import { syncSession } from '../../sync/session';
import { useFeedback } from '../../ui/Feedback';
import { Field, NumberField, TextField } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { InstallGuide } from './InstallGuide';
import { describeSyncState, useSyncState } from './useSyncState';

export function SettingsPage() {
  return (
    <Page title="Cài đặt" backTo="/">
      <InstallGuide />
      <DataSection />
      <RulesSection />
      <ShiftsSection />
      <WeekFocusSection />
      <WipeSection />
      <p className="version">Sổ Boxing {__APP_VERSION__}</p>
    </Page>
  );
}

function MenuLink({ href, label, detail }: { href: string; label: string; detail?: ReactNode }) {
  return (
    <li className="row">
      <Link href={href} className="row-main">
        <span className="member-name">{label}</span>
        {detail && <span className="row-detail">{detail}</span>}
      </Link>
      <ChevronRight className="row-arrow" aria-hidden />
    </li>
  );
}

function DataSection() {
  const { toast, confirm } = useFeedback();
  const { views, revenues, payrolls, attendance, lessons, exercises, today } = useAppData();
  const sync = describeSyncState(useSyncState());

  const run = async (task: () => Promise<void>) => {
    try {
      await task();
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : 'Không làm được, hãy thử lại.');
    }
  };

  const exportExcel = async () => {
    const { exportWorkbook } = await import('../../excel/exportWorkbook');
    await saveFile(
      await exportWorkbook({ views, revenues, payrolls, attendance, lessons, exercises }),
      fileName('so-boxing', today, 'xlsx'),
    );
  };

  const backup = async () => {
    const content = new Blob([await createBackup(db)], { type: 'application/json' });
    await saveFile(content, fileName('sao-luu-so-boxing', today, 'json'));
  };

  const restore = async (file: File) => {
    const parsed = parseBackup(await file.text());
    const accepted = await confirm({
      title: 'Khôi phục bản sao lưu?',
      message: `Sổ sẽ trở về đúng như ngày ${formatDate(parsed.createdAt.slice(0, 10))}, gồm ${parsed.tables.members.length} học viên. Những gì thêm hoặc sửa sau ngày đó sẽ mất.`,
      action: 'Khôi phục',
      danger: true,
    });
    if (!accepted) return;
    await restoreBackup(db, parsed);
    toast('Đã khôi phục bản sao lưu.');
  };

  return (
    <Section title="Dữ liệu">
      <ul className="list">
        <MenuLink
          href="/settings/sync"
          label="Đồng bộ nhiều máy"
          detail={<span className={`sync ${sync.tone}`}>{sync.text}</span>}
        />
        <MenuLink href="/settings/import" label="Nhập từ Excel" />
      </ul>
      <div className="button-grid">
        <button type="button" className="button" onClick={() => void run(exportExcel)}>
          Xuất ra Excel
        </button>
        <button type="button" className="button" onClick={() => void run(backup)}>
          Tạo bản sao lưu
        </button>
        <label className="button file-button">
          Khôi phục bản sao lưu
          <input
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void run(() => restore(file));
            }}
          />
        </label>
      </div>
    </Section>
  );
}

function fileName(prefix: string, date: ISODate, extension: string): string {
  return `${prefix}-${date}.${extension}`;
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

function WipeSection() {
  const { toast, confirm } = useFeedback();
  const sync = useSyncState();
  const wipe = async () => {
    const accepted = await confirm({
      title: 'Xoá hết dữ liệu trên máy này?',
      message:
        sync.state === 'signed-in'
          ? 'Đồng bộ sẽ được đăng xuất. Dữ liệu trên máy chủ và các máy khác không bị ảnh hưởng.'
          : 'Dữ liệu chỉ có trên máy này nên sẽ mất hẳn. Hãy tạo bản sao lưu trước.',
      action: 'Xoá hết',
      danger: true,
    });
    if (!accepted) return;
    await syncSession.signOut();
    await repository.wipeLocal();
    toast('Đã xoá dữ liệu trên máy này.');
  };
  return (
    <button type="button" className="button danger-text" onClick={() => void wipe()}>
      Xoá dữ liệu trên máy này
    </button>
  );
}
