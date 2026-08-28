import { runEnrichment } from '../lib/enrich.mjs';
import { step } from '../lib/log.mjs';

/**
 * Step 5: optional API enrichment with checkpoint/resume.
 */
export async function stepEnrich(db, { limit = 10000, delayMs = 120, totalSteps = 6 } = {}) {
  step(5, totalSteps, 'enrich', `top ${limit} by frequency`);
  const result = await runEnrichment(db, { limit, delayMs });
  step(
    5,
    totalSteps,
    'enrich',
    `done ok=${result.enriched} fail=${result.failed} total=${result.total}`,
  );
  return result;
}
