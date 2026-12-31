import { isMonthLocked } from '../../domain/commission';
import { useAppData } from '../AppData';

/** HLV chỉ sửa được lần đóng tiền do mình ghi, khi tháng đó chưa chốt. */
export function useCanEditPackage(packageId: string): boolean {
  const { access, allows, books } = useAppData();
  if (access.isAdmin) return true;
  const linked = books.revenues.find((row) => row.packageId === packageId);
  return (
    allows('packages') &&
    linked?.coachId === access.coachId &&
    !isMonthLocked(books.payrolls, linked.month, linked.coachId)
  );
}
