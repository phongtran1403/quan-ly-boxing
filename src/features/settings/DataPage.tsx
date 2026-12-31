import { Link } from 'wouter';
import { db } from '../../data';
import { createBackup, parseBackup, restoreBackup } from '../../data/backup';
import { formatDate, type ISODate } from '../../domain/dates';
import { saveFile } from '../../platform/files';
import { customerTables, trainingTables } from '../../reports/tables';
import { useFeedback } from '../../ui/Feedback';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { useAction } from '../useAction';

export function DataPage() {
  const { toast, confirm } = useFeedback();
  const { run, isBusy } = useAction();
  const { today, ...data } = useAppData();

  const exportExcel = async () => {
    const { exportWorkbook } = await import('../../excel/exportWorkbook');
    const tables = [...customerTables(data), ...trainingTables(data)];
    await saveFile(await exportWorkbook(tables), fileName('so-boxing', today, 'xlsx'));
  };

  const backup = async () => {
    const content = new Blob([await createBackup(db)], { type: 'application/json' });
    await saveFile(content, fileName('sao-luu-so-boxing', today, 'json'));
  };

  const restore = async (file: File) => {
    const parsed = parseBackup(await file.text());
    const accepted = await confirm({
      title: 'Khôi phục bản sao lưu?',
      message: `Sổ sẽ trở về đúng như ngày ${formatDate(parsed.createdAt.slice(0, 10))}, gồm ${parsed.tables.members?.length ?? 0} học viên. Những gì thêm hoặc sửa sau ngày đó sẽ mất.`,
      action: 'Khôi phục',
      danger: true,
    });
    if (!accepted) return;
    await restoreBackup(db, parsed);
    toast('Đã khôi phục bản sao lưu.');
  };

  return (
    <Page title="Dữ liệu và sao lưu" backTo="/settings">
      <Section title="Excel">
        <div className="button-grid">
          <Link href="/settings/import" className="button">
            Nhập từ Excel
          </Link>
          <button
            type="button"
            className="button"
            disabled={isBusy}
            onClick={() => void run(exportExcel)}
          >
            Xuất ra Excel
          </button>
        </div>
      </Section>
      <Section title="Bản sao lưu">
        <p className="hint">
          Một file chứa toàn bộ sổ. Giữ ở nơi khác điện thoại để phòng khi cần lấy lại số liệu cũ.
        </p>
        <div className="button-grid">
          <button
            type="button"
            className="button"
            disabled={isBusy}
            onClick={() => void run(backup)}
          >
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
    </Page>
  );
}

function fileName(prefix: string, date: ISODate, extension: string): string {
  return `${prefix}-${date}.${extension}`;
}
