import assert from 'node:assert/strict';
import { activate, deactivate } from '../../src/extension.ts';

describe('Exclusion settings and pause', () => {
  const realFetch = globalThis.fetch;
  let sent: string[];
  let settings: Record<string, unknown>;
  let onChange: (event: { affectsConfiguration(section: string): boolean }) => void;

  const context = () => ({
    subscriptions: [],
    vscode: {
      workspace: {
        workspaceFolders: [{ name: 'secret-client', uri: { fsPath: '/work/secret-client' } }],
        getConfiguration: () => ({ get: (key: string) => settings[key] }),
        onDidChangeConfiguration: (listener: typeof onChange) => {
          onChange = listener;
          return { dispose: () => {} };
        }
      },
      env: { remoteName: undefined }
    }
  });

  beforeEach(() => {
    sent = [];
    settings = {};
    globalThis.fetch = (async (url: string) => {
      sent.push(String(url));
      return new Response('{}');
    }) as typeof fetch;
  });

  afterEach(() => {
    deactivate();
    globalThis.fetch = realFetch;
  });

  const env = { uri: { fsPath: '/work/app/.env' } };

  it('applies the exclusion settings at start and after a change', () => {
    settings['exclude.globs'] = ['**/.env'];
    const { privacyFilter } = activate(context() as any);
    assert.equal(privacyFilter.isExcluded(env), true);

    settings['exclude.globs'] = [];
    onChange({ affectsConfiguration: () => true });
    assert.equal(privacyFilter.isExcluded(env), false);
  });

  it('does not report the name of an excluded workspace', () => {
    settings['exclude.workspaces'] = ['secret-client'];
    activate(context() as any);
    assert.deepEqual(sent.filter((url) => url.includes('/v1/flow/active-coding')), []);
  });

  it('reports a workspace that is not excluded', () => {
    activate(context() as any);
    assert.equal(sent.filter((url) => url.includes('/v1/flow/active-coding')).length, 1);
  });
});
