import { assignRanks, buildFrequencyMap } from '../lib/frequency.mjs';
import { step } from '../lib/log.mjs';

/**
 * Step 3: assign frequency ranks (Google 10k first, then FrequencyWords 50k).
 */
export function stepFrequency(words, sourceLines, { totalSteps = 6 } = {}) {
  step(3, totalSteps, 'frequency', 'ranking from Google 10k + en_50k');

  const freqMap = buildFrequencyMap([
    sourceLines.google10k || [],
    sourceLines.freq50k || [],
  ]);
  const ranked = assignRanks(words, freqMap);
  const withRank = ranked.filter((r) => r.frequency_rank != null).length;
  const unranked = ranked.length - withRank;

  step(
    3,
    totalSteps,
    'frequency',
    `${withRank} ranked, ${unranked} unranked (freqMap=${freqMap.size})`,
  );
  return ranked;
}
