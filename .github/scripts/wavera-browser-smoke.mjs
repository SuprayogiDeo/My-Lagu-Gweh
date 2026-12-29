import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const site = 'https://suprayogideo.github.io/My-Lagu-Gweh/';
const viewports = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'tablet', width: 768, height: 1024, mobile: true },
  { name: 'mobile', width: 390, height: 844, mobile: true },
  { name: 'compact-mobile', width: 360, height: 780, mobile: true }
];

const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const report = [];

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.mobile,
      hasTouch: viewport.mobile,
      // UI smoke tests validate sw.js contents separately; block runtime registration
      // so a transient controllerchange update prompt cannot intercept test clicks.
      serviceWorkers: 'block',
      reducedMotion: 'no-preference'
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__waveraMotionCalls = [];
      window.__waveraViewTransitions = 0;
      const nativeViewTransition = Document.prototype.startViewTransition;
      if (typeof nativeViewTransition === 'function') {
        Document.prototype.startViewTransition = function (...args) {
          window.__waveraViewTransitions++;
          return nativeViewTransition.apply(this, args);
        };
      }
      const nativeAnimate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        window.__waveraMotionCalls.push({
          id: this.id || '',
          tag: this.tagName,
          className: typeof this.className === 'string' ? this.className : ''
        });
        return nativeAnimate.apply(this, args);
      };
    });
    const pageErrors = [];
    let themeCssStatus = null;
    let motionCssStatus = null;

    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('response', response => {
      if (response.url().includes('/wavera.css')) themeCssStatus = response.status();
      if (response.url().includes('/wavera-motion.css')) motionCssStatus = response.status();
    });

    let response = null;
    let published = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        response = await page.goto(site + '?browser-smoke=' + Date.now(), {
          waitUntil: 'domcontentloaded',
          timeout: 60000
        });
        if (response && response.ok()) {
          const title = await page.title();
          const themeLink = await page.locator('link[href*="wavera.css"]').count();
          const motionLink = await page.locator('link[href*="wavera-motion.css"]').count();
          const themeStatus = await page.evaluate(async () => {
            const link = document.querySelector('link[href*="wavera.css"]');
            if (!link) return false;
            try {
              const res = await fetch(link.href, { cache: 'no-store' });
              return res.ok && (await res.text()).includes('--wv-bg:#080B16');
            } catch { return false; }
          });
          const appMotionReady = await page.evaluate(async () => {
            try {
              const res = await fetch('app.js?v=127', { cache: 'no-store' });
              if (!res.ok) return false;
              const source = await res.text();
              return source.includes('function buka(v){')
                && source.includes("window.scrollTo({top:0,left:0,behavior:'instant'})")
                && !source.includes('document.startViewTransition(')
                && !source.includes('animasiMasukHalaman(');
            } catch { return false; }
          });
          const interactionReady = await page.evaluate(async () => {
            try {
              const [gestureRes, cutubeRes, cutubeCssRes] = await Promise.all([
                fetch('animasi.js?browser-smoke=' + Date.now(), { cache: 'no-store' }),
                fetch('cutube.js?browser-smoke=' + Date.now(), { cache: 'no-store' }),
                fetch('cutube.css?browser-smoke=' + Date.now(), { cache: 'no-store' })
              ]);
              const [gestureSource, cutubeSource, cutubeCssSource] = await Promise.all([gestureRes.text(), cutubeRes.text(), cutubeCssRes.text()]);
              return gestureRes.ok && cutubeRes.ok && cutubeCssRes.ok
                && cutubeCssSource.includes('.cu-seek-feedback')
                && cutubeCssSource.includes('pointer-events:none!important')
                && gestureSource.includes('const AMBANG_GESER=10, DOMINASI_GESER=1.18')
                && gestureSource.includes("e.type==='touchcancel'")
                && cutubeSource.includes('Ruang untuk video musikmu.')
                && cutubeSource.includes('cu-featured-media')
                && cutubeSource.includes('wavera-cutube-history-v1')
                && cutubeSource.includes('const thumbnailSources=video=>')
                && cutubeSource.includes('https://i.ytimg.com/vi/')
                && cutubeSource.includes("video.addEventListener('ended'")
                && cutubeSource.includes('openVideo(nextSong,null,true)')
                && cutubeSource.includes('player.append(cahaya(song),frame);')
                && cutubeSource.includes('loading.append(spinner,retry)')
                && cutubeSource.includes('function seekByGesture(delta)')
                && cutubeSource.includes("video.addEventListener('dblclick'")
                && cutubeSource.includes("video.addEventListener('pointerup'")
                && cutubeSource.includes('left.append(player,title,watchActions);')
                && !cutubeSource.includes('cu-autonext')
                && !cutubeSource.includes('cu-open-drive')
                && !cutubeSource.includes('cu-fullscreen');
            } catch { return false; }
          });
          const motionReady = await page.evaluate(async () => {
            const link = document.querySelector('link[href*="wavera-motion.css"]');
            if (!link) return false;
            try {
              const res = await fetch(link.href, { cache: 'no-store' });
              const source = await res.text();
              const thumbStart = source.indexOf('#geser::-webkit-slider-thumb{');
              const thumbEnd = thumbStart < 0 ? -1 : source.indexOf('}', thumbStart);
              const thumbRule = thumbEnd < 0 ? '' : source.slice(thumbStart, thumbEnd + 1);
              const volumeStart = source.indexOf('footer.penuh #volume{');
              const volumeEnd = volumeStart < 0 ? -1 : source.indexOf('}', volumeStart);
              const volumeRule = volumeEnd < 0 ? '' : source.slice(volumeStart, volumeEnd + 1);
              return res.ok
                && source.includes('--wv-page-transition:api-v1')
                && source.includes('--wv-panel-queue:latest-action')
                && source.includes('--wv-seekbar-thumb-ready:opacity-reset;')
                && source.includes('--wv-volume-accent:purple;')
                && volumeRule.includes('accent-color:var(--wv-purple);')
                && thumbRule.includes('width:0;')
                && thumbRule.includes('height:0;')
                && thumbRule.includes('opacity:1;');
            } catch { return false; }
          });
          const serviceWorkerReady = await page.evaluate(async () => {
            try {
              const res = await fetch('sw.js?browser-smoke=' + Date.now(), { cache: 'no-store' });
              return res.ok && (await res.text()).includes("const C='wavera-v127'");
            } catch { return false; }
          });
          const playbackReady = await page.evaluate(async () => {
            try {
              const res = await fetch('tampilan.js?browser-smoke=' + Date.now(), { cache: 'no-store' });
              const source = await res.text();
              return res.ok && source.includes('function statusPutar(status)')
                && source.includes("audio.addEventListener('waiting'")
                && source.includes("audio.addEventListener('playing'");
            } catch { return false; }
          });
          const viewportReady = await page.evaluate(async () => {
            try {
              const res = await fetch('index.html?browser-smoke=' + Date.now(), { cache: 'no-store' });
              const source = await res.text();
              const content = source.match(/<meta\s+name=["']viewport["']\s+content=["']([^"']+)["']/i)?.[1] || '';
              return res.ok
                && content.includes('width=device-width')
                && !/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\D|$)/i.test(content);
            } catch { return false; }
          });
          if (title === 'WAVERA' && themeLink > 0 && motionLink > 0 && themeStatus && motionReady && serviceWorkerReady && appMotionReady && interactionReady && playbackReady && viewportReady) {
            published = true;
            break;
          }
        }
      } catch (error) {
        console.log('Waiting for the deployed WAVERA site:', error.message);
      }
      await page.waitForTimeout(10000);
    }
    assert(published, 'The published WAVERA theme did not become available within 5 minutes');
    await page.waitForFunction(
      () => getComputedStyle(document.body).backgroundColor === 'rgb(8, 11, 22)',
      null,
      { timeout: 20000 }
    );
    assert.equal(
      await page.locator('meta[name="theme-color"]').getAttribute('content'),
      '#080B16'
    );
    await page.waitForFunction(() => document.querySelectorAll('nav button').length === 4);

    // Final responsive and accessibility structure checks on every viewport.
    const structure = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
      const required = ['judulTab','lagu','cutubeRoot','besar','kini','artis','play','prev','next','acak','ulang','geser','tbLirik','tbAntre','antrean','daftarAntre','panel','pesan'];
      const nav = [...document.querySelectorAll('nav button')];
      const play = document.querySelector('#play');
      const rect = el => {
        const r = el.getBoundingClientRect();
        return { width: r.width, height: r.height };
      };
      return {
        duplicateIds: ids.filter((id, i) => ids.indexOf(id) !== i),
        missing: required.filter(id => !document.getElementById(id)),
        navCount: nav.length,
        navLabels: nav.map(el => el.textContent.trim()),
        navHeights: nav.map(el => rect(el).height),
        play: rect(play),
        playLabel: play?.getAttribute('aria-label'),
        viewport: document.querySelector('meta[name="viewport"]')?.content || ''
      };
    });
    assert.deepEqual(structure.duplicateIds, [], 'Runtime DOM contains duplicate IDs');
    assert.deepEqual(structure.missing, [], 'A required player/navigation element is missing');
    assert.equal(structure.navCount, 4, 'WAVERA should expose four navigation tabs');
    assert(structure.navLabels.every(Boolean), 'Every navigation tab needs a visible label');
    assert(structure.navHeights.every(height => height >= 44), 'A navigation touch target is smaller than 44px');
    assert(structure.play.width >= 40 && structure.play.height >= 40, 'The play control is too small to tap comfortably');
    assert(structure.playLabel, 'The play control needs an accessible label');
    assert(!/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\D|$)/i.test(structure.viewport), 'Pinch-to-zoom should stay enabled');

    assert.equal(themeCssStatus, 200, 'wavera.css did not load successfully');
    assert.equal(motionCssStatus, 200, 'wavera-motion.css did not load successfully');
    assert.equal(
      await page.locator('meta[name="theme-color"]').getAttribute('content'),
      '#080B16'
    );

    // Every tab is already rendered from the app state and must appear immediately.
    const viewCallsBefore = await page.evaluate(() => window.__waveraViewTransitions);
    const motionCallsBeforeTabs = await page.evaluate(() => window.__waveraMotionCalls.length);
    await page.locator('nav button[data-tab="playlist"]').click();
    await page.locator('#pustaka button[data-pustaka="favorit"]').click();
    await page.waitForFunction(() => document.querySelector('#judulTab')?.textContent === 'Favorit');
    assert.equal(
      await page.evaluate(() => window.__waveraViewTransitions),
      viewCallsBefore,
      'Tab navigation must not invoke native View Transitions'
    );
    assert.equal(
      await page.evaluate(() => window.__waveraMotionCalls.length),
      motionCallsBeforeTabs,
      'Tab navigation must not animate the page title or list'
    );
    assert.equal(await page.locator('html.vt-halaman').count(), 0);

    // Reduced-motion preference does not change the already-instant tab behavior.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reducedViewCallsBefore = await page.evaluate(() => window.__waveraViewTransitions);
    const reducedMotionCallsBefore = await page.evaluate(() => window.__waveraMotionCalls.length);
    await page.locator('nav button[data-tab="playlist"]').click();
    await page.waitForFunction(() => document.querySelector('#judulTab')?.textContent === 'Playlist');
    assert.equal(await page.evaluate(() => window.__waveraViewTransitions), reducedViewCallsBefore);
    assert.equal(await page.evaluate(() => window.__waveraMotionCalls.length), reducedMotionCallsBefore);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Rapid tab taps must show the last selected tab immediately without a transition lock.
    const rapidBefore = await page.evaluate(() => window.__waveraViewTransitions);
    const rapidMotionBefore = await page.evaluate(() => window.__waveraMotionCalls.length);
    await page.evaluate(() => {
      document.querySelector('#pustaka button[data-pustaka="favorit"]').click();
      document.querySelector('nav button[data-tab="playlist"]').click();
      document.querySelector('nav button[data-tab="cari"]').click();
    });
    await page.waitForFunction(() =>
      document.querySelector('#judulTab')?.textContent === 'Cari'
      && !document.querySelector('#cari')?.hidden
    );
    assert.equal(await page.evaluate(() => window.__waveraViewTransitions), rapidBefore);
    assert.equal(await page.evaluate(() => window.__waveraMotionCalls.length), rapidMotionBefore);
    assert.equal(await page.locator('html.vt-halaman').count(), 0);

    // Browser Back returns to the library home using the same instant tab switch.
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.querySelector('#judulTab')?.textContent === 'Musik');
    assert.equal(await page.locator('html.vt-halaman').count(), 0);

    // Exercise playback UI state transitions deterministically without relying on a real audio file.
    const playbackStates = await page.evaluate(() => {
      const media = eval('audio');
      const button = document.querySelector('#play');
      const snapshot = () => ({
        state: button.dataset.state,
        label: button.getAttribute('aria-label'),
        pressed: button.getAttribute('aria-pressed'),
        busy: button.getAttribute('aria-busy'),
        spinner: getComputedStyle(button, '::before').animationName
      });
      window.__waveraMockPaused = false;
      Object.defineProperty(media, 'paused', {
        configurable: true,
        get: () => window.__waveraMockPaused
      });
      media.dispatchEvent(new Event('play'));
      const loading = snapshot();
      media.dispatchEvent(new Event('waiting'));
      const buffering = snapshot();
      media.dispatchEvent(new Event('playing'));
      const playing = snapshot();
      media.dispatchEvent(new Event('stalled'));
      const stalled = snapshot();
      window.__waveraMockPaused = true;
      media.dispatchEvent(new Event('pause'));
      const paused = snapshot();
      media.dispatchEvent(new Event('error'));
      const error = snapshot();
      media.dispatchEvent(new Event('pause'));
      delete media.paused;
      delete window.__waveraMockPaused;
      return { loading, buffering, playing, stalled, paused, error, reset: snapshot() };
    });
    assert.equal(playbackStates.loading.state, 'loading');
    assert.equal(playbackStates.loading.label, 'Memuat lagu');
    assert.equal(playbackStates.loading.busy, 'true');
    assert.equal(playbackStates.loading.pressed, 'true');
    assert.equal(playbackStates.loading.spinner, 'wv-playback-spin');
    assert.equal(playbackStates.buffering.state, 'buffering');
    assert.equal(playbackStates.buffering.label, 'Memuat lagu');
    assert.equal(playbackStates.playing.state, 'playing');
    assert.equal(playbackStates.playing.label, 'Jeda');
    assert.equal(playbackStates.playing.pressed, 'true');
    assert.equal(playbackStates.playing.busy, null);
    assert.equal(playbackStates.stalled.state, 'buffering');
    assert.equal(playbackStates.paused.state, 'idle');
    assert.equal(playbackStates.paused.label, 'Putar');
    assert.equal(playbackStates.paused.pressed, 'false');
    assert.equal(playbackStates.paused.busy, null);
    assert.equal(playbackStates.error.state, 'error');
    assert.equal(playbackStates.error.label, 'Coba putar lagi');
    assert.equal(playbackStates.reset.state, 'idle');

    // Verify lyrics and queue panels switch smoothly and expose their toggle state.
    const fullPlayer = page.locator('footer');
    await fullPlayer.evaluate(el => el.classList.add('penuh'));
    const lyricsButton = page.locator('#tbLirik');
    const queueButton = page.locator('#tbAntre');
    await lyricsButton.click();
    await page.waitForFunction(() => document.querySelector('footer')?.classList.contains('lirik'));
    await page.waitForFunction(() => document.querySelector('#tbLirik')?.getAttribute('aria-pressed') === 'true');
    assert.equal(
      await page.evaluate(() => window.__waveraMotionCalls.some(call => call.id === 'besar')),
      true,
      'Lyrics panel switch should animate the player cover'
    );
    await page.waitForFunction(() => !document.documentElement.classList.contains('vt-pemutar'));
    await queueButton.click();
    await page.waitForFunction(() => document.querySelector('footer')?.classList.contains('antrean'));
    await page.waitForFunction(() => document.querySelector('#tbAntre')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await lyricsButton.getAttribute('aria-pressed'), 'false');
    assert.equal(
      await page.evaluate(() => window.__waveraMotionCalls.some(call => call.id === 'antrean')),
      true,
      'Queue panel switch should animate the queue panel'
    );
    await page.waitForFunction(() => !document.documentElement.classList.contains('vt-pemutar'));
    await lyricsButton.click();
    await page.waitForFunction(() => document.querySelector('footer')?.classList.contains('lirik'));
    await page.waitForFunction(() => document.querySelector('#tbLirik')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await queueButton.getAttribute('aria-pressed'), 'false');
    await page.waitForFunction(() => !document.documentElement.classList.contains('vt-pemutar'));
    await lyricsButton.click();
    await page.waitForFunction(() => !document.querySelector('footer')?.classList.contains('lirik'));
    await page.waitForFunction(() => document.querySelector('#tbLirik')?.getAttribute('aria-pressed') === 'false');
    await page.waitForFunction(() => !document.documentElement.classList.contains('vt-pemutar'));

    // Two fast taps are both honored: open then close the lyrics panel.
    await page.evaluate(() => {
      const button = document.querySelector('#tbLirik');
      button.click();
      button.click();
    });
    await page.waitForFunction(() =>
      !document.querySelector('footer')?.classList.contains('lirik')
      && !document.querySelector('footer')?.classList.contains('antrean')
    );
    await page.waitForFunction(() => document.querySelector('#tbLirik')?.getAttribute('aria-pressed') === 'false');
    await page.waitForFunction(() => !document.documentElement.classList.contains('vt-pemutar'));

    // Horizontal player swipe must change track direction; ambiguous diagonal motion must not.
    await page.evaluate(() => {
      window.__waveraGestureSteps = [];
      window.__waveraGesturePreviousCur = cur;
      window.__waveraGesturePreviousStep = step;
      cur = '__wavera-browser-gesture__';
      step = direction => window.__waveraGestureSteps.push(direction);
    });
    const coverBox = await page.locator('#besar').boundingBox();
    assert(coverBox, 'Player cover should be visible for swipe tests');
    const centerX = coverBox.x + coverBox.width / 2;
    const centerY = coverBox.y + coverBox.height / 2;

    await page.mouse.move(centerX, centerY);
    await page.mouse.down();
    await page.mouse.move(centerX + 16, centerY + 16, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(420);
    assert.deepEqual(
      await page.evaluate(() => window.__waveraGestureSteps),
      [],
      'Diagonal movement should not trigger a track change'
    );

    await page.mouse.move(centerX, centerY);
    await page.mouse.down();
    await page.mouse.move(centerX - 100, centerY, { steps: 6 });
    await page.mouse.up();
    await page.waitForFunction(() => window.__waveraGestureSteps?.length === 1);
    assert.deepEqual(
      await page.evaluate(() => window.__waveraGestureSteps),
      [1],
      'A completed left swipe should advance to the next track'
    );
    await page.waitForTimeout(360);

    // Pointer cancellation should spring the cover back without changing tracks.
    await page.mouse.move(centerX, centerY);
    await page.mouse.down();
    await page.mouse.move(centerX - 34, centerY, { steps: 3 });
    await page.evaluate(() => {
      document.querySelector('footer').dispatchEvent(new PointerEvent('pointercancel', {
        bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true,
        clientX: window.__waveraLastGestureX || 0, clientY: window.__waveraLastGestureY || 0
      }));
    });
    await page.mouse.up();
    await page.waitForTimeout(430);
    assert.deepEqual(
      await page.evaluate(() => window.__waveraGestureSteps),
      [1],
      'Cancelled swipe must not change tracks'
    );
    await page.evaluate(() => {
      cur = window.__waveraGesturePreviousCur;
      step = window.__waveraGesturePreviousStep;
      delete window.__waveraGestureSteps;
      delete window.__waveraGesturePreviousCur;
      delete window.__waveraGesturePreviousStep;
    });

    // On touch-capable mobile, a system touchcancel at the top of the queue must restore the sheet.
    if (viewport.mobile) {
      const touchCancelTested = await page.evaluate(() => {
        if (typeof Touch !== 'function' || typeof TouchEvent !== 'function') return false;
        const footer = document.querySelector('footer');
        const list = document.querySelector('#daftarAntre');
        footer.classList.add('penuh','antrean');
        list.scrollTop = 0;
        const makeTouch = y => new Touch({
          identifier: 41, target: list, clientX: 150, clientY: y,
          screenX: 150, screenY: y, pageX: 150, pageY: y,
          radiusX: 2, radiusY: 2, rotationAngle: 0, force: 1
        });
        const awal = makeTouch(80);
        list.dispatchEvent(new TouchEvent('touchstart', {
          bubbles: true, cancelable: true, touches: [awal],
          targetTouches: [awal], changedTouches: [awal]
        }));
        const gerak = makeTouch(105);
        list.dispatchEvent(new TouchEvent('touchmove', {
          bubbles: true, cancelable: true, touches: [gerak],
          targetTouches: [gerak], changedTouches: [gerak]
        }));
        list.dispatchEvent(new TouchEvent('touchcancel', {
          bubbles: true, cancelable: true, touches: [],
          targetTouches: [], changedTouches: [gerak]
        }));
        return true;
      });
      if (touchCancelTested) {
        await page.waitForTimeout(620);
        assert.equal(await fullPlayer.evaluate(el => el.classList.contains('penuh')), true);
        assert.equal(await fullPlayer.evaluate(el => el.classList.contains('antrean')), true);
        await fullPlayer.evaluate(el => el.classList.remove('antrean'));
      }
    }

    // Verify active shuffle/repeat indicators have no white dot; repeat-one keeps its "1" badge.
    const shuffleButton = page.locator('#acak');
    await shuffleButton.click();
    assert.equal(await shuffleButton.evaluate(el => el.classList.contains('on')), true);
    assert.equal(
      await shuffleButton.evaluate(el => getComputedStyle(el, '::after').display),
      'none',
      'Active shuffle should not render a white status dot'
    );

    const repeatButton = page.locator('#ulang');
    await repeatButton.click();
    assert.equal(await repeatButton.evaluate(el => el.classList.contains('on')), true);
    assert.equal(
      await repeatButton.evaluate(el => getComputedStyle(el, '::after').display),
      'none',
      'Active repeat-all should not render a white status dot'
    );
    await repeatButton.click();
    assert.equal(
      await repeatButton.evaluate(el => getComputedStyle(el, '::after').content),
      '"1"',
      'Repeat-one should retain its numeric mode indicator'
    );
    // Seekbar thumb is subtle at rest, visible on hover/focus, and keeps its played fill in sync.
    const seekbar = page.locator('#geser');
    await page.mouse.up();
    await page.mouse.move(2, 2);
    await seekbar.evaluate(el => el.blur());
    await page.waitForTimeout(180);
    assert.equal(await seekbar.evaluate(el => el.matches(':hover')), false);
    assert.equal(await seekbar.evaluate(el => el.matches(':focus-visible')), false);
    assert.equal(await seekbar.evaluate(el => el.matches(':active')), false);
    await seekbar.hover();
    assert.equal(await seekbar.evaluate(el => el.matches(':hover')), true);
    await seekbar.evaluate(el => {
      el.value = '37';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.equal(await seekbar.evaluate(el => el.style.getPropertyValue('--isi')), '37%');
    await seekbar.evaluate(el => {
      el.value = '0';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const volume = page.locator('#volume');
    assert.equal(await volume.evaluate(el => getComputedStyle(el).accentColor), 'rgb(129, 117, 245)');

    await fullPlayer.evaluate(el => el.classList.remove('penuh','lirik','antrean'));

    await page.locator('nav button[data-tab="cari"]').click();
    const search = page.locator('#cari');
    await search.waitFor({ state: 'visible' });
    await search.fill('test');
    await page.waitForTimeout(250);

    await page.locator('nav button[data-tab="cutube"]').click();
    await page.waitForFunction(() => document.body.classList.contains('cu-active'));
    assert.equal(await page.locator('#cutubeRoot').isVisible(), true);
    // Empty catalog: only the agreed invitation is shown.
    await page.evaluate(() => {
      localStorage.removeItem('wavera-cutube-history-v1');
      localStorage.removeItem('wavera-cutube-favorites-v1');
      localStorage.removeItem('wavera-cutube-watch-later-v1');
      localStorage.removeItem('wavera-cutube-queue-v1');
      window.cuTubeSetVideos([]);
    });
    assert.equal(await page.locator('#cutubeRoot .cu-empty-copy h2').textContent(), 'Ruang untuk video musikmu.');
    assert.equal(await page.locator('#cutubeRoot .cu-featured').count(), 1);
    assert.equal(await page.locator('#cutubeRoot .cu-history').count(), 0);
    assert.equal(await page.locator('nav button[data-tab="cutube"] .nav-label').isVisible(), false, 'CuTube tab should remain icon-only');
    assert.equal(await page.locator('#cutubeRoot video').count(), 0, 'Empty CuTube should not create a video player');

    // Use a known-valid raster image so Chromium can decode thumbnails consistently.
    const testPixel = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAEAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWVpjZGVmZ2hpanN0dXZ4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ4eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDhIoy7Sok9xBHDM8KJBM0ahUYqOFIyeM5P8sAFFFfUpI8avXqwqOMZNL1P/9k=', 'base64');
    await page.route('https://i.ytimg.com/**', route => route.fulfill({
      status:200,contentType:'image/jpeg',body:testPixel
    }));
    await page.route('https://drive.google.com/thumbnail**', route => route.fulfill({
      status:200,contentType:'image/jpeg',body:testPixel
    }));
    let workerRequests=0;
    await page.route(url => url.href.startsWith('https://wavera-cutube-stream.mycutubes.workers.dev/video?id='), async route => {
      workerRequests++;
      await new Promise(resolve => setTimeout(resolve, 350));
      await route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({error:'smoke-test fixture'})});
    });

    // Discovery: feature a catalog video as a static poster; show watch history only after viewing.
    await page.evaluate(() => {
      window.cuTubeSetVideos([
        {id:'smoke-video-2',title:'Video Kedua Uji',artist:'Artis Kedua',album:'Album Uji',pop:70,gdrive_id:'drive-test-2',youtube_id:'yt-test-2',video_duration:200,url:'https://example.test/two.mp3',isBank:true},
        {id:'smoke-video-1',title:'Video Pilihan Uji',artist:'Artis Uji',album:'Album Uji',pop:100,gdrive_id:'drive-test-1',youtube_id:'yt-test-1',video_duration:180,url:'https://example.test/one.mp3',isBank:true}
      ]);
    });
    await page.locator('#cutubeRoot .cu-featured-media img').evaluate(image => image.decode());
    await page.locator('#cutubeRoot .cu-grid .cu-thumb img').first().evaluate(image => image.decode());
    assert.equal(await page.locator('#cutubeRoot .cu-featured-media').count(), 1, 'Discovery must include one featured static video');
    assert.equal(await page.locator('#cutubeRoot .cu-feature-title').textContent(), 'Video Pilihan Uji', 'Featured video should display the real selected catalog title');
    assert.equal(await page.locator('#cutubeRoot .cu-history').isHidden(), true, 'Continue watching should be hidden before playback progress exists');
    assert.equal(await page.locator('#cutubeRoot video').count(), 0, 'Featured video must not autoplay');
    assert.equal(await page.locator('#cutubeRoot .cu-library-shortcut').count(), 5, 'Personal library shortcuts should expose all videos, history, favorites, watch later and queue');

    // Favorites and Watch Later are private, persistent library shelves.
    await page.locator('#cutubeRoot .cu-grid .cu-action-favorite').first().click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('wavera-cutube-favorites-v1')||'[]')),['drive-test-1']);
    await page.locator('#cutubeRoot .cu-library-shortcut[data-mode="favorites"]').click();
    assert.equal(await page.locator('#cutubeRoot .cu-section-title').textContent(),'Favorit');
    assert.equal(await page.locator('#cutubeRoot .cu-grid .cu-card-title').first().textContent(),'Video Pilihan Uji');
    await page.locator('#cutubeRoot .cu-grid .cu-action-favorite').first().click();
    assert.equal(await page.locator('#cutubeRoot .cu-empty strong').textContent(),'Belum ada video favorit','Removing a favorite should update its shelf immediately');

    await page.locator('#cutubeRoot .cu-library-shortcut[data-mode="home"]').click();
    await page.locator('#cutubeRoot .cu-grid .cu-action-later').nth(1).click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('wavera-cutube-watch-later-v1')||'[]')),['drive-test-2']);
    await page.locator('#cutubeRoot .cu-library-shortcut[data-mode="later"]').click();
    assert.equal(await page.locator('#cutubeRoot .cu-section-title').textContent(),'Tonton nanti');
    assert.equal(await page.locator('#cutubeRoot .cu-grid .cu-card-title').first().textContent(),'Video Kedua Uji');

    await page.locator('#cutubeRoot .cu-library-shortcut[data-mode="home"]').click();
    await page.locator('#cutubeRoot .cu-grid .cu-action-queue').first().click();
    await page.locator('#cutubeRoot .cu-grid .cu-action-queue').nth(1).click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('wavera-cutube-queue-v1')||'[]')),['drive-test-1','drive-test-2']);
    await page.locator('#cutubeRoot .cu-library-shortcut[data-mode="queue"]').click();
    assert.equal(await page.locator('#cutubeRoot .cu-section-title').textContent(),'Antrean video');
    assert.deepEqual(await page.locator('#cutubeRoot .cu-grid .cu-card-title').allTextContents(),['Video Pilihan Uji','Video Kedua Uji']);
    await page.locator('#cutubeRoot .cu-queue-card-controls .cu-queue-move').nth(1).click();
    assert.deepEqual(await page.locator('#cutubeRoot .cu-grid .cu-card-title').allTextContents(),['Video Kedua Uji','Video Pilihan Uji'],'Queue ordering should be editable');
    await page.locator('#cutubeRoot .cu-queue-remove').first().click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('wavera-cutube-queue-v1')||'[]')),['drive-test-1']);
    await page.locator('#cutubeRoot .cu-queue-remove').first().click();
    assert.equal(await page.locator('#cutubeRoot .cu-empty strong').textContent(),'Antrean video masih kosong');

    await page.locator('#cutubeRoot .cu-library-shortcut[data-mode="home"]').click();

    // Mobile search must not turn into a blank screen when the field is first focused.
    if (viewport.mobile) {
      const cuSearch = page.locator('#cutubeRoot .cu-search input');
      await cuSearch.focus();
      assert.equal(await page.locator('#cutubeRoot .cu-saran-heading').textContent(), 'Video dalam koleksi kamu');
      assert.equal(await page.locator('#cutubeRoot .cu-layout').isHidden(), true, 'Focusing mobile search should present a dedicated search surface');
      assert.equal(await page.locator('nav').isHidden(), true, 'Global tabs should not cover the mobile search surface');
      assert.equal(await page.locator('#cutubeRoot .cu-saran-baris').count(), 2, 'Focus with an empty query should show videos from the private collection');
      await cuSearch.fill('query-yang-tidak-ada-123');
      assert.equal(await page.locator('#cutubeRoot .cu-saran-empty').textContent(), 'Tidak ada video yang cocok dengan pencarian ini.');
      await cuSearch.fill('');
      assert.equal(await page.locator('#cutubeRoot .cu-saran-baris').count(), 2, 'Clearing search should restore collection suggestions');
      await page.locator('#cutubeRoot .cu-cari-back').click();
      assert.equal(await page.locator('#cutubeRoot .cu-featured').isVisible(), true, 'Closing mobile search should restore the CuTube catalog');
    }
    // YouTube is the primary thumbnail; Google Drive is the fallback; failed images leave a designed placeholder.
    const featuredFallback = await page.locator('#cutubeRoot .cu-featured-media').evaluate(button => {
      const image = button.querySelector('img');
      if (!image) return null;
      const primary = image.src;
      image.dispatchEvent(new Event('error'));
      const fallback = image.src;
      image.dispatchEvent(new Event('error'));
      return {
        primary,
        fallback,
        removed: !image.isConnected,
        placeholder: button.classList.contains('cu-feature-no-thumb')
      };
    });
    assert(featuredFallback, 'Featured poster should create an image element');
    assert(featuredFallback.primary.includes('i.ytimg.com/vi/yt-test-1/hqdefault.jpg'), 'Featured poster should try its YouTube thumbnail first');
    assert(featuredFallback.fallback.includes('/thumbnail?id=drive-test-1'), 'Featured poster should fall back to its Google Drive thumbnail');
    assert.equal(featuredFallback.removed, true, 'Failed thumbnail sources should remove the image cleanly');
    assert.equal(featuredFallback.placeholder, true, 'Failed featured thumbnail should retain the designed placeholder');

    const cardFallback = await page.locator('#cutubeRoot .cu-grid .cu-thumb').first().evaluate(cover => {
      const image = cover.querySelector('img');
      if (!image) return null;
      const primary = image.src;
      image.dispatchEvent(new Event('error'));
      const fallback = image.src;
      image.dispatchEvent(new Event('error'));
      return {primary, fallback, removed: !image.isConnected, placeholder: cover.classList.contains('cu-no-thumb')};
    });
    assert(cardFallback, 'Video card should create a thumbnail image');
    assert(cardFallback.primary.includes('i.ytimg.com/vi/yt-test-1/hqdefault.jpg'), 'Video card should try YouTube thumbnail first');
    assert(cardFallback.fallback.includes('/thumbnail?id=drive-test-1'), 'Video card should try Google Drive after YouTube fails');
    assert.equal(cardFallback.removed, true, 'Card image should be removed only after both sources fail');
    assert.equal(cardFallback.placeholder, true, 'Video card should show its no-thumbnail placeholder');
    const navCss = await page.locator('nav').evaluate(el => {
      const rect = el.getBoundingClientRect();
      return {
        direction:getComputedStyle(el).flexDirection,
        position:getComputedStyle(el).position,
        left:rect.left,right:rect.right,bottom:rect.bottom,
        bottomOffset:parseFloat(getComputedStyle(el).bottom)||0,
        viewportHeight:document.documentElement.clientHeight,viewportWidth:document.documentElement.clientWidth
      };
    });
    assert.equal(navCss.position, 'fixed', 'CuTube navigation should stay fixed to the viewport');
    assert(Math.abs((navCss.viewportHeight-navCss.bottom)-navCss.bottomOffset) <= 3, 'CuTube navigation should align with the browser safe-area bottom inset');
    if (viewport.width >= 900) {
      assert.equal(navCss.direction, 'row', 'Desktop CuTube navigation should match the bottom tab bar');
      assert(navCss.left <= 12 && navCss.viewportWidth-navCss.right <= 12, 'Desktop bottom tabs should span the viewport width');
    }
    await page.locator('#cutubeRoot .cu-featured-media').click();
    await page.locator('#cutubeRoot .cu-watch-page').waitFor({state:'visible'});
    assert.equal(await page.locator('#cutubeRoot .cu-player-frame video').count(), 1, 'Selecting a featured video should open the native Watch View player');
    assert.equal(await page.locator('#cutubeRoot .cu-player-frame video').getAttribute('controls'), '');
    await page.evaluate(isMobile => { window.__waveraIsMobile = isMobile; }, viewport.mobile);
    assert((await page.locator('#cutubeRoot .cu-player-frame video').getAttribute('src')).includes('/video?id=drive-test-1'), 'Native player should use the Cloudflare Worker stream URL');
    assert.equal(await page.locator('#cutubeRoot .cu-player-tools, #cutubeRoot .cu-open-drive, #cutubeRoot .cu-fullscreen').count(), 0, 'Extra Drive and fullscreen buttons must be removed');
    assert.equal(await page.locator('#cutubeRoot .cu-player-loading strong, #cutubeRoot .cu-player-loading small').count(), 0, 'Buffering overlay must not contain explanatory text');
    assert.equal(await page.locator('#cutubeRoot .cu-player-spinner').isVisible(), true, 'Buffering should be represented by the spinner only');
    assert.equal(await page.locator('#cutubeRoot .cu-autonext').count(), 0, 'Automatic next should run without a visible panel or countdown');
    await page.waitForFunction(() => Boolean(document.querySelector('#cutubeRoot .cu-player-frame video')?.error), null, {timeout:10000});
    assert.equal(await page.locator('#cutubeRoot .cu-player-retry').isVisible(), true, 'A failed stream should expose a retry action');
    assert.equal(await page.locator('#cutubeRoot .cu-seek-feedback .cu-seek-flash').count(), 2, 'Watch View must expose left and right seek feedback');
    const seekResults=await page.locator('#cutubeRoot .cu-player-frame video').evaluate(media => {
      let current=35;
      Object.defineProperty(media,'readyState',{configurable:true,get:()=>4});
      Object.defineProperty(media,'duration',{configurable:true,get:()=>100});
      Object.defineProperty(media,'currentTime',{configurable:true,get:()=>current,set:value=>{current=value}});
      const rect=media.getBoundingClientRect();
      if (window.__waveraIsMobile) {
        media.dispatchEvent(new MouseEvent('dblclick',{
          bubbles:true,cancelable:true,clientX:rect.left+rect.width*.78,clientY:rect.top+rect.height*.45
        }));
        const syntheticClick=current;
        const tap=(side)=>{
          const event=new PointerEvent('pointerup',{
            bubbles:true,cancelable:true,pointerType:'touch',isPrimary:true,
            clientX:rect.left+rect.width*(side==='right'?.78:.22),
            clientY:rect.top+rect.height*.45
          });
          media.dispatchEvent(event);
        };
        tap('right');tap('right');
        const forward=current;
        tap('left');tap('left');
        return {syntheticClick,forward,backward:current,mode:'touch'};
      }
      media.dispatchEvent(new MouseEvent('dblclick',{
        bubbles:true,cancelable:true,clientX:rect.left+rect.width*.78,clientY:rect.top+rect.height*.45
      }));
      const forward=current;
      media.dispatchEvent(new MouseEvent('dblclick',{
        bubbles:true,cancelable:true,clientX:rect.left+rect.width*.22,clientY:rect.top+rect.height*.45
      }));
      return {forward,backward:current,mode:'mouse'};
    });
    if (seekResults.mode==='touch') assert.equal(seekResults.syntheticClick,35, 'Synthetic dblclick must not duplicate touch double-tap seeking');
    assert.equal(seekResults.forward,45, 'A double tap/click on the right half must seek forward exactly 10 seconds');
    assert.equal(seekResults.backward,35, 'A double tap/click on the left half must seek backward exactly 10 seconds');
    const seekStyles=await page.locator('#cutubeRoot .cu-seek-feedback').evaluate(el=>({
      pointerEvents:getComputedStyle(el).pointerEvents,
      left:getComputedStyle(el.querySelector('.cu-seek-flash-left')).width,
      right:getComputedStyle(el.querySelector('.cu-seek-flash-right')).width
    }));
    assert.equal(seekStyles.pointerEvents,'none','Seek feedback must not block native video controls');
    const requestsBeforeRetry=workerRequests;
    const retryRequest=page.waitForRequest(request => request.url().startsWith('https://wavera-cutube-stream.mycutubes.workers.dev/video?id='));
    await page.locator('#cutubeRoot .cu-player-retry').click();
    await retryRequest;
    await page.waitForFunction(() => Boolean(document.querySelector('#cutubeRoot .cu-player-frame video')?.error), null, {timeout:10000});
    assert(workerRequests>requestsBeforeRetry, 'Retry should request the stream from Cloudflare again');
    assert.equal(await page.locator('#cutubeRoot .cu-lyrics-panel, #cutubeRoot .cu-sync-box').count(), 0, 'CuTube is video only');
    await page.locator('#cutubeRoot .cu-player-frame video').evaluate(media => {
      media.dispatchEvent(new Event('timeupdate'));
      media.dispatchEvent(new Event('pause'));
    });
    const savedHistory = await page.evaluate(() => JSON.parse(localStorage.getItem('wavera-cutube-history-v1')||'[]'));
    assert.equal(savedHistory[0]?.id, 'drive-test-1', 'Opening a video should save it to watch history');
    assert.equal(savedHistory[0]?.currentTime, 35, 'Watch history should save the actual media position');
    assert.equal(savedHistory[0]?.progress, 0.35, 'Watch history should save the playback percentage');
    await page.locator('#cutubeRoot .cu-back').click();
    await page.locator('#cutubeRoot .cu-featured').waitFor({state:'visible'});
    assert.equal(await page.locator('#cutubeRoot .cu-history').isHidden(), false, 'Continue watching should appear when a partial playback position exists');
    assert.equal(await page.locator('#cutubeRoot .cu-history-card .cu-card-title').first().textContent(), 'Video Pilihan Uji');
    assert.equal(await page.locator('#cutubeRoot .cu-history-card .cu-thumb-progress-fill').first().evaluate(el=>el.style.width),'35%','Continue cards should display a visible progress bar');

    await page.locator('#cutubeRoot .cu-history-card .cu-thumb').first().click();
    await page.locator('#cutubeRoot .cu-player-retry').waitFor({state:'visible',timeout:10000});
    const resumedAt=await page.locator('#cutubeRoot .cu-player-frame video').evaluate(media=>{
      let current=0;
      Object.defineProperty(media,'readyState',{configurable:true,get:()=>1});
      Object.defineProperty(media,'duration',{configurable:true,get:()=>100});
      Object.defineProperty(media,'currentTime',{configurable:true,get:()=>current,set:value=>{current=value}});
      media.dispatchEvent(new Event('loadedmetadata'));
      media.dispatchEvent(new Event('seeked'));
      return current;
    });
    assert.equal(resumedAt,35,'Continue Watching should resume from the saved playback position');
    await page.locator('#cutubeRoot .cu-back').click();
    await page.locator('#cutubeRoot .cu-featured').waitFor({state:'visible'});

    // Keep the player retry/history checks independent from the short auto-next fixture.
    await page.evaluate(() => window.cuTubeSetVideos([
      {id:'smoke-video-2',title:'Video Kedua Uji',artist:'Artis Kedua',album:'Album Uji',pop:70,gdrive_id:'drive-test-2',youtube_id:'yt-test-2',video_duration:200,url:'https://example.test/two.mp3',isBank:true},
      {id:'smoke-video-1',title:'Video Pilihan Uji',artist:'Artis Uji',album:'Album Uji',pop:100,gdrive_id:'drive-test-1',youtube_id:'yt-test-1',video_duration:2,url:'https://example.test/one.mp3',isBank:true}
    ]));
    // Automatic next should react to the real media ended event without showing a countdown panel.
    await page.locator('#cutubeRoot .cu-featured-media').click();
    await page.locator('#cutubeRoot .cu-watch-page').waitFor({state:'visible'});
    assert.equal(await page.locator('#cutubeRoot .cu-autonext, #cutubeRoot .cu-autonext-countdown').count(), 0, 'Automatic next must stay in the background');
    assert.equal(await page.locator('#cutubeRoot .cu-player-frame video').count(), 1);
    await page.waitForFunction(() => Boolean(document.querySelector('#cutubeRoot .cu-player-frame video')?.error), null, {timeout:10000});
    await page.locator('#cutubeRoot .cu-player-frame video').evaluate(media => media.dispatchEvent(new Event('ended')));
    await page.waitForFunction(
      () => document.querySelector('#cutubeRoot .cu-video-heading h1')?.textContent === 'Video Kedua Uji',
      null,
      {timeout:6000}
    );
    const beforeCutubeExit = await page.evaluate(() => window.__waveraViewTransitions);
    const motionBeforeCutubeExit = await page.evaluate(() => window.__waveraMotionCalls.length);
    await page.locator('nav button[data-tab="playlist"]').click();
    await page.waitForFunction(() =>
      !document.body.classList.contains('cu-active')
      && document.querySelector('#judulTab')?.textContent === 'Playlist'
    );
    assert.equal(await page.evaluate(() => window.__waveraViewTransitions), beforeCutubeExit);
    assert.equal(await page.evaluate(() => window.__waveraMotionCalls.length), motionBeforeCutubeExit);
    assert.equal(await page.locator('html.vt-halaman').count(), 0);

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    assert.equal(overflow, false, `${viewport.name} layout has horizontal page overflow`);
    assert.deepEqual(pageErrors, [], `Uncaught browser errors: ${pageErrors.join(' | ')}`);

    report.push({
      viewport: viewport.name,
      title: await page.title(),
      themeBackground: await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor),
      tabs: await page.locator('nav button').count(),
      themeCssStatus,
      motionCssStatus,
      pageErrors: pageErrors.length
    });

    await context.close();
  }

  // Real MP3, saved-position restore, repository LRC timing, and playlist CRUD.
  const mediaBankResponse=await fetch(site+'bank.json?media-e2e='+Date.now(),{cache:'no-store'});
  assert.equal(mediaBankResponse.status,200,'The published song bank must load for media integration tests.');
  const mediaBank=await mediaBankResponse.json();
  const fiveTrack=mediaBank.find(song=>song.title==='505'&&song.artist==='Arctic Monkeys');
  const sesiTrack=mediaBank.find(song=>song.title==='Sesi Potret'&&song.artist==='eńau & Ari Lesmana');
  const yellowTrack=mediaBank.find(song=>song.title==='Yellow'&&song.artist==='Coldplay');
  assert(fiveTrack&&sesiTrack&&yellowTrack,'Required MP3/LRC integration samples are missing from bank.json.');

  const mediaContext=await browser.newContext({
    viewport:{width:1440,height:900},
    serviceWorkers:'block',
    reducedMotion:'reduce'
  });
  const mediaPage=await mediaContext.newPage();
  const mediaPageErrors=[];
  mediaPage.on('pageerror',error=>mediaPageErrors.push(error.message));
  // Avoid the app's background duration scan; the real <audio> metadata is still tested.
  const cachedDurations=Object.fromEntries(mediaBank.map(song=>['bank:'+song.url,999]));
  await mediaContext.addInitScript(durations=>{
    localStorage.setItem('durasi',JSON.stringify(durations));
  },cachedDurations);
  try{
    await mediaPage.goto(site+'?media-integration='+Date.now(),{
      waitUntil:'domcontentloaded',timeout:60000
    });
    await mediaPage.waitForFunction(()=>typeof bankSongs!=='undefined'&&bankSongs.length===233,null,{timeout:30000});

    // Also verify the separate Laguku-Musik MP3 asset repository path.
    await mediaPage.evaluate(id=>play(id),'bank:'+externalTrack.url);
    await mediaPage.waitForFunction(()=>{
      const media=eval('audio');
      return media.readyState>=1&&Number.isFinite(media.duration)&&media.duration>0&&!media.error;
    },null,{timeout:45000});
    const externalMetadata=await mediaPage.evaluate(()=>({
      source:eval('audio').currentSrc,
      duration:eval('audio').duration,
      readyState:eval('audio').readyState
    }));
    assert(externalMetadata.source.includes('/Laguku-Musik/musik/'),
      'The MP3 player must resolve the external Laguku-Musik repository path.');
    assert(externalMetadata.duration>0&&externalMetadata.readyState>=1,
      'The external Laguku-Musik MP3 must expose native metadata.');

    // Load and play an actual MP3 from the WAVERA repository.
    await mediaPage.evaluate(id=>play(id),'bank:'+fiveTrack.url);
    await mediaPage.waitForFunction(()=>{
      const media=eval('audio');
      return media.readyState>=1&&Number.isFinite(media.duration)&&media.duration>0&&!media.error;
    },null,{timeout:45000});
    const fiveMetadata=await mediaPage.evaluate(()=>{
      const media=eval('audio');
      return {source:media.currentSrc,duration:media.duration,readyState:media.readyState};
    });
    assert(fiveMetadata.source.includes('musik/Arctic%20Monkeys%20-%20505.mp3')
      ||fiveMetadata.source.includes('musik/Arctic Monkeys - 505.mp3'),
      'The MP3 player must load the real 505 audio file.');
    assert(fiveMetadata.duration>0&&fiveMetadata.readyState>=1,'The real 505 MP3 must expose native metadata.');

    const savedAudioPosition=await mediaPage.evaluate(async()=>{
      const media=eval('audio');
      await media.play();
      const seeked=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('Timed out seeking the MP3')),15000);
        media.addEventListener('seeked',()=>{clearTimeout(timeout);resolve()},{once:true});
      });
      media.currentTime=35;
      await seeked;
      media.pause();
      return JSON.parse(localStorage.getItem('terakhir')||'null');
    });
    assert.equal(savedAudioPosition?.id,'bank:'+fiveTrack.url,'MP3 playback must persist the active song.');
    assert(Math.abs(savedAudioPosition.t-35)<1,'MP3 playback must persist its actual playback position.');

    // A hard reload must restore the saved MP3 position, not restart from zero.
    await mediaPage.reload({waitUntil:'domcontentloaded'});
    await mediaPage.waitForFunction(()=>{
      const media=eval('audio');
      return media.readyState>=1&&Number.isFinite(media.duration)&&media.duration>0;
    },null,{timeout:45000});
    const restoredAudioPosition=await mediaPage.evaluate(()=>({
      id:eval('cur'),
      time:eval('audio').currentTime,
      saved:JSON.parse(localStorage.getItem('terakhir')||'null')?.t
    }));
    assert.equal(restoredAudioPosition.id,'bank:'+fiveTrack.url);
    assert(Math.abs(restoredAudioPosition.time-35)<2,
      'WAVERA must resume the MP3 near its saved position after reopening.');

    // Load Sesi Potret and confirm repository LRC timestamps actually control seeking.
    await mediaPage.evaluate(id=>play(id),'bank:'+sesiTrack.url);
    await mediaPage.waitForFunction(()=>{
      const media=eval('audio');
      return media.readyState>=1&&Number.isFinite(media.duration)&&media.duration>0;
    },null,{timeout:45000});
    await mediaPage.evaluate(()=>eval('bukaPemutar')());
    await mediaPage.waitForFunction(()=>document.querySelector('footer')?.classList.contains('penuh'));
    await mediaPage.locator('#tbLirik').click();
    await mediaPage.waitForFunction(()=>document.querySelectorAll('#panel p').length>=20,null,{timeout:15000});
    const lyricSeek=await mediaPage.evaluate(async()=>{
      const media=eval('audio');
      const target=41;
      const seeked=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('Timed out seeking the lyric sample')),15000);
        media.addEventListener('seeked',()=>{clearTimeout(timeout);resolve()},{once:true});
      });
      media.currentTime=target;
      await seeked;
      await new Promise(resolve=>setTimeout(resolve,250));
      const active=document.querySelector('#panel p.kini')?.textContent||'';
      const second=[...document.querySelectorAll('#panel p')].find(line=>line.textContent.includes('Maaf tak bisa pulang'));
      const lineSeeked=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('Timed out seeking from the lyric line')),10000);
        media.addEventListener('seeked',()=>{clearTimeout(timeout);resolve()},{once:true});
      });
      second?.click();
      await lineSeeked;
      return {active,afterClick:media.currentTime,secondLine:second?.textContent||''};
    });
    assert(lyricSeek.active.includes('Tahun lalu berjuta alasanku'),
      'The timestamped Sesi Potret lyrics must highlight the line active at 41 seconds.');
    assert(lyricSeek.secondLine.includes('Maaf tak bisa pulang'),
      'The next timestamped Sesi Potret lyric line must be present.');
    assert(Math.abs(lyricSeek.afterClick-46.21)<1,
      'Clicking a synchronized lyric line must seek the MP3 to its timestamp.');

    // Create a playlist, add a second song, then remove it again.
    await mediaPage.evaluate(()=>{
      document.querySelector('footer')?.classList.remove('penuh','lirik','antrean');
      buka('playlist');
    });
    await mediaPage.waitForFunction(()=>document.querySelector('#judulTab')?.textContent==='Playlist');
    const playlistName='WAVERA QA '+Date.now();
    await mediaPage.evaluate(id=>buatPlaylist([id]),'bank:'+fiveTrack.url);
    await mediaPage.locator('#menu input[aria-label="Nama playlist"]').fill(playlistName);
    await mediaPage.locator('#menu button').filter({hasText:'Buat'}).click();
    await mediaPage.waitForFunction(name=>document.querySelector('#judulTab')?.textContent===name,playlistName);
    const initialPlaylist=await mediaPage.evaluate(()=>({
      count:current()?.ids.length||0,
      has505:current()?.ids.includes('bank:'+bankSongs.find(s=>s.title==='505'&&s.artist==='Arctic Monkeys')?.url)
    }));
    assert.equal(initialPlaylist.count,1,'A new playlist must retain its initial song.');
    assert.equal(initialPlaylist.has505,true,'A new playlist must retain the selected 505 track.');

    await mediaPage.evaluate(()=>pilihLagu(current()));
    await mediaPage.locator('#menu input[placeholder="Cari lagu atau artis"]').fill('Yellow');
    const yellowRow=mediaPage.locator('#menu .pilih').filter({hasText:'Yellow'}).filter({hasText:'Coldplay'});
    await yellowRow.locator('button').click();
    await mediaPage.waitForFunction(url=>current()?.ids.includes('bank:'+url),yellowTrack.url);
    await yellowRow.locator('button').click();
    await mediaPage.waitForFunction(url=>!current()?.ids.includes('bank:'+url),yellowTrack.url);
    const playlistAfterToggle=await mediaPage.evaluate(()=>current()?.ids.length||0);
    assert.equal(playlistAfterToggle,1,'Playlist add/remove controls must persist changes.');
    await mediaPage.locator('#menu button').filter({hasText:'Selesai'}).click();

    // MP3 favorites remain functional in the music library.
    const favoriteResult=await mediaPage.evaluate(id=>{
      suka(id);
      const added=JSON.parse(localStorage.getItem('favorit')||'[]').includes(id);
      suka(id);
      const removed=!JSON.parse(localStorage.getItem('favorit')||'[]').includes(id);
      return {added,removed};
    },'bank:'+fiveTrack.url);
    assert.deepEqual(favoriteResult,{added:true,removed:true},
      'MP3 favorites must be addable and removable from the shared music player.');

    assert.deepEqual(mediaPageErrors,[],
      'MP3/LRC/playlist integration raised browser errors: '+mediaPageErrors.join(' | '));
    console.log('WAVERA MP3 resume, synchronized lyrics, playlist CRUD and favorite integration passed.');
  }finally{
    await mediaContext.close();
  }

  // End-to-end test against the deployed Cloudflare Worker and two real Drive MP4 files.
  const liveContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce'
  });
  const livePage = await liveContext.newPage();
  const liveErrors = [];
  livePage.on('pageerror', error => liveErrors.push(error.message));
  await livePage.goto(site + '?cutube-live-stream=' + Date.now(), {
    waitUntil: 'domcontentloaded',
    timeout: 60000
  });
  await livePage.waitForFunction(() => typeof window.cuTubeSetVideos === 'function', null, {timeout:15000});
  await livePage.locator('nav button[data-tab="cutube"]').click();
  await livePage.waitForFunction(() => document.body.classList.contains('cu-active'));
  const realSongs = {
    first: {
      id: '1o4BIeSGPwQIhA_nOEHZUqqWPPQu9Qts4',
      title: '505',
      artist: 'Arctic Monkeys',
      gdrive_id: '1o4BIeSGPwQIhA_nOEHZUqqWPPQu9Qts4',
      youtube_id: 'CKI8iQTgZKU',
      video_duration: 252
    },
    second: {
      id: '1rz-P8yqimrtkVmxu5axyvCvPqSE2fgJs',
      title: 'A Sky Full of Stars',
      artist: 'Coldplay',
      gdrive_id: '1rz-P8yqimrtkVmxu5axyvCvPqSE2fgJs',
      youtube_id: 'VPRjCeoBqrI',
      video_duration: 254
    }
  };
  await livePage.evaluate(({first,second}) => {
    window.cuTubeSetVideos([second,first]);
    window.openCuTubeVideo(first);
  }, realSongs);
  await livePage.locator('#cutubeRoot video').waitFor({state:'attached'});
  await livePage.waitForFunction(() => {
    const media=document.querySelector('#cutubeRoot video');
    return media && media.readyState>=1 && Number.isFinite(media.duration) && media.duration>0;
  }, null, {timeout:45000});
  const liveMetadata=await livePage.locator('#cutubeRoot video').evaluate(media => ({
    duration:media.duration,
    source:media.currentSrc,
    readyState:media.readyState
  }));
  assert(liveMetadata.source.includes('/video?id=1o4BIeSGPwQIhA_nOEHZUqqWPPQu9Qts4'), 'Live player must request the real 505 MP4 from Cloudflare');
  assert(liveMetadata.duration>0, 'Native video metadata must be available through the Worker');

  await livePage.locator('#cutubeRoot video').evaluate(async media => {
    media.pause();
    media.playbackRate=16;
    const seeked=new Promise((resolve,reject) => {
      const timeout=setTimeout(()=>reject(new Error('Timed out seeking near the end of the real MP4')),30000);
      media.addEventListener('seeked',()=>{clearTimeout(timeout);resolve()}, {once:true});
    });
    media.currentTime=Math.max(0,media.duration-1.5);
    await seeked;
    await media.play();
  });
  await livePage.waitForFunction(
    () => document.querySelector('#cutubeRoot .cu-video-heading h1')?.textContent==='A Sky Full of Stars',
    null,
    {timeout:45000}
  );
  await livePage.waitForFunction(() => {
    const media=document.querySelector('#cutubeRoot video');
    return media && media.readyState>=1 && Number.isFinite(media.duration) && media.duration>0;
  }, null, {timeout:45000});
  const nextMetadata=await livePage.locator('#cutubeRoot video').evaluate(media => ({
    source:media.currentSrc,
    duration:media.duration
  }));
  assert(nextMetadata.source.includes('/video?id=1rz-P8yqimrtkVmxu5axyvCvPqSE2fgJs'), 'The ended event must open the next real Drive video');
  assert(nextMetadata.duration>0, 'The next real MP4 must also expose native metadata');
  assert.deepEqual(liveErrors, [], 'Live CuTube integration raised browser errors: ' + liveErrors.join(' | '));
  await liveContext.close();
} finally {
  await browser.close();
}

console.log('WAVERA post-deploy browser smoke tests passed.');
console.log(JSON.stringify(report, null, 2));
