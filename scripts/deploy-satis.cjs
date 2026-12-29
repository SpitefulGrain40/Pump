#!/usr/bin/env node
/**
 * Deploys dist/ to the Satis test site, a Cloudflare Worker serving static
 * files only (satis-site/wrangler.toml). Never touches git, docs/ or the live app.
 *
 * Usage: npm run deploy:satis
 *        node scripts/deploy-satis.cjs --prepare   (ready dist/, don't deploy)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const dist = (file) => path.join(root, 'dist', file);

if (!fs.existsSync(dist('index.src.html'))) {
  console.error('✗ dist/index.src.html not found. Run `npm run build` first.');
  process.exit(1);
}

// Vite outputs index.src.html.
fs.copyFileSync(dist('index.src.html'), dist('index.html'));

// Date and time, so each deploy gets its own service worker cache.
const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const sw = fs.readFileSync(dist('sw.js'), 'utf8');
fs.writeFileSync(dist('sw.js'), sw.replace('__BUILD_DATE__', `${stamp}-satis`));

// Serve the app at / without a redirect. Written here, not in public/, so it
// never ships with the live app.
fs.writeFileSync(dist('_redirects'), '/ /index.html 200\n');
console.log(`✓ dist/ ready (build ${stamp}-satis)`);

if (!process.argv.includes('--prepare')) {
  execSync('npx wrangler@latest deploy --config satis-site/wrangler.toml', { stdio: 'inherit', cwd: root });
}
