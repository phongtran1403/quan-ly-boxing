import { useState } from 'react';
import { describeSyncError } from '../sync/session';
import { useFeedback } from '../ui/Feedback';

/** Chạy một việc có thể thất bại: khoá nút trong lúc chờ, lỗi thì báo bằng tiếng Việt. */
export function useAction(): {
  isBusy: boolean;
  run(task: () => Promise<unknown>): Promise<boolean>;
} {
  const { toast } = useFeedback();
  const [isBusy, setIsBusy] = useState(false);
  const run = async (task: () => Promise<unknown>) => {
    setIsBusy(true);
    try {
      await task();
      return true;
    } catch (cause) {
      toast(describeSyncError(cause));
      return false;
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, run };
}
