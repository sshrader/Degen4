import { build } from 'esbuild';
import fs from 'node:fs';
const browser = { bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: true, logLevel: 'info', legalComments: 'none' };
// The wallet and launchpad code, loaded only by the building page and the office.
await build({
  ...browser, entryPoints: ['src/launch/launch.js'], outfile: 'dist/launch.js', globalName: 'CityLaunch', inject: ['src/launch/shim.js'],
  define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' },
});
// The city itself, and the plain pages.
await build({ ...browser, entryPoints: { city: 'src/city/main.js', build: 'src/pages/build.js', towers: 'src/pages/towers.js', check: 'src/pages/check.js', census: 'src/pages/census.js', office: 'src/pages/office.js' }, outdir: 'dist' });
fs.writeFileSync('dist/build.txt', Date.now().toString(36));
