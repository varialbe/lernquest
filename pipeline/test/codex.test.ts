import { describe, expect, it } from 'vitest';
import { buildCodexEnv, buildCodexExecArgs } from '../src/codex.ts';

describe('codex untrusted hardening', () => {
  it('enforces gpt-6-luna and disables all tools and web search for uploads', () => {
    const args = buildCodexExecArgs(
      {
        prompt: 'test',
        effort: 'high',
        workDir: '/tmp/lq-work/test-id',
        label: 'generate',
        log: () => {},
        untrusted: true,
      },
      '/tmp/lq-work/test-id/out.json',
    );
    expect(args).toContain('--ignore-user-config');
    expect(args).toContain('--ignore-rules');
    expect(args[args.indexOf('-m') + 1]).toBe('gpt-6-luna');
    expect(args[args.indexOf('-s') + 1]).toBe('read-only');
    for (const flag of [
      'features.shell_tool=false',
      'features.unified_exec=false',
      'features.view_image=false',
      'features.image_generation=false',
      'features.apps=false',
      'features.plugins=false',
      'features.browser_use=false',
      'features.in_app_browser=false',
      'features.multi_agent=false',
      'features.hooks=false',
      'web_search="disabled"',
    ]) {
      expect(args).toContain(flag);
    }
  });

  it('keeps -i image attachments usable while keeping shell and other tools disabled', () => {
    const args = buildCodexExecArgs(
      {
        prompt: 'test',
        effort: 'medium',
        workDir: '/tmp/lq-work/test-id',
        images: ['/tmp/lq-work/test-id/page-1.png'],
        label: 'convert-block-1',
        log: () => {},
        untrusted: true,
      },
      '/tmp/lq-work/test-id/out.json',
    );
    expect(args).toContain('-i');
    expect(args).toContain('/tmp/lq-work/test-id/page-1.png');
    expect(args).toContain('features.shell_tool=false');
    expect(args).not.toContain('features.view_image=false');
  });

  it('passes only PATH, HOME, LANG in untrusted env', () => {
    process.env.LQ_LEAK_TEST = 'top-secret';
    const env = buildCodexEnv(true);
    expect(Object.keys(env).sort()).toEqual(['HOME', 'LANG', 'PATH']);
    expect(env.LQ_LEAK_TEST).toBeUndefined();
    delete process.env.LQ_LEAK_TEST;
  });
});
