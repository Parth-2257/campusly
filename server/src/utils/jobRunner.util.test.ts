import { describe, expect, it, vi } from 'vitest';
import { runLockedJob } from './jobRunner.util.js';

describe('jobRunner distributed lock wrapper', () => {
  it('executes job when Redis is unavailable (single-node fallback)', async () => {
    const spy = vi.fn().mockResolvedValue({ processed: 2 });
    await runLockedJob('test-job', spy);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('catches job errors without throwing unhandled rejections', async () => {
    const spy = vi.fn().mockRejectedValue(new Error('transient DB error'));
    await expect(runLockedJob('failing-job', spy)).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
