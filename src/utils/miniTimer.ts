import type { TimerMode } from '../types/desk';
import { formatTime, getModeLabel } from './timer';

export interface MiniTimerState {
  displaySeconds: number;
  mode: TimerMode;
  isRunning: boolean;
  taskTitle: string | null;
}

interface DocPipApi {
  requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
  window?: Window | null;
}

export function isDocumentPipSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { documentPictureInPicture?: DocPipApi }).documentPictureInPicture?.requestWindow);
}

export async function openFloatingMiniTimer(
  initial: MiniTimerState,
  callbacks: {
    onToggleRun: () => void;
    onReset: () => void;
    onClose?: () => void;
  },
): Promise<{
  update: (state: MiniTimerState) => void;
  close: () => void;
} | null> {
  const api = (window as unknown as { documentPictureInPicture?: DocPipApi }).documentPictureInPicture;
  if (!api?.requestWindow) return null;

  const pipWin = await api.requestWindow({ width: 280, height: 156 });
  const doc = pipWin.document;
  doc.title = 'Stilldesk Mini Timer';

  const rootStyle = getComputedStyle(document.documentElement);
  const bg = rootStyle.getPropertyValue('--surface').trim() || '#ffffff';
  const canvas = rootStyle.getPropertyValue('--canvas').trim() || '#f4f7f5';
  const text = rootStyle.getPropertyValue('--text-primary').trim() || '#1a2421';
  const muted = rootStyle.getPropertyValue('--text-secondary').trim() || '#51615b';
  const accent = rootStyle.getPropertyValue('--accent-focus').trim() || '#346656';
  const border = rootStyle.getPropertyValue('--border').trim() || '#dde5e0';

  doc.body.style.cssText = `margin:0;padding:14px 16px;background:${canvas};color:${text};font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;justify-content:space-between;height:100vh;box-sizing:border-box;overflow:hidden;`;

  const card = doc.createElement('div');
  card.style.cssText = `background:${bg};border:1px solid ${border};border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between;height:100%;box-sizing:border-box;`;

  const topRow = doc.createElement('div');
  topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';

  const modeEl = doc.createElement('span');
  modeEl.style.cssText = `font-size:11px;font-weight:600;color:${accent};letter-spacing:0.01em;`;

  const taskEl = doc.createElement('span');
  taskEl.style.cssText = `font-size:11px;color:${muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;`;

  topRow.append(modeEl, taskEl);

  const timeEl = doc.createElement('div');
  timeEl.style.cssText = `font-size:38px;font-weight:600;letter-spacing:-0.03em;font-variant-numeric:tabular-nums;text-align:center;font-family:ui-monospace,monospace;line-height:1.1;margin:4px 0;`;

  const btnRow = doc.createElement('div');
  btnRow.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;';

  const toggleBtn = doc.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.style.cssText = `border:none;border-radius:10px;background:${accent};color:#ffffff;font-size:12px;font-weight:600;padding:6px 18px;cursor:pointer;`;
  toggleBtn.addEventListener('click', callbacks.onToggleRun);

  const resetBtn = doc.createElement('button');
  resetBtn.type = 'button';
  resetBtn.textContent = 'Reset';
  resetBtn.style.cssText = `border:1px solid ${border};border-radius:10px;background:transparent;color:${muted};font-size:12px;font-weight:500;padding:6px 12px;cursor:pointer;`;
  resetBtn.addEventListener('click', callbacks.onReset);

  btnRow.append(toggleBtn, resetBtn);
  card.append(topRow, timeEl, btnRow);
  doc.body.appendChild(card);

  const update = (state: MiniTimerState) => {
    modeEl.textContent = getModeLabel(state.mode);
    taskEl.textContent = state.taskTitle || 'Quiet focus';
    timeEl.textContent = formatTime(state.displaySeconds);
    toggleBtn.textContent = state.isRunning ? 'Pause' : 'Start';
  };

  update(initial);

  pipWin.addEventListener('pagehide', () => {
    callbacks.onClose?.();
  });

  return {
    update,
    close: () => {
      try {
        pipWin.close();
      } catch {
        // Already closed
      }
    },
  };
}
