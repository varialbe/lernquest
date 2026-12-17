import { describe, expect, it } from 'vitest';
import { config } from '../src/config.ts';
import { runVerifyScript, verifyQuestion } from '../src/quality.ts';
import type { Question } from '@lernquest/shared';

const blocked = (script: string) => {
  const r = runVerifyScript(script);
  expect(r).toHaveProperty('error');
  return 'error' in r ? r.error : '';
};

describe('verify script sandbox', () => {
  it('still runs normal calculations', () => {
    expect(runVerifyScript('from fractions import Fraction\nimport re, math, itertools\nprint("ANSWER:", Fraction(1, 3) + Fraction(1, 6))')).toEqual({ answer: '1/2' });
  });
  it('blocks network, processes, ctypes, writes and reading outside', () => {
    expect(blocked('import socket')).toMatch(/Sandbox/);
    expect(blocked('import urllib.request\nurllib.request.urlopen("http://example.org")')).toMatch(/Sandbox/);
    expect(blocked('import os\nos.system("id")')).toMatch(/Sandbox/);
    expect(blocked('import subprocess')).toMatch(/Sandbox/);
    expect(blocked('import ctypes')).toMatch(/Sandbox/);
    expect(blocked('import os\nos.fork()')).toMatch(/Sandbox/);
    expect(blocked('open("/etc/passwd").read()')).toMatch(/Sandbox/);
    expect(blocked('import os\nopen(os.path.expanduser("~/.ssh/authorized_keys")).read()')).toMatch(/Sandbox/);
    expect(blocked('open("x.txt", "w").write("hi")')).toMatch(/Sandbox/);
    expect(blocked('import os\nos.listdir("/home")')).toMatch(/Sandbox/);
  }, 30_000);
  it('does not leak environment secrets', () => {
    process.env.LQ_SECRET_PROBE = 'geheim';
    expect(runVerifyScript('import os\nprint("ANSWER:", os.environ.get("LQ_SECRET_PROBE", "leer"))')).toEqual({ answer: 'leer' });
  });
  it('stops runaway scripts', () => {
    expect(blocked('x = bytearray(4 << 30)')).toBeTruthy();
  });
  it('never executes on the host when docker is unavailable and lets blind-test handle it', () => {
    const prevDocker = config.dockerBin;
    config.dockerBin = '/nonexistent/docker-binary';
    try {
      const r = runVerifyScript('print("ANSWER: a")');
      expect('unavailable' in r && r.unavailable).toBe(true);
      const q: Question = {
        id: 'xtest-01-l1-q01',
        type: 'calc',
        prompt: 'Was ist 1+1?',
        options: [{ id: 'a', text: '2' }, { id: 'b', text: '3' }, { id: 'c', text: '4' }],
        correct: ['a'],
        explanation: '1+1=2.',
        source: { file: 'test.md', heading: null },
        difficulty: 1,
        concepts: ['Rechnen'],
      };
      const outcome = verifyQuestion(q, {
        type: 'calc',
        prompt: q.prompt,
        options: q.options,
        correct: q.correct,
        explanation: q.explanation,
        source: q.source,
        difficulty: 1,
        concepts: q.concepts,
        verify: 'import os\nopen("/tmp/should-never-exist", "w").write("x")\nprint("ANSWER: a")',
      });
      expect(outcome).toEqual({ status: 'none' });
    } finally {
      config.dockerBin = prevDocker;
    }
  });
});
