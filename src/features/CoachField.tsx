import { Field } from '../ui/fields';
import { useAppData } from './AppData';

/** Ô chọn HLV. Phòng tập chỉ có một HLV thì không cần hỏi. */
export function CoachField({
  label = 'Huấn luyện viên',
  value,
  onChange,
}: {
  label?: string;
  value: string;
  onChange(coachId: string): void;
}) {
  const { coaches } = useAppData();
  const options = coaches.filter((coach) => !coach.archived || coach.id === value);
  if (options.length < 2) return null;
  return (
    <Field label={label}>
      {(id) => (
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((coach) => (
            <option key={coach.id} value={coach.id}>
              {coach.name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
