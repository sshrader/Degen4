import { build } from 'esbuild';
import fs from 'node:fs';
const browser = { bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: true, logLevel: 'info', legalComments: 'none' };
// The wallet and launchpad code, loaded only by the feeding page and the office.
await build({
  ...browser, entryPoints: ['src/launch/launch.js'], outfile: 'dist/launch.js', globalName: 'PoolLaunch', inject: ['src/launch/shim.js'],
  define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' },
});
// The pool itself, and the plain pages.
await build({ ...browser, entryPoints: { pool: 'src/pool/main.js', feed: 'src/pages/feed.js', eyes: 'src/pages/eyes.js', notebook: 'src/pages/notebook.js', office: 'src/pages/office.js' }, outdir: 'dist' });
fs.writeFileSync('dist/build.txt', Date.now().toString(36));
