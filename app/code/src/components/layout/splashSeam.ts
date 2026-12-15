type FrameVideo = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };

export const SEAM_FADE_MS = 280;
const READY_WAIT_MS = 1500;

const once = (v: HTMLVideoElement, event: string, ms: number) =>
  new Promise<void>((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      v.removeEventListener(event, done);
      resolve();
    };
    const timer = window.setTimeout(done, ms);
    v.addEventListener(event, done);
  });

const framePresented = (v: FrameVideo) =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 400);
    const done = () => {
      window.clearTimeout(timer);
      resolve();
    };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(done);
    else requestAnimationFrame(() => requestAnimationFrame(done));
  });

export const startLoopUnder = async (loop: HTMLVideoElement): Promise<void> => {
  if (loop.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) await once(loop, 'canplay', READY_WAIT_MS);
  await loop.play();
  await framePresented(loop);
};
