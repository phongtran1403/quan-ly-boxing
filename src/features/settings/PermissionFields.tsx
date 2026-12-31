import {
  DEFAULT_PERMISSIONS,
  PERMISSIONS,
  type Account,
  type Permission,
} from '../../domain/access';
import { NumberField, Toggle } from '../../ui/fields';

export type Grants = Pick<Account, 'admin' | 'rate' | 'permissions'>;

export function defaultGrants(rate: number): Grants {
  return { admin: false, rate, permissions: DEFAULT_PERMISSIONS };
}

/** Chọn một tài khoản được làm gì trong ứng dụng. */
export function PermissionFields({
  value,
  onChange,
}: {
  value: Grants;
  onChange(value: Grants): void;
}) {
  const { admin, rate, permissions } = value;
  return (
    <fieldset className="group-box">
      <legend>Được phép</legend>
      <p className="hint">
        HLV luôn xem được học viên, giáo án và sổ hoa hồng của mình, ghi khoản chi, duyệt khoản trừ
        và xác nhận đã nhận tiền.
      </p>
      {!admin &&
        (Object.keys(PERMISSIONS) as Permission[]).map((permission) => (
          <Toggle
            key={permission}
            label={PERMISSIONS[permission].label}
            hint={PERMISSIONS[permission].hint}
            checked={permissions[permission]}
            onChange={(checked) =>
              onChange({ ...value, permissions: { ...permissions, [permission]: checked } })
            }
          />
        ))}
      {!admin && permissions.packages && (
        <NumberField
          label="Tỉ lệ hoa hồng"
          suffix="%"
          max={100}
          value={Math.round(rate * 1000) / 10}
          onChange={(percent) => onChange({ ...value, rate: (percent ?? 0) / 100 })}
        />
      )}
      <Toggle
        label="Toàn quyền như quản trị"
        hint="Thấy và sửa được mọi thứ, kể cả hoa hồng của HLV khác và phân quyền."
        checked={admin}
        onChange={(checked) => onChange({ ...value, admin: checked })}
      />
    </fieldset>
  );
}
