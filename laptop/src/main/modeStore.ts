import * as fs from 'node:fs/promises';
import path from 'node:path';
import { isMode, type ModeId } from '../shared/modes';

const FILE = 'mode.json';

/** The chosen mode, kept on this computer. */
export class ModeStore {
  selected: ModeId = 'standard';
  private writes: Promise<unknown> = Promise.resolve();
  constructor(private directory: string) {}

  async load(): Promise<void> {
    try {
      const saved = JSON.parse(await fs.readFile(path.join(this.directory, FILE), 'utf8')) as { mode?: unknown };
      if (isMode(saved?.mode)) this.selected = saved.mode;
    } catch {
      // No choice saved yet.
    }
  }

  select(mode: ModeId): Promise<boolean> {
    this.selected = mode;
    const write = this.writes.then(() => fs.writeFile(path.join(this.directory, FILE), JSON.stringify({ mode }))).then(() => true, () => false);
    this.writes = write;
    return write;
  }
}
