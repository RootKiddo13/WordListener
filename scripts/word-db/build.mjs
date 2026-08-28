#!/usr/bin/env node
/**
 * WordListener word-db build orchestrator.
 *
 * Usage:
 *   node scripts/word-db/build.mjs
 *   node scripts/word-db/build.mjs --enrich --enrich-limit 10000
 *   node scripts/word-db/build.mjs --deploy
 *   node scripts/word-db/build.mjs --enrich-all --deploy
 *   node scripts/word-db/build.mjs --deploy-only
 */

import { fail, log } from './lib/log.mjs';
import { openDb, upsertWords, countByLevel } from './lib/db.mjs';
import { deployExport } from './lib/export.mjs';
import { stepDownload, loadSourceLines } from './steps/01-download.mjs';
import { stepBaseList } from './steps/02-base-list.mjs';
import { stepFrequency } from './steps/03-frequency.mjs';
import { stepCefr } from './steps/04-cefr.mjs';
import { stepEnrich } from './steps/05-enrich.mjs';
import { stepExport } from './steps/06-export.mjs';

function parseArgs(argv) {
  const args = {
    enrich: false,
    enrichAll: false,
    enrichLimit: 10000,
    deploy: false,
    deployOnly: false,
    forceDownload: false,
    delayMs: 120,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--enrich') args.enrich = true;
    else if (a === '--enrich-all') {
      args.enrich = true;
      args.enrichAll = true;
    } else if (a === '--enrich-limit') {
      args.enrichLimit = Number(argv[++i]);
    } else if (a === '--deploy') args.deploy = true;
    else if (a === '--deploy-only') args.deployOnly = true;
    else if (a === '--force-download') args.forceDownload = true;
    else if (a === '--delay-ms') args.delayMs = Number(argv[++i]);
    else if (a === '--help' || a === '-h') {
      console.log(`Word DB Pipeline

Options:
  --enrich              Enrich top N words (default N=10000)
  --enrich-all          Enrich all words
  --enrich-limit <n>    Cap enrichment count
  --deploy              Copy export to extension + web
  --deploy-only         Only copy existing export
  --force-download      Re-download sources
  --delay-ms <n>        Delay between enrichment API calls
`);
      process.exit(0);
    }
  }

  if (args.enrichAll) args.enrichLimit = 999999;
  if (!Number.isFinite(args.enrichLimit) || args.enrichLimit < 1) {
    fail('Invalid --enrich-limit');
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const totalSteps = 6;

  log('WordListener word-db pipeline starting');

  if (args.deployOnly) {
    try {
      deployExport();
      log('deploy-only complete');
      return;
    } catch (err) {
      fail('deploy-only failed', err);
    }
  }

  let db;
  try {
    const files = await stepDownload({
      force: args.forceDownload,
      totalSteps,
    });
    const sourceLines = loadSourceLines(files);

    const baseWords = stepBaseList(sourceLines, { totalSteps });
    if (baseWords.length < 10000) {
      fail(`Base list too small (${baseWords.length}). Check SCOWL sources.`);
    }

    const ranked = stepFrequency(baseWords, sourceLines, { totalSteps });
    const rows = stepCefr(ranked, sourceLines, { totalSteps });

    db = openDb({ reset: true });
    upsertWords(db, rows);

    if (args.enrich) {
      await stepEnrich(db, {
        limit: args.enrichLimit,
        delayMs: args.delayMs,
        totalSteps,
      });
    } else {
      log('step 5/6 enrich … skipped (pass --enrich to enable)');
    }

    const result = stepExport(db, {
      deploy: args.deploy,
      includeEnrichment: true,
      totalSteps,
    });

    log('── summary ──');
    log(`total words: ${result.total}`);
    log(`by level: ${JSON.stringify(countByLevel(db))}`);
    log('pipeline complete');
  } catch (err) {
    fail(err.message || 'pipeline failed', err);
  } finally {
    try {
      db?.close?.();
    } catch {
      /* ignore */
    }
  }
}

main();
