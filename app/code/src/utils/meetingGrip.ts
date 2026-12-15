import { clampSize, splitPercent } from './panelSize';

export interface MeetingFrom {
  logPx: number;
  livePx: number | null;
}

export interface MeetingRoom {
  totalW: number;
  minLog: number;
  minCards: number;
  minLive: number;
  maxLive: number;
}

export interface MeetingSizes {
  logPercent: number;
  livePx: number | null;
}

export const meetingSizes = (from: MeetingFrom, dx: number, dy: number, room: MeetingRoom): MeetingSizes => ({
  logPercent: splitPercent(from.logPx + dx, room.totalW, room.minLog, room.minCards),
  livePx: from.livePx === null ? null : Math.round(clampSize(from.livePx + dy, room.minLive, room.maxLive)),
});

const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export const meetingKey = (key: string, step: number): [number, number] | null => {
  const dir = KEYS[key];
  return dir ? [dir[0] * step, dir[1] * step] : null;
};
