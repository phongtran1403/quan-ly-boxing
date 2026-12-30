import { useSyncExternalStore } from 'react';
import { getInstallMode, subscribeInstall, type InstallMode } from '../../platform/install';

export function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribeInstall, getInstallMode);
}
