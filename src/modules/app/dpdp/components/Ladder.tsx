import { LADDER, rungFor } from '@/modules/app/dpdp/obligations';

/**
 * The road to compliant as five rungs (illustrative — the Act has no
 * percentages). Every rung below the minimum is red, the minimum and above
 * green. With `score`, a marker shows where a client stands and the rungs it
 * has reached are solid. With `onPick`, each rung is a button (the briefing);
 * without, the ladder only shows (the overview).
 */
export default function Ladder({
  score, label, picked, onPick,
}: {
  score?: number;
  /** Beside the score on the marker, e.g. the client's short name. */
  label?: string;
  picked?: string;
  onPick?: (id: string) => void;
}) {
  const reached = score === undefined ? LADDER.length - 1 : rungFor(score).reached;
  return (
    <div className={`relative ${score === undefined ? '' : 'pt-7'}`}>
      {score !== undefined && (
        <span
          className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[12px] font-medium text-[var(--ds-text)]"
          style={{ left: `${Math.min(94, Math.max(6, markerAt(score)))}%` }}
        >
          {label ? `${label} · ` : ''}<span className="ds-figure">{score}</span>
          <span aria-hidden className="absolute left-1/2 top-full mt-0.5 h-2 w-px bg-[var(--ds-text)]" />
        </span>
      )}
      <ol className="grid grid-cols-5 gap-1.5">
        {LADDER.map((x, n) => {
          const on = x.id === picked;
          const colour = x.tone === 'bad' ? 'var(--ds-danger)' : 'var(--ds-ok)';
          const body = (
            <>
              <span className="block h-1.5 rounded-full" style={{ background: colour, opacity: n <= reached ? 1 : 0.35 }} />
              <span className="mt-2 block text-[14px] font-semibold tracking-[-0.01em]">{x.mark}</span>
              <span className="block truncate text-[12px] text-[var(--ds-text-2)]">{x.title}</span>
            </>
          );
          return (
            <li key={x.id} className="min-w-0">
              {onPick ? (
                <button
                  type="button"
                  onClick={() => onPick(x.id)}
                  aria-pressed={on}
                  className={`block w-full min-w-0 rounded-md p-2 text-left transition-colors ${on ? 'bg-[var(--ds-subtle-2)]' : 'hover:bg-[var(--ds-subtle)]'}`}
                >
                  {body}
                </button>
              ) : (
                <div className="min-w-0 p-2" title={x.has.join(' · ')}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Where a score sits along five equal columns: within the column of the rung it is working towards. */
function markerAt(score: number) {
  const col = LADDER.findIndex((x) => score < x.at);
  if (col === -1) return 100;
  const from = col === 0 ? 0 : LADDER[col - 1].at;
  return ((col + (score - from) / (LADDER[col].at - from)) / LADDER.length) * 100;
}
