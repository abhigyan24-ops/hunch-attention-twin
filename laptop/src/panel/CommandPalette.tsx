import React, { useEffect, useRef, useState } from 'react';

export interface Command { id: string; label: string; hint?: string; run: () => void }

export const matches = (label: string, query: string) =>
  query.toLowerCase().split(/\s+/).every((word) => label.toLowerCase().includes(word));

/** Ctrl+K: every action in the app, found by typing. */
export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const found = commands.filter((c) => matches(c.label, query));
  const active = Math.min(index, Math.max(0, found.length - 1));

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const run = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };
  return (
    <dialog ref={dialog} className="palette" aria-label="Commands" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <input
        autoFocus
        className="input"
        role="combobox"
        aria-expanded="true"
        aria-controls="commands"
        aria-activedescendant={found[active] ? `command-${found[active].id}` : undefined}
        placeholder="What do you want to do?"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((active + 1) % Math.max(1, found.length)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((active - 1 + found.length) % Math.max(1, found.length)); }
          if (e.key === 'Enter') { e.preventDefault(); run(found[active]); }
        }}
      />
      <ul id="commands" role="listbox" ref={list}>
        {found.map((command, i) => (
          <li key={command.id} id={`command-${command.id}`} role="option" aria-selected={i === active} onMouseMove={() => setIndex(i)} onClick={() => run(command)}>
            <span>{command.label}</span>
            {command.hint && <kbd>{command.hint}</kbd>}
          </li>
        ))}
        {found.length === 0 && <li className="muted">Nothing matches “{query}”.</li>}
      </ul>
    </dialog>
  );
}
