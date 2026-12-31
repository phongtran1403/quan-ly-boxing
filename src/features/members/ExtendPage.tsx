import { Check } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { repository } from '../../data';
import { addDays, formatDate } from '../../domain/dates';
import {
  canExtend,
  extensionBatches,
  isExtendedByDefault,
  type ExtensionBatch,
} from '../../domain/extension';
import type { MemberView } from '../../domain/membership';
import { useFeedback } from '../../ui/Feedback';
import { NumberField, TextField } from '../../ui/fields';
import { MemberName, StatusText } from '../../ui/member';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { useAction } from '../useAction';

/** Nghỉ lễ thì dời ngày kết thúc cho nhiều người trong một lượt, HLV chọn ai được cộng. */
export function ExtendPage() {
  const { views, today } = useAppData();
  const { toast } = useFeedback();
  const { run, isBusy } = useAction();
  const [days, setDays] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(views.filter(isExtendedByDefault).map((view) => view.member.id)),
  );

  const choices = views.filter(canExtend);
  const selected = choices.filter((view) => chosen.has(view.member.id));
  const withoutEnd = views.filter((view) => !view.member.archived && !canExtend(view));
  const isAllChosen = selected.length === choices.length;

  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!days) {
      toast('Hãy ghi số ngày cần cộng.');
      return;
    }
    const packageIds = selected.flatMap((view) => (view.current ? [view.current.id] : []));
    const saved = await run(() =>
      repository.extendPackages(packageIds, { on: today, days, reason: reason.trim() }),
    );
    if (!saved) return;
    toast(`Đã cộng ${days} ngày cho ${packageIds.length} người.`);
    setDays(null);
    setReason('');
  };

  return (
    <Page title="Cộng ngày" subtitle="Dời ngày kết thúc cho nhiều người" backTo="/members">
      <form className="form" onSubmit={(event) => void submit(event)}>
        <div className="pair">
          <NumberField
            label="Số ngày cộng"
            suffix="ngày"
            max={365}
            value={days}
            onChange={(value) => setDays(value && Math.round(value))}
          />
          <TextField
            label="Lý do"
            placeholder="Nghỉ lễ"
            autoComplete="off"
            value={reason}
            onChange={setReason}
          />
        </div>
        <Section
          title="Ai được cộng?"
          aside={
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setChosen(new Set(isAllChosen ? [] : choices.map((view) => view.member.id)))
              }
            >
              {isAllChosen ? 'Bỏ chọn hết' : 'Chọn hết'}
            </button>
          }
        >
          <ul className="list">
            {choices.map((view) => (
              <ChoiceRow
                key={view.member.id}
                view={view}
                days={days ?? 0}
                isChosen={chosen.has(view.member.id)}
                onToggle={() => toggle(view.member.id)}
              />
            ))}
            {choices.length === 0 && <li className="empty-line">Chưa có ai để cộng ngày.</li>}
          </ul>
          {withoutEnd.length > 0 && (
            <p className="hint">
              Không có ngày kết thúc nên không cần cộng:{' '}
              {withoutEnd.map((view) => view.member.name).join(', ')}.
            </p>
          )}
        </Section>
        <button
          type="submit"
          className="button primary sticky"
          disabled={isBusy || selected.length === 0}
        >
          Cộng {days ? `${days} ngày` : 'ngày'} cho {selected.length} người
        </button>
      </form>
      <History />
    </Page>
  );
}

function ChoiceRow({
  view,
  days,
  isChosen,
  onToggle,
}: {
  view: MemberView;
  days: number;
  isChosen: boolean;
  onToggle(): void;
}) {
  const endOn = view.current?.endOn ?? '';
  return (
    <li className="row">
      <button
        type="button"
        role="checkbox"
        aria-checked={isChosen}
        className="check-row"
        onClick={onToggle}
      >
        <span className="check-mark">{isChosen && <Check aria-hidden />}</span>
        <span className="check-body">
          <MemberName view={view} />
          <span className="row-detail">
            <span>
              {formatDate(endOn)}
              {isChosen && days > 0 && <strong> → {formatDate(addDays(endOn, days))}</strong>}
            </span>
            {view.status === 'expired' && <StatusText view={view} />}
          </span>
        </span>
      </button>
    </li>
  );
}

function History() {
  const { views } = useAppData();
  const { confirm, toast } = useFeedback();
  const { run, isBusy } = useAction();
  const batches = extensionBatches(views.flatMap((view) => view.packages));
  if (batches.length === 0) return null;

  const undo = async ({ id, days, packageIds }: ExtensionBatch) => {
    const accepted = await confirm({
      title: 'Bỏ lần cộng ngày này?',
      message: `Ngày kết thúc của ${packageIds.length} người sẽ lùi lại ${days} ngày.`,
      action: 'Bỏ lần cộng này',
      danger: true,
    });
    if (accepted && (await run(() => repository.undoExtension(id)))) toast('Đã bỏ lần cộng ngày.');
  };

  return (
    <Section title="Các lần đã cộng">
      <ul className="list">
        {batches.map((batch) => (
          <li key={batch.id} className="row">
            <div className="row-main">
              <span className="member-name">
                +{batch.days} ngày{batch.reason && `, ${batch.reason}`}
              </span>
              <span className="row-detail">
                {formatDate(batch.on)} · {batch.packageIds.length} người
              </span>
            </div>
            <button
              type="button"
              className="button small"
              disabled={isBusy}
              onClick={() => void undo(batch)}
            >
              Bỏ
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
