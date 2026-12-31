// public/icon.svg is the single source of truth for the web, store and launcher.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const out = process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? 'reports/icon';
const android = 'android/app/src/main/res/drawable-xxxhdpi';
const svg = fs.readFileSync('public/icon.svg', 'utf8').trim();
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE,
  args: ['--no-sandbox', '--force-color-profile=srgb']
});

try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  await page.setContent('<style>body{margin:0}svg{display:block;width:100%;height:100%}</style>' + svg);
  await page.screenshot({ path: path.join(out, 'sudoku-icon-512.png') });

  // The 72 dp launcher viewport sits inside the 108 dp adaptive layers.
  // Extend the gradient through the overscan while preserving the store colours.
  await page.setViewportSize({ width: 432, height: 432 });
  await page.evaluate(() => {
    const art = document.querySelector('svg');
    const field = art.querySelector(':scope > rect[fill="url(#field)"]');
    const gradient = art.querySelector('#field');
    const paper = art.querySelector(':scope > g[filter="url(#lift)"]');
    if (!field || !gradient || !paper) throw Error('Missing notebook icon layer');
    art.setAttribute('viewBox', '-128 -128 768 768');
    gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
    for (const coord of ['x1', 'y1', 'x2', 'y2']) {
      gradient.setAttribute(coord, parseFloat(gradient.getAttribute(coord)) * 512 / 100);
    }
    for (const [attr, value] of Object.entries({x:-128, y:-128, width:768, height:768})) {
      field.setAttribute(attr, value);
    }
    paper.style.display = 'none';
  });
  const images = [];
  for (const name of ['background', 'foreground']) {
    if (name === 'foreground') {
      await page.evaluate(() => {
        document.querySelector('svg > rect').remove();
        document.querySelector('svg > g').style.display = '';
      });
    }
    const image = await page.screenshot({ omitBackground: name === 'foreground' });
    images.push('data:image/png;base64,' + image.toString('base64'));
    if (process.argv.includes('--android')) {
      fs.mkdirSync(android, { recursive: true });
      fs.writeFileSync(path.join(android, 'ic_launcher_' + name + '.png'), image);
    }
  }

  await page.setViewportSize({ width: 900, height: 380 });
  const examples = [[256,64], [174,87], [64,16], [48,24], [32,8]].map(([size, radius]) =>
    '<div><div class="icon" style="width:' + size + 'px;height:' + size + 'px;border-radius:' + radius +
    'px">' + images.map(src => '<img src="' + src + '">').join('') + '</div><p>' + size + ' px</p></div>');
  await page.setContent('<style>body{margin:0;height:100vh;background:#edf3fa;display:flex;gap:46px;align-items:center;justify-content:center;font:16px sans-serif;color:#172e53;text-align:center}.icon{position:relative;overflow:hidden}.icon img{position:absolute;left:-25%;top:-25%;width:150%}</style>' + examples.join(''));
  await page.screenshot({ path: path.join(out, 'sudoku-icon-preview.png') });
} finally {
  await browser.close();
}
