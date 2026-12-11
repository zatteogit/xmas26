import { chromium } from '@playwright/test';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto('file://' + process.cwd() + '/' + process.argv[2]); await p.waitForTimeout(1500);
const n = await p.locator('.shot').count();
for (const i of (process.argv[3] ?? '0').split(',').map(Number)) if (i < n) await p.locator('.shot').nth(i).screenshot({ path: `.studio/figma/chk-${i}.jpg`, type: 'jpeg', quality: 60 });
console.log(n); await b.close();
