// Tablet audio (iPadOS interrupted/async resume/recovery) and touch/keyboard regression tests.
// node scripts/test_tablet_input_audio.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const engines = require('playwright');

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const engine = process.env.WEB_TEST_BROWSER || 'chromium';
  let browser;
  try {
    browser = await engines[engine].launch({
      headless: true,
      ...(engine === 'chromium' && process.env.MOBILE_BROWSER_EXECUTABLE
        ? { executablePath: process.env.MOBILE_BROWSER_EXECUTABLE } : {}),
    });

    // ── 1A. Primary HTMLAudioElement PCM WAV + navigator.audioSession='playback' (bypasses iPad silent switch) ──
    {
      const ctx = await browser.newContext({
        viewport: { width: 834, height: 1194 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
      });
      await ctx.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        window.__wavLog = { sessionType: null, plays: [] };
        try {
          Object.defineProperty(navigator, 'audioSession', {
            configurable: true,
            value: {
              _t: 'ambient',
              get type() { return this._t; },
              set type(v) { this._t = v; window.__wavLog.sessionType = v; },
            },
          });
        } catch (e) {}
        window.Audio = class FakeAudio {
          constructor(src) {
            this.src = src || '';
            this.currentTime = 0;
            this.playsInline = false;
          }
          setAttribute() {}
          pause() {}
          play() {
            window.__wavLog.plays.push(this.src);
            return Promise.resolve();
          }
        };
      });
      await page.goto(base);
      // Test "Sesi test et" button in Settings
      await page.locator('#optBox > summary').tap();
      await page.locator('#testSound').tap();
      // Start 030 quiz & answer via tap
      await page.locator('#settingsBack').tap();
      await page.locator('#mPick').tap();
      await page.locator('#tree [data-solo="030"]:not([data-c])').tap();
      await page.locator('#go').tap();
      await page.locator('.opt').first().tap();
      const wavRes = await page.evaluate(() => {
        const real = window.__wavLog.plays.filter(u => u && u.startsWith('data:audio/wav;base64,') && u.length > 100);
        const hdr = real.length ? atob(real[0].split(',')[1]).slice(0, 12) : '';
        return { sessionType: window.__wavLog.sessionType, count: real.length, hdr };
      });
      assert.equal(wavRes.sessionType, 'playback', 'navigator.audioSession.type must switch to playback');
      assert.ok(wavRes.count >= 2, `Expected WAV plays for test button + answer, got ${wavRes.count}`);
      assert.ok(wavRes.hdr.startsWith('RIFF') && wavRes.hdr.endsWith('WAVE'), `Invalid WAV header: ${wavRes.hdr}`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }

    // ── 1B. WebAudio fallback when HTMLAudioElement rejects: iPadOS 'interrupted' + wedged recovery ──
    {
      const ctx = await browser.newContext({
        viewport: { width: 834, height: 1194 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
      });
      await ctx.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        window.Audio = class RejectAudio {
          setAttribute() {}
          pause() {}
          play() { return Promise.reject(new Error('NotSupportedError')); }
        };
        window.__audioLog = { created: 0, resumes: 0, played: [], disconnected: 0, instances: [] };
        class FakeAudioContext {
          constructor() {
            this.id = ++window.__audioLog.created;
            this.state = 'suspended';
            this.wedged = false;
            this.currentTime = 0;
            this.destination = {};
            window.__audioLog.instances.push(this);
          }
          resume() {
            window.__audioLog.resumes++;
            if (this.wedged) {
              return Promise.reject(new Error('interrupted wedged'));
            }
            return new Promise(resolve => setTimeout(() => {
              this.state = 'running';
              this.currentTime += 1.5;
              resolve();
            }, 30));
          }
          close() { this.state = 'closed'; return Promise.resolve(); }
          createBuffer(c, l, r) { return { c, l, r }; }
          createBufferSource() {
            return {
              buffer: null,
              connect() {},
              disconnect() {},
              start() { if (this.onended) setTimeout(() => this.onended(), 5); },
            };
          }
          createGain() {
            return {
              gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
              connect() {},
              disconnect() { window.__audioLog.disconnected++; },
            };
          }
          createOscillator() {
            const self = this;
            const osc = {
              type: 'sine',
              frequency: { value: 0 },
              connect() {},
              disconnect() { window.__audioLog.disconnected++; },
              start(t) {
                window.__audioLog.played.push({ ctxId: self.id, state: self.state, start: t, now: self.currentTime, freq: osc.frequency.value });
              },
              stop() { if (osc.onended) setTimeout(() => osc.onended(), 5); },
            };
            return osc;
          }
        }
        window.AudioContext = FakeAudioContext;
        window.webkitAudioContext = FakeAudioContext;
      });
      await page.goto(base);
      // Pick 030 so offline hints exist too
      await page.locator('#mPick').tap();
      await page.locator('#tree [data-solo="030"]:not([data-c])').tap();
      await page.locator('#go').tap();
      // Wait for wake to settle, then force Apple iPadOS 'interrupted' state!
      await page.waitForTimeout(80);
      await page.evaluate(() => {
        const last = window.__audioLog.instances.at(-1);
        if (last) last.state = 'interrupted';
        window.__audioLog.played.length = 0;
      });
      // Answer question via keyboard '1' -> must async-resume from 'interrupted' and schedule at fresh currentTime!
      await page.keyboard.press('1');
      await page.waitForTimeout(100);
      const afterInterrupted = await page.evaluate(() => ({
        played: window.__audioLog.played.slice(),
        disconnected: window.__audioLog.disconnected,
      }));
      assert.ok(afterInterrupted.played.length >= 1, 'Beep must play after iPadOS interrupted state');
      assert.ok(afterInterrupted.played.every(n => n.state === 'running' && n.start >= n.now),
        `Notes must schedule after resume at fresh currentTime: ${JSON.stringify(afterInterrupted.played)}`);
      assert.ok(afterInterrupted.disconnected >= 2, 'Finished audio nodes must disconnect');

      // Advance to next question, simulate wedged interrupted context where resume() rejects -> must recreate & play!
      await page.locator('.foot .nvb[data-nav="next"]').tap();
      await page.evaluate(() => {
        const last = window.__audioLog.instances.at(-1);
        last.state = 'interrupted';
        last.wedged = true;
        window.__audioLog.played.length = 0;
      });
      await page.keyboard.press('2');
      await page.waitForTimeout(120);
      const afterRecover = await page.evaluate(() => ({
        created: window.__audioLog.created,
        played: window.__audioLog.played.slice(),
      }));
      assert.ok(afterRecover.created >= 2, 'Wedged AudioContext must be recreated');
      assert.ok(afterRecover.played.length >= 1 && afterRecover.played.every(n => n.state === 'running'),
        `Recreated AudioContext must play notes: ${JSON.stringify(afterRecover)}`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }

    // ── 2. Tablet touch targets, CSS touch-action/user-select, keyboard edge cases & swipe ──
    {
      const ctx = await browser.newContext({
        viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
      });
      await ctx.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        window.__fsActive = false;
        Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => true });
        Object.defineProperty(Document.prototype, 'fullscreenElement', { configurable: true, get: () => window.__fsActive ? document.documentElement : null });
        Element.prototype.requestFullscreen = function () {
          window.__fsActive = true;
          document.dispatchEvent(new Event('fullscreenchange'));
          return Promise.resolve();
        };
        Document.prototype.exitFullscreen = function () {
          window.__fsActive = false;
          document.dispatchEvent(new Event('fullscreenchange'));
          return Promise.resolve();
        };
      });
      await page.goto(base);
      await page.locator('#mPick').tap();
      await page.locator('#tree [data-solo="030"]:not([data-c])').tap();
      await page.locator('#go').tap();

      // CSS touch-action: manipulation & user-select: none on buttons, selectable question text
      const styles = await page.evaluate(() => {
        const opt = getComputedStyle(document.querySelector('.opt'));
        const qt = getComputedStyle(document.querySelector('.qt'));
        const prevBtn = document.querySelector('.foot .nvb[data-nav="prev"]').getBoundingClientRect();
        const nextBtn = document.querySelector('.foot .nvb[data-nav="next"]').getBoundingClientRect();
        return {
          optTouch: opt.touchAction,
          optSel: opt.userSelect || opt.webkitUserSelect,
          qtSel: qt.userSelect || qt.webkitUserSelect,
          prevW: prevBtn.width, prevH: prevBtn.height,
          nextW: nextBtn.width, nextH: nextBtn.height,
        };
      });
      assert.equal(styles.optTouch, 'manipulation');
      assert.equal(styles.optSel, 'none');
      assert.notEqual(styles.qtSel, 'none', 'Question text should remain selectable');
      assert.ok(styles.prevW >= 44 && styles.prevH >= 44, `Tablet prev button too small: ${JSON.stringify(styles)}`);
      assert.ok(styles.nextW >= 44 && styles.nextH >= 44, `Tablet next button too small: ${JSON.stringify(styles)}`);

      // Hidden #navNo focus bug (iPadOS Safari): open #navPop, close via #navBtn -> keyboard still works!
      await page.locator('#navBtn').tap();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'navNo');
      // Escape inside #navNo must close #navPop (no longer swallowed by stopPropagation)
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#navPop').isVisible(), false, 'Escape inside #navNo must close navPop');

      // Simulate iPadOS leaving focus on a hidden input: keyboard shortcut must auto-blur & execute!
      await page.evaluate(() => {
        const inp = document.getElementById('navNo');
        inp.focus();
        document.getElementById('navPop').classList.add('hidden');
      });
      // Turkish dotless 'ı' / dotted 'İ' must open offline hint on 030 even when hidden input holds focus!
      await page.evaluate(() => {
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ı', code: 'KeyI', bubbles: true, cancelable: true }));
      });
      assert.ok(await page.locator('#xHelp').isVisible(), 'Turkish ı key must trigger hint even after hidden input focus');
      await page.evaluate(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'İ', code: 'KeyI', bubbles: true, cancelable: true }));
      });
      assert.ok(await page.locator('#xNote').isVisible() || !(await page.locator('#xHelp').isVisible()),
        'Turkish İ key must toggle offline help');
      // Close help
      await page.keyboard.press('i');

      // Focused button + Enter must activate the button, NOT get swallowed by quiz Enter handler!
      await page.locator('#quizMore').focus();
      await page.keyboard.press('Enter');
      assert.ok(await page.locator('#quizExtra').isVisible(), 'Enter on focused #quizMore must open #quizExtra');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#quizExtra').isVisible(), false);

      // Modifier keys (Meta/Ctrl/Alt + A/T/P) must NOT misfire quiz shortcuts!
      const beforeId = await page.locator('.card .head > .lbl.num').textContent();
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Meta+t');
      await page.keyboard.press('Alt+p');
      assert.equal(await page.locator('.opt:disabled').count(), 0, 'Ctrl+A must not pick an option');
      assert.ok(await page.locator('#timerStrip').isVisible(), 'Meta+T must not hide timer strip');
      assert.equal(await page.locator('#tsAct').getAttribute('aria-pressed'), 'false', 'Alt+P must not pause timer');
      assert.equal(await page.locator('.card .head > .lbl.num').textContent(), beforeId);

      // Swipe left -> Q2, then immediately tap an option (<50ms) -> must register (no 400ms lockout on new Q)!
      await page.evaluate(() => {
        const card = document.querySelector('.card');
        const fire = (type, x, y) => {
          const ev = new Event(type, { bubbles: true, cancelable: true });
          const pt = { clientX: x, clientY: y, target: card };
          Object.defineProperty(ev, 'touches', { value: type === 'touchstart' ? [pt] : [] });
          Object.defineProperty(ev, 'changedTouches', { value: [pt] });
          card.dispatchEvent(ev);
        };
        fire('touchstart', 300, 300);
        fire('touchend', 120, 305);
      });
      assert.match(await page.locator('#navBtn').textContent(), /^2\//, 'Swipe left should advance to Q2');
      await page.locator('.opt').first().click();
      assert.ok(await page.locator('.opt:disabled').count() > 0, 'Immediate tap on new question after swipe must work');

      // Native dialog close event must clean up body.modal-open so keys keep working
      await page.locator('#quizMore').tap();
      await page.locator('#quizStats').tap();
      assert.equal(await page.evaluate(() => document.body.classList.contains('modal-open')), true);
      await page.evaluate(() => document.getElementById('sheet').close());
      await page.waitForFunction(() => !document.body.classList.contains('modal-open'));
      await page.keyboard.press('ArrowRight');
      assert.match(await page.locator('#navBtn').textContent(), /^3\//, 'ArrowRight must work after native dialog close');

      // Fullscreen toggle in quiz ⋯ drawer & home top bar
      await page.locator('#quizMore').tap();
      assert.ok(await page.locator('#quizFs').isVisible(), 'Fullscreen button must appear inside ⋯ drawer');
      await page.locator('#quizFs').tap();
      assert.equal(await page.evaluate(() => window.__fsActive), true, 'Tapping #quizFs must enter fullscreen');
      await page.locator('#quizMore').tap();
      assert.equal(await page.locator('#quizFs').getAttribute('aria-pressed'), 'true');
      assert.match(await page.locator('#quizFs').textContent(), /Tam ekrandan çık/);
      await page.locator('#quizFs').tap();
      assert.equal(await page.evaluate(() => window.__fsActive), false, 'Second tap on #quizFs must exit fullscreen');
      // Return home -> verify compact #bFs icon in .bar on tablet (1024px) and hidden on narrow phone (390px)
      await page.locator('#hb').tap();
      assert.ok(await page.locator('#bFs').isVisible(), 'Compact fullscreen icon should be visible on tablet home bar');
      await page.locator('#bFs').tap();
      assert.equal(await page.evaluate(() => window.__fsActive), true, 'Tapping #bFs must enter fullscreen');
      assert.equal(await page.locator('#bFs').getAttribute('aria-pressed'), 'true');
      await page.locator('#bFs').tap();
      assert.equal(await page.evaluate(() => window.__fsActive), false, 'Second tap on #bFs must exit fullscreen');
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.locator('#bFs').isVisible(), false, '#bFs must hide on narrow phone bar');

      assert.deepEqual(errors, []);
      await ctx.close();
    }

    console.log(engine + ': tablet audio (WAV/audioSession + WebAudio fallback), fullscreen, and touch/keyboard regression checks passed.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
