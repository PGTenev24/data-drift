/** Събитието „beforeinstallprompt“ на Chrome — не е в стандартните типове. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstallEvent(): InstallPromptEvent | null {
  return deferred;
}

export function setInstallEvent(event: InstallPromptEvent | null) {
  deferred = event;
  emit();
}
