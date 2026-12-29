import { expect, it } from 'vitest';
import { readPresentMon } from './presentMon';

it('filters by PID and ignores non-displayed frames',()=>{
  const csv = 'ProcessID,SwapChainAddress,DisplayedTime\n1,a,NA\n2,a,130\n1,a,10\n1,a,30';
  expect(readPresentMon(csv,1)).toEqual({fps:50,count:2,p95:30});
  expect(readPresentMon(csv+'\n1,b,18',1)).toBeNull();
  expect(readPresentMon(csv,9)).toBeNull();
});
it('requires display intervals and skips dropped frames',()=>{
  const csv='ProcessID,SwapChainAddress,MsBetweenDisplayChange,Dropped\n1,a,20,0\n1,a,20,0\n1,a,120,1';
  expect(readPresentMon(csv,1)?.fps).toBe(50);
  expect(readPresentMon(csv.replace('MsBetweenDisplayChange','FrameTime'),1)).toBeNull();
});
