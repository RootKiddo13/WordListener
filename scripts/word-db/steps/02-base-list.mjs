import { buildExcludeSet, filterWordList } from '../lib/filter.mjs';
import { step } from '../lib/log.mjs';

/**
 * Step 2: merge SCOWL shards and filter to ~60-70k lemmas.
 */
export function stepBaseList(sourceLines, { totalSteps = 6 } = {}) {
  step(2, totalSteps, 'base-list', 'filtering cumulative SCOWL ≤60');

  const raw = sourceLines.words || [];
  const exclude = buildExcludeSet([sourceLines.exclude || []]);

  const { kept, filtered } = filterWordList(raw, exclude);
  step(2, totalSteps, 'base-list', `${kept.length} words kept (filtered ${filtered})`);
  return kept;
}
