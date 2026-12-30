import type { EngineStatus } from '../main/sidecar';

/** What the Insights tab says while it has nothing to show. */
export function insightsWaitingMessage(engine: EngineStatus | undefined, requestFailed: boolean): string {
  if (engine === 'port_in_use') return 'Another app is using port 8765, so the learning engine cannot start. Close that app, then restart Hunch.';
  if (engine === 'offline') return 'The learning engine is not running. Your activity is still being saved, and insights return when it starts.';
  if (engine === 'ready' && requestFailed) return 'Hunch could not read your insights. It will keep trying. If this stays, restart Hunch. Its local database may be damaged.';
  return 'Loading your insights.';
}
