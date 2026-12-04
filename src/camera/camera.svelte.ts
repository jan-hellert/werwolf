/* Camera + MediaPipe gesture recognition (ported from the first version, see git history before the rewrite).
   Runs fully in the browser; no camera frame leaves the device.

   A gesture "fires" once it has been held for holdMs (short dropouts tolerated). Listeners get the
   time the gesture STARTED, so a choice can use the name that was lit when the thumb went up, and
   can ignore gestures already held before it began. */
import { FilesetResolver, GestureRecognizer, type GestureRecognizerResult } from '@mediapipe/tasks-vision';
import { settings } from '../app/settings.svelte';

export type Gesture = 'Thumb_Up' | 'Open_Palm';
export interface GestureEvent {
  gesture: Gesture;
  startedAt: number; // performance.now() when the gesture appeared
}

// pinned: 1.3.0 appeared the day the first version was built; do not bump blindly
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const KNOWN: readonly string[] = ['Thumb_Up', 'Open_Palm'];
const DROPOUT_GRACE = 200;

export const cam = $state({
  live: false,
  loading: false,
  error: '',
  fps: 0,
  hands: 0,
  /** gesture currently held and how far towards holdMs (0..1), for the hold ring */
  holding: null as Gesture | null,
  progress: 0,
  since: 0, // when the held gesture started
});

let recognizer: GestureRecognizer | null = null;
let modelPromise: Promise<void> | null = null;
let video: HTMLVideoElement | null = null;
let overlay: HTMLCanvasElement | null = null;
let lastVideoTime = -1;
const stab = { name: 'None' as string, since: 0, lastSeen: 0, fired: false };
const listeners = new Set<(e: GestureEvent) => void>();
let frames = 0;

export function loadModel(): Promise<void> {
  modelPromise ??= (async () => {
    const fileset = await FilesetResolver.forVisionTasks(WASM);
    const opts = (delegate: 'GPU' | 'CPU') => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO' as const, numHands: 4 });
    try {
      recognizer = await GestureRecognizer.createFromOptions(fileset, opts('GPU'));
    } catch {
      recognizer = await GestureRecognizer.createFromOptions(fileset, opts('CPU'));
    }
  })();

  return modelPromise;
}

/** Elements live in a fixed holder; screens borrow them for a preview (attachPreview). At night they
    stay rendered but invisible: a display:none video may stop delivering frames on some browsers. */
function ensureElements(): void {
  if (video) return;
  const holder = document.createElement('div');
  holder.className = 'cam-holder';
  holder.setAttribute('aria-hidden', 'true');
  holder.style.cssText = 'position:fixed;left:0;bottom:0;width:64px;height:48px;opacity:.01;pointer-events:none;overflow:hidden;z-index:-1';
  video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  overlay = document.createElement('canvas');
  for (const el of [video, overlay]) el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)';
  holder.append(video, overlay);
  document.body.append(holder);
  // safety net: if the system pauses the camera video (audio interruptions on iOS), resume it
  video.addEventListener('pause', () => { if (cam.live) video?.play().catch(() => {}); });
}

export async function startCamera(): Promise<boolean> {
  if (cam.live) return true;
  ensureElements();
  cam.loading = true;
  try {
    if (!window.isSecureContext) throw new Error('Kamera braucht HTTPS');
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video!.srcObject = stream;
    await video!.play();
    await loadModel();
    overlay!.width = video!.videoWidth;
    overlay!.height = video!.videoHeight;
    try { await navigator.wakeLock?.request('screen'); } catch { /* not supported */ }
    cam.live = true;
    cam.error = '';
    requestAnimationFrame(loop);
    setInterval(() => { cam.fps = frames; frames = 0; }, 1000);

    return true;
  } catch (e) {
    const err = e as { name?: string; message?: string };
    cam.error = err?.name === 'NotAllowedError' ? 'Kamera-Zugriff verweigert' : (err?.message ?? String(e));

    return false;
  } finally {
    cam.loading = false;
  }
}

/** Show the live preview (with hand dots) inside a screen's slot; returns a function to give it back. */
export function attachPreview(slot: HTMLElement): () => void {
  ensureElements();
  const holder = video!.parentElement!;
  const box = document.createElement('div');
  box.style.cssText = 'position:relative;width:100%;height:100%';
  box.append(video!, overlay!);
  slot.append(box);
  if (cam.live) video!.play().catch(() => {});

  return () => {
    holder.append(video!, overlay!);
    box.remove();
    if (cam.live) video!.play().catch(() => {});
  };
}

/** Listen for fired gestures; returns an unsubscribe function. */
export function onGesture(fn: (e: GestureEvent) => void): () => void {
  listeners.add(fn);

  return () => listeners.delete(fn);
}

/** Test seam for e2e runs (exposed only with #e2e in the URL): fire a gesture as if held. */
export function simulateGesture(gesture: Gesture): void {
  const startedAt = performance.now();
  for (const fn of listeners) fn({ gesture, startedAt });
}

function feed(g: string, t: number): void {
  if (g === 'None' && stab.name !== 'None' && t - stab.lastSeen < DROPOUT_GRACE) return;
  if (g !== 'None') stab.lastSeen = t;
  if (g !== stab.name) {
    stab.name = g;
    stab.since = t;
    stab.fired = false;
  }
  const held = t - stab.since;
  cam.holding = g === 'None' || stab.fired ? null : (g as Gesture);
  cam.since = stab.since;
  cam.progress = cam.holding ? Math.min(1, held / settings.holdMs) : 0;
  if (g !== 'None' && !stab.fired && held >= settings.holdMs) {
    stab.fired = true;
    cam.holding = null;
    cam.progress = 0;
    for (const fn of listeners) fn({ gesture: g as Gesture, startedAt: stab.since });
  }
}

function loop(): void {
  const now = performance.now();
  if (recognizer && video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    let result: GestureRecognizerResult | null = null;
    try {
      result = recognizer.recognizeForVideo(video, now);
    } catch {
      result = null; // a single failed frame must not stop the loop
    }
    if (result) {
      frames++;
      cam.hands = result.landmarks.length;
      let best = 'None', bestScore = 0;
      for (const cats of result.gestures) {
        const c = cats[0];
        if (c && KNOWN.includes(c.categoryName) && c.score >= settings.minScore && c.score > bestScore) {
          best = c.categoryName;
          bestScore = c.score;
        }
      }
      feed(best, now);
      drawHands(result);
    }
  }
  requestAnimationFrame(loop);
}

function drawHands(result: GestureRecognizerResult): void {
  if (!overlay) return;
  const x = overlay.getContext('2d')!;
  x.clearRect(0, 0, overlay.width, overlay.height);
  x.fillStyle = '#ffbd59';
  for (const hand of result.landmarks) {
    for (const p of hand) {
      x.beginPath();
      x.arc(p.x * overlay.width, p.y * overlay.height, 5, 0, 7);
      x.fill();
    }
  }
}
