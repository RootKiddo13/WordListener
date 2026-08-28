const PREFIX = '[word-db]';

export function log(msg) {
  console.log(`${PREFIX} ${msg}`);
}

export function step(n, total, name, detail = '') {
  const suffix = detail ? ` … ${detail}` : '';
  console.log(`${PREFIX} step ${n}/${total} ${name}${suffix}`);
}

export function warn(msg) {
  console.warn(`${PREFIX} WARN ${msg}`);
}

export function fail(msg, err) {
  console.error(`${PREFIX} ERROR ${msg}`);
  if (err) console.error(err);
  process.exit(1);
}
