// Real rendered text, synthetic household only. Reuses the isolated E2E browser.
import { writeFileSync } from 'node:fs';

export function auditTextContrast() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colors = new Map();
  const parse = (value) => {
    if (colors.has(value)) return colors.get(value).slice();
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1);
    const c = [...ctx.getImageData(0, 0, 1, 1).data]; c[3] /= 255;
    colors.set(value, c); return c.slice();
  };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = a => a.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => { a = lum(a); b = lum(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  const issues = []; let checked = 0;
  const scan = (el, text, placeholder = false) => {
    if (!text.trim() || el.closest('canvas,script,style,[aria-hidden="true"],.sr-only,option,[disabled]')) return;
    const textContent = /[\p{L}\p{N}]/u.test(text);
    // Monochrome control glyphs (edit, close, arrows) convey an action too.
    // Color emoji are rasterized independently of CSS color and cannot be
    // measured with this foreground-color calculation.
    const controlGlyph = !textContent && !!el.closest('button,[role="button"]') && !/\p{Extended_Pictographic}/u.test(text);
    if (!textContent && !controlGlyph) return;
    const svgText = el instanceof SVGElement;
    if (svgText && !['text', 'tspan'].includes(el.tagName.toLowerCase())) return;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!r.width || !r.height || s.visibility !== 'visible') return;
    const ancestors = []; let opacity = 1;
    for (let p = el; p; p = p.parentElement) { const ps = getComputedStyle(p); opacity *= Number(ps.opacity); ancestors.push(ps); }
    if (opacity < .05) return;
    let bg = [255, 255, 255, 1];
    // Composite translucent surfaces; sample all explicitly colored gradient stops.
    let backgrounds = [bg];
    for (const ps of ancestors.reverse()) {
      backgrounds = backgrounds.map(b => over(parse(ps.backgroundColor), b));
      if (ps.backgroundImage.includes('gradient(')) {
        const stops = ps.backgroundImage.match(/rgba?\([^)]+\)|color\([^)]*\)/g) || [];
        if (stops.length) backgrounds = stops.flatMap(c => backgrounds.map(b => over(parse(c), b))).slice(0, 32);
      }
    }
    const fgStyle = placeholder ? getComputedStyle(el, '::placeholder') : s;
    const foreground = svgText ? s.fill : fgStyle.color;
    const fg = parse(foreground); fg[3] *= opacity * Number(placeholder ? fgStyle.opacity : svgText ? s.fillOpacity : 1);
    const contrast = Math.min(...backgrounds.map(b => ratio(over(fg, b), b)));
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    checked++;
    const minimum = large || controlGlyph ? 3 : 4.5;
    if (contrast + .02 < minimum) issues.push({ text: text.trim().slice(0, 65), tag: el.tagName, cls: svgText ? el.getAttribute('class') : el.className, parent: el.parentElement?.getAttribute('class'), color: foreground, bg: backgrounds[0].slice(0, 3).map(Math.round), ratio: +contrast.toFixed(2), minimum });
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) scan(walker.currentNode.parentElement, walker.currentNode.textContent);
  document.querySelectorAll('input,textarea,select').forEach(el => { scan(el, el.value || 'Value'); if (el.placeholder) scan(el, el.placeholder, true); });
  return { checked, issues };
}

export async function runContrastAudit(page) {
  const evaluate = async expression => {
    let timer;
    const r = await Promise.race([
      page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Contrast step timeout: ' + expression.slice(0, 100))), 45000); })
    ]).finally(() => clearTimeout(timer));
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const results = [];
  const sample = async (meta) => {
    await evaluate(`document.querySelectorAll('details').forEach(e => e.open = true); document.body.getBoundingClientRect().width`);
    // Theme changes can leave color/background transitions in flight. Measure
    // the settled UI, identically on fast CI Chrome and local Edge.
    await evaluate(`Promise.all(document.getAnimations().filter(a => {
      const timing = a.effect?.getComputedTiming();
      return timing && Number.isFinite(timing.endTime) && timing.endTime <= 2000;
    }).map(a => a.finished.catch(() => {})))`);
    results.push({ ...meta, ...await evaluate('(' + auditTextContrast.toString() + ')()') });
    writeFileSync(new URL('../contrast-audit.json', import.meta.url), JSON.stringify(results, null, 2));
  };
  const modules = ['home', 'finance', 'subscriptions', 'garage', 'calendar', 'tasks', 'shopping', 'weather', 'hdo', 'waste', 'readings', 'warranties', 'contracts', 'pool', 'vape', 'polishHolidays', 'settings', 'more'];
  for (const width of [390, 1366]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width === 390 });
    for (const theme of ['light', 'dark']) {
      // Start each theme/viewport from the same fixture, with no background
      // retries or application-level dialogs left by an earlier scenario.
      await page.send('Page.reload', { ignoreCache: true });
      for (let attempt = 0; attempt < 150; attempt++) {
        if (await evaluate(`typeof window.__DOMACNOST_E2E_NAV__ === 'function'`)) break;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      for (const module of modules) {
        console.log('Audit', width, theme, module);
        await evaluate(`window.__DOMACNOST_E2E_NAV__(${JSON.stringify(module)})`);
        const tabs = await evaluate(`Array.from(document.querySelectorAll('[data-action="set-section-tab"]')).map(e => e.dataset.tab).filter(Boolean)`);
        for (const tab of ['', ...new Set(tabs)]) {
          if (tab) await evaluate(`window.__DOMACNOST_E2E_NAV__(${JSON.stringify(module)}, ${JSON.stringify(tab)})`);
          await evaluate(`document.documentElement.dataset.theme = '${theme}'; document.body.getBoundingClientRect().width`);
          await sample({ width, theme, module, tab });
          if (width === 1366 && module === 'finance' && !tab) {
            const shot = await page.send('Page.captureScreenshot', { format: 'png' });
            writeFileSync(new URL('../.contrast-finance-' + theme + '.png', import.meta.url), Buffer.from(shot.data, 'base64'));
          }
        }
      }
      for (const [module, action] of [
        ['garage', `window.__DOMACNOST_E2E_OPEN_GARAGE_MODAL__('add-fuel')`],
        ['garage', `window.__DOMACNOST_E2E_OPEN_GARAGE_MODAL__('add-service')`],
        ['calendar', `window.__DOMACNOST_E2E_OPEN_CALENDAR_DETAIL__()`],
        ['shopping', `window.__DOMACNOST_E2E_OPEN_SHOPPING_DONE__()`],
        ['warranties', `document.querySelector('[data-action="open-warranty-detail"]')?.click()`],
        ['finance', `document.querySelector('[data-action="finance-edit"]')?.click()`]
      ]) {
        await evaluate(`window.__DOMACNOST_E2E_NAV__('${module}')`);
        await evaluate(action);
        await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
        await sample({ width, theme, module, tab: 'dialog:' + action });
        // The navigation test hook resets module overlays, but application-level
        // Garage/Shopping dialogs must be closed through their actual UI action.
        await evaluate(`document.querySelectorAll('[data-action="close-modal"], [data-action="close-warranty-detail"], [data-action="close-calendar-event-detail"]').forEach(e => e.click())`);
      }
    }
  }
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  const schemes = ['indigo','amber','teal','sky','emerald','violet','sunset','rose','graphite','aqua','nord','mono','candy','forest','desert','royal'];
  for (const theme of ['light', 'dark']) {
    for (const module of ['finance', 'home', 'calendar']) {
      await evaluate(`window.__DOMACNOST_E2E_NAV__('${module}')`);
      for (const scheme of schemes) {
        await evaluate(`document.documentElement.dataset.theme='${theme}'; document.documentElement.dataset.colorScheme='${scheme}'`);
        await sample({ width: 1366, theme, module, tab: 'palette:' + scheme });
      }
    }
  }
  writeFileSync(new URL('../contrast-audit.json', import.meta.url), JSON.stringify(results, null, 2));
  const counts = results.map(r => ({ view: `${r.width}/${r.theme}/${r.module}/${r.tab}`, checked: r.checked, failures: r.issues.length }));
  console.log(JSON.stringify(counts));
  for (const result of results.filter(r => r.issues.length)) {
    console.log('Contrast findings', JSON.stringify({ width: result.width, theme: result.theme, module: result.module, tab: result.tab, issues: result.issues.slice(0, 5) }));
  }
  console.log(`Contrast: ${results.reduce((n,r)=>n+r.checked,0)} text samples across ${results.length} views; ${results.reduce((n,r)=>n+r.issues.length,0)} findings.`);
  if (process.env.CONTRAST_STRICT === '1' && results.some(r => r.issues.length)) throw new Error('Text contrast audit failed; see contrast-audit.json');
}
