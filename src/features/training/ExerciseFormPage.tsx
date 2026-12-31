import { useId, useState, type FormEvent } from 'react';
import { Redirect, useLocation } from 'wouter';
import { repository } from '../../data';
import { newId } from '../../data/repository';
import type { Draft, Exercise } from '../../domain/schema';
import { EXERCISE_KINDS, LEVELS, type ExerciseKind } from '../../domain/training';
import { useFeedback } from '../../ui/Feedback';
import { Chips, Field, TextArea, TextField } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';

export function NewExercisePage({ kind }: { kind: string }) {
  const { exercises } = useAppData();
  const [initial] = useState<Draft<Exercise>>(() => ({
    id: newId(),
    kind: kind in EXERCISE_KINDS ? (kind as ExerciseKind) : 'technique',
    title: '',
    group: '',
    equipment: '',
    level: '',
    description: '',
    order: exercises.reduce((max, item) => Math.max(max, item.order + 1), 0),
  }));
  return <ExerciseForm initial={initial} isNew />;
}

export function EditExercisePage({ id }: { id: string }) {
  const exercise = useAppData().exercises.find((item) => item.id === id);
  if (!exercise) return <Redirect to="/training/library" replace />;
  return <ExerciseForm initial={exercise} />;
}

function ExerciseForm({ initial, isNew = false }: { initial: Draft<Exercise>; isNew?: boolean }) {
  const { exercises } = useAppData();
  const { toast, confirm } = useFeedback();
  const [, navigate] = useLocation();
  const goBack = useGoBack(`/training/library/${initial.kind}`);
  const [draft, setDraft] = useState(initial);
  const set = (patch: Partial<Draft<Exercise>>) => setDraft({ ...draft, ...patch });
  /** Thay trang nhập bằng danh sách đúng loại, vì không còn bài nào để quay lại xem. */
  const showList = (kind: ExerciseKind) => navigate(`/training/library/${kind}`, { replace: true });
  const sameKind = exercises.filter((item) => item.kind === draft.kind);
  const hasLevel = draft.kind === 'pair' || draft.kind === 'trio';
  const hasEquipment = draft.kind === 'strength';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    await repository.save('exercises', {
      ...draft,
      title,
      group: draft.group.trim(),
      equipment: hasEquipment ? draft.equipment.trim() : '',
      level: hasLevel ? draft.level : '',
      description: draft.description.trim(),
    });
    toast('Đã lưu bài tập.');
    if (isNew) showList(draft.kind);
    else goBack();
  };

  const remove = async () => {
    const accepted = await confirm({
      title: 'Xoá bài tập này?',
      message: `${initial.title}. Giáo án đã chèn bài này không bị ảnh hưởng.`,
      action: 'Xoá bài tập',
      danger: true,
    });
    if (!accepted) return;
    await repository.remove('exercises', [initial.id]);
    toast('Đã xoá bài tập.');
    showList(initial.kind);
  };

  return (
    <Page
      title={isNew ? 'Thêm bài tập' : 'Sửa bài tập'}
      backTo={`/training/library/${initial.kind}`}
    >
      <form className="form" onSubmit={(event) => void submit(event)}>
        <Field label="Loại">
          {(id) => (
            <select
              id={id}
              value={draft.kind}
              onChange={(event) => set({ kind: event.target.value as ExerciseKind })}
            >
              {Object.entries(EXERCISE_KINDS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <TextField
          label="Tên bài"
          required
          autoComplete="off"
          value={draft.title}
          onChange={(title) => set({ title })}
        />
        <SuggestField
          label={hasEquipment ? 'Nhóm cơ' : 'Nhóm'}
          value={draft.group}
          suggestions={sameKind.map((item) => item.group)}
          onChange={(group) => set({ group })}
        />
        {hasEquipment && (
          <SuggestField
            label="Dụng cụ"
            value={draft.equipment}
            suggestions={sameKind.map((item) => item.equipment)}
            onChange={(equipment) => set({ equipment })}
          />
        )}
        {hasLevel && (
          <Chips
            even
            label="Độ khó"
            options={(Object.keys(LEVELS) as (keyof typeof LEVELS)[]).map((value) => ({
              value,
              label: LEVELS[value],
            }))}
            selected={draft.level ? [draft.level] : []}
            onSelect={(level) => set({ level: level === draft.level ? '' : level })}
          />
        )}
        <TextArea
          label="Cách tập"
          rows={draft.kind === 'guide' ? 14 : 6}
          value={draft.description}
          onChange={(description) => set({ description })}
        />
        <button type="submit" className="button primary">
          Lưu bài tập
        </button>
        {!isNew && (
          <button type="button" className="button danger-text" onClick={() => void remove()}>
            Xoá bài tập
          </button>
        )}
      </form>
    </Page>
  );
}

/** Ô chữ có gợi ý từ những gì đã dùng, để không sinh ra hai nhóm gần giống nhau. */
function SuggestField({
  label,
  value,
  suggestions,
  onChange,
}: {
  label: string;
  value: string;
  suggestions: readonly string[];
  onChange(value: string): void;
}) {
  const listId = useId();
  return (
    <>
      <TextField label={label} autoComplete="off" list={listId} value={value} onChange={onChange} />
      <datalist id={listId}>
        {[...new Set(suggestions.filter(Boolean))].map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  );
}
