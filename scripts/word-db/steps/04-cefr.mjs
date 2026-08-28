import { applyCefr, parseOxfordList } from '../lib/cefr.mjs';
import { step } from '../lib/log.mjs';

/**
 * Step 4: CEFR labels + Oxford override.
 */
export function stepCefr(ranked, sourceLines, { totalSteps = 6 } = {}) {
  step(4, totalSteps, 'cefr', 'rank bands + Oxford override');

  const ox3 = parseOxfordList(sourceLines.oxford3000 || [], { list: '3000' });
  const ox5 = parseOxfordList(sourceLines.oxford5000 || [], { list: '5000' });

  // Oxford 3000 wins over 5000
  const oxfordMap = new Map([...ox5, ...ox3]);

  const { rows, overridden } = applyCefr(ranked, oxfordMap);
  step(
    4,
    totalSteps,
    'cefr',
    `${rows.length} labeled, ${overridden} Oxford overrides (ox3=${ox3.size} ox5=${ox5.size})`,
  );
  return rows;
}
