import React from 'react';
import { formatMinutes, type WeekSummary } from './engine';
import { drawWeekCard, MINUTES_PER_INTERRUPTION, weekFacts } from './weekCard';

export function WeekReport({ week }: { week: WeekSummary }) {
  const facts = weekFacts(week);
  const save = () => {
    const link = document.createElement('a');
    link.href = drawWeekCard(week).toDataURL('image/png');
    link.download = 'my-week-in-focus.png';
    link.click();
  };
  return (
    <section className="card">
      <h2>Your week</h2>
      <dl className="facts">
        <div><dt>Focus</dt><dd>{formatMinutes(facts.focus)}</dd></div>
        <div><dt>Longest streak</dt><dd>{formatMinutes(facts.streak)}</dd></div>
        <div><dt>Interruptions held</dt><dd>{facts.held}</dd></div>
        <div><dt>Time saved, estimated</dt><dd>{formatMinutes(facts.saved)}</dd></div>
        <div><dt>Builds shielded</dt><dd>{week.compileShieldSaves}</dd></div>
        <div><dt>Tabs parked</dt><dd>{week.tabsParkedCount}</dd></div>
      </dl>
      <p className="muted">The estimate counts {MINUTES_PER_INTERRUPTION} minutes for each interruption held.</p>
      <button className="button" onClick={save}>Save as a picture to share</button>
    </section>
  );
}
