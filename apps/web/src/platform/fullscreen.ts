export type FullscreenMode = 'native' | 'page' | null;
type OrientationLock = ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> };
type WebKitElement = HTMLElement & { webkitRequestFullscreen?: () => void };
type WebKitDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };

export function createFullscreenController(element: HTMLElement, onChange: (mode: FullscreenMode) => void,
  { landscape = false, canDismiss = () => true }: { landscape?: boolean; canDismiss?: () => boolean } = {}) {
  const doc = element.ownerDocument as WebKitDocument;
  const browser = doc.defaultView!;
  const orientation = browser.screen.orientation as OrientationLock | undefined;
  let mode: FullscreenMode = null;
  let previousOverflow: string | undefined;
  let disposed = false, pending = false, locked = false;
  let lockAttempt = 0;
  const fullscreenElement = () => doc.fullscreenElement ?? doc.webkitFullscreenElement;

  function releaseOrientation() {
    lockAttempt++;
    if (locked) orientation?.unlock?.();
    locked = false;
  }

  function change(next: FullscreenMode) {
    if (disposed || next === mode) return;
    if (!next) releaseOrientation();
    if (mode === 'page' && previousOverflow !== undefined) {
      doc.body.style.overflow = previousOverflow;
      previousOverflow = undefined;
    }
    if (next === 'page') {
      previousOverflow = doc.body.style.overflow;
      doc.body.style.overflow = 'hidden';
    }
    mode = next;
    onChange(mode);
  }

  function sync() {
    if (fullscreenElement() === element && mode !== 'native') {
      change('native');
      void lockLandscape();
    } else if (fullscreenElement() !== element && mode === 'native') change(null);
  }

  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && mode === 'page' && !event.defaultPrevented && canDismiss()) change(null);
  }

  async function lockLandscape() {
    if (!landscape || !browser.matchMedia('(any-pointer: coarse)').matches || !orientation?.lock) return;
    const attempt = ++lockAttempt;
    try {
      await orientation.lock('landscape');
      if (disposed || !mode || lockAttempt !== attempt) orientation.unlock?.();
      else locked = true;
    } catch {
      // Some browsers require physical rotation, where the portrait hint is visible.
    }
  }

  async function toggle() {
    if (pending || disposed) return;
    if (mode === 'page') { change(null); return; }
    pending = true;
    try {
      if (fullscreenElement() === element) {
        try {
          if (doc.exitFullscreen) await doc.exitFullscreen();
          else doc.webkitExitFullscreen?.();
        } catch { /* The browser can still exit fullscreen with its own control. */ }
        sync();
        return;
      }
      try {
        if (element.requestFullscreen) await element.requestFullscreen();
        else if ((element as WebKitElement).webkitRequestFullscreen) (element as WebKitElement).webkitRequestFullscreen!();
        else throw new Error('Fullscreen unavailable');
        sync();
      } catch {
        change('page');
        void lockLandscape();
      }
    } finally { pending = false; }
  }

  doc.addEventListener('fullscreenchange', sync);
  doc.addEventListener('webkitfullscreenchange', sync);
  browser.addEventListener('keydown', escape);
  return {
    toggle,
    dispose() {
      if (disposed) return;
      change(null);
      disposed = true;
      doc.removeEventListener('fullscreenchange', sync);
      doc.removeEventListener('webkitfullscreenchange', sync);
      browser.removeEventListener('keydown', escape);
    },
  };
}
