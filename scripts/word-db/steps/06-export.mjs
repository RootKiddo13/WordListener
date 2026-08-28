import { exportAll, deployExport } from '../lib/export.mjs';
import { step } from '../lib/log.mjs';

/**
 * Step 6: export JSON shards (+ optional deploy).
 */
export function stepExport(db, { deploy = false, includeEnrichment = true, totalSteps = 6 } = {}) {
  step(6, totalSteps, 'export', 'JSON shards + catalog');
  const result = exportAll(db, { includeEnrichment });
  step(
    6,
    totalSteps,
    'export',
    `total=${result.total} levels=${JSON.stringify(result.counts)}`,
  );

  if (deploy) {
    step(6, totalSteps, 'deploy', 'extension + web');
    deployExport();
  }

  return result;
}
