import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = file => fs.readFileSync(file, 'utf8');
const exists = file => fs.existsSync(path.resolve(file));

const html = read('index.html');
const manifest = JSON.parse(read('manifest.json'));
const bank = JSON.parse(read('bank.json'));
const sw = read('sw.js');
const app = read('app.js');
assert(app.includes('let lama=navigator.serviceWorker.controller, updateTertunda=false') && app.includes('Date.now()-terakhirInteraksi>=8000') && app.includes("['pause','ended'].forEach(event=>audio.addEventListener(event,cobaTerapkan))") && !app.includes('Reload to use the update.'), 'Web updates must apply automatically without interrupting active media or user input');
const player = read('tampilan.js');
const jelajah = read('jelajah.js');
const motion = read('wavera-motion.css');
const theme = read('wavera.css');
const cutube = read('cutube.js');
const videoCatalog = JSON.parse(read('video.json'));
const backfill = read('video_lama.py');
assert(Array.isArray(videoCatalog), 'CuTube video catalog must be an array');
assert(videoCatalog.every(v => v && v.youtube_id && v.gdrive_id), 'Every published CuTube video must have YouTube and Google Drive IDs');
const videoPairs = videoCatalog.map(v => (v.artist || '').trim().toLowerCase() + '|' + (v.title || '').trim().toLowerCase());
assert.equal(new Set(videoPairs).size, videoPairs.length, 'CuTube catalog must not contain duplicate artist/title pairs');
assert(cutube.includes('Videos in your library') && cutube.includes('Results from your library'), 'Mobile CuTube search must show useful content before a query is typed');
assert(cutube.includes('cu-player-loading') && cutube.includes('cu-player-spinner') && cutube.includes('cu-player-retry') && cutube.includes('22000'), 'CuTube player must provide spinner-only loading and retry states');
assert(backfill.includes('continuedl') && backfill.includes('upload_pending') && backfill.includes('needs_review'), 'Legacy video backfill must resume downloads, preserve upload-pending files, and report uncertain search matches');
assert(backfill.includes('def opsi_youtube_403()') && backfill.includes('"player_client": ["mweb"]') && backfill.includes('versi_po_token_provider'), 'HTTP 403 recovery must use the mweb PO Token provider and report its version');
assert(cutube.includes("video.addEventListener('dblclick'") && cutube.includes("video.addEventListener('pointerup'") && cutube.includes('function seekByGesture(delta)'), 'CuTube must support mouse double-click and mobile double-tap seek gestures');
assert(cutube.includes('navigator.maxTouchPoints>0)return'), 'Touch devices must ignore synthetic dblclick events to avoid seeking twice');
assert(read('cutube.css').includes('.cu-seek-flash-left') && read('cutube.css').includes('.cu-seek-flash-right') && read('cutube.css').includes('pointer-events:none'), 'Double-tap seek feedback must be visible without blocking native video controls');
assert(!backfill.includes('for sisa in FOLDER.iterdir()') && !backfill.includes('BATAS_GAGAL'), 'Legacy video backfill must never clear all temporary files or stop after consecutive per-track failures');

assert.equal(manifest.name, 'WAVERA', 'PWA name should match the app identity');
assert.equal(manifest.short_name, 'WAVERA');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert.equal(manifest.theme_color, '#080B16');
assert.equal(manifest.background_color, '#080B16');

const viewport = html.match(/<meta\s+name=["']viewport["']\s+content=["']([^"']+)["']/i)?.[1] || '';
assert(viewport.includes('width=device-width') && viewport.includes('initial-scale=1'), 'Responsive viewport metadata is missing');
assert(!/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\D|$)/i.test(viewport), 'User zoom must remain available');

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
assert.deepEqual(duplicates, [], 'Static HTML contains duplicate IDs');

const requiredIds = [
  'judulTab', 'lagu', 'cutubeRoot', 'besar', 'kini', 'artis',
  'play', 'prev', 'next', 'acak', 'ulang', 'geser',
  'tbLirik', 'tbAntre', 'antrean', 'daftarAntre', 'panel', 'pesan'
];
for (const id of requiredIds) assert(ids.includes(id), 'Missing required UI element: #' + id);

const localRefs = [...html.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)]
  .map(match => match[1])
  .filter(ref => !/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(ref))
  .map(ref => decodeURIComponent(ref.split(/[?#]/)[0].replace(/^\.\//, '')));
for (const ref of localRefs) {
  if (ref) assert(exists(ref), 'HTML references a missing local asset: ' + ref);
}

const jsOrder = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1].split(/[?#]/)[0]);
assert.deepEqual(
  jsOrder,
  ['native.js', 'app.js', 'animasi.js', 'tampilan.js', 'playlist.js', 'jelajah.js', 'cutube.js', 'akun.js', 'bareng.js', 'sambung.js'],
  'Application script load order changed unexpectedly'
);

const cacheMatch = sw.match(/const C=['"]([^'"]+)['"][\s\S]*?\bF=\[([\s\S]*?)\];/);
assert(cacheMatch, 'Cannot parse service-worker cache version and precache list');
const cacheVersion = cacheMatch[1];
assert(/^wavera-v\d+$/.test(cacheVersion), 'Unexpected service-worker cache key: ' + cacheVersion);
const precache = [...cacheMatch[2].matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]);
const precachePaths = precache.map(file => file.split(/[?#]/)[0]);
const appScriptVersion = html.match(/<script\b[^>]*\bsrc=["']app\.js\?v=(\d+)["']/i)?.[1] || '';
assert(appScriptVersion, 'The application script must use an explicit cache-busting version');
assert.equal(appScriptVersion, cacheVersion.match(/(\d+)$/)?.[1], 'Application script and service-worker cache versions must match');
assert(precache.includes('app.js?v=' + appScriptVersion), 'Versioned application script is missing from the PWA precache');
const cutubeScriptVersion = html.match(/<script[^>]*cutube[.]js[?]v=([0-9]+)/i)?.[1] || '';
assert(cutubeScriptVersion, 'CuTube script must use an explicit cache-busting version');
assert(precache.includes('cutube.js?v=' + cutubeScriptVersion), 'Versioned CuTube script is missing from the PWA precache');
const nativeScriptVersion = html.match(/<script\b[^>]*\bsrc=["']native\.js\?v=(\d+)["']/i)?.[1] || '';
assert(nativeScriptVersion && precache.includes('native.js?v=' + nativeScriptVersion), 'Versioned native adapter is missing from the PWA precache');
const edgeStylesheetVersion = html.match(/href=["']native-edge\.css\?v=(\d+)["']/i)?.[1] || '';
assert(edgeStylesheetVersion && precache.includes('native-edge.css?v=' + edgeStylesheetVersion), 'Versioned Android edge-to-edge stylesheet is missing from the PWA precache');
assert(cutube.includes('const thumbnailSources=video=>') && cutube.includes('https://i.ytimg.com/vi/'), 'CuTube must use YouTube thumbnails as its primary image source');
assert(cutube.includes('driveThumbnail(video.gdrive_id)') && cutube.includes('const setThumbnail='), 'CuTube must retain Google Drive thumbnail fallback handling');
assert(cutube.includes('setThumbnail(featureImage,featuredSong') && cutube.includes('setThumbnail(img,song') && cutube.includes('setThumbnail(image,item)'), 'All CuTube thumbnail surfaces must use the fallback loader');
assert(app.includes("const BATAS_DURASI_AUDIO={'musik/eńau & Ari Lesmana - Sesi Potret.mp3':266}"), 'Sesi Potret playback cutoff must remain at 4:26');
assert(app.includes('audio.currentTime>=d-.03') && app.includes('setelahLaguSelesai(true)'), 'Sesi Potret playback cutoff handler is missing');
assert(precachePaths.includes('index.html') && precachePaths.includes('manifest.json') && precachePaths.includes('bank.json'), 'Core PWA documents are missing from precache');
for (const file of precache.filter(file => file !== './')) {
  assert(exists(file.split(/[?#]/)[0]), 'Service worker precaches a missing file: ' + file);
}
for (const file of [
  'app.js', 'animasi.js', 'tampilan.js', 'playlist.js', 'jelajah.js', 'cutube.js',
  'tampilan.css', 'playlist.css', 'jelajah.css', 'cutube.css', 'wavera.css',
  'wavera-motion.css', 'native-edge.css', 'native.js', 'manifest.json', 'bank.json', 'icon-192.png', 'icon-512.png'
]) assert(precachePaths.includes(file), 'Required runtime asset is not precached: ' + file);

for (const icon of manifest.icons || []) {
  assert(exists(icon.src), 'Manifest icon is missing: ' + icon.src);
  const image = fs.readFileSync(icon.src);
  assert(image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'Invalid PNG icon: ' + icon.src);
  const width = image.readUInt32BE(16);
  const height = image.readUInt32BE(20);
  assert.equal(width, Number(icon.sizes.split('x')[0]), 'Unexpected icon width: ' + icon.src);
  assert.equal(height, Number(icon.sizes.split('x')[1]), 'Unexpected icon height: ' + icon.src);
}

const lyricFiles = [
  'lirik/Aisha Retno - WHUT (Lyrics).txt',
  'lirik/SIENNA SPIRO - Creep (Apple Music Sessions).txt',
  'lirik/Tom Rosenthal - Home (Cover).txt',
  'lirik/Tom Rosenthal - Lights Are On.txt'
];
for (const file of lyricFiles) {
  assert(exists(file), 'Required repository lyric file is missing: ' + file);
  assert(read(file).trim().length > 0, 'Repository lyric file is empty: ' + file);
}
const whut = read('lirik/Aisha Retno - WHUT (Lyrics).txt');
assert((whut.match(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g) || []).length > 0, 'WHUT should retain its existing synchronized LRC timestamps');
const lights = read('lirik/Tom Rosenthal - Lights Are On.txt');
const lightsLines = [...lights.matchAll(/^\[(\d{2}):(\d{2}\.\d{2})\]\s+(.+)$/gm)];
assert.equal(lightsLines.length, 20, 'Lights Are On should contain all 20 user-synchronized lyric lines');
const lightsTimes = lightsLines.map(match => Number(match[1]) * 60 + Number(match[2]));
assert(lightsTimes.every((time, index) => index === 0 || time > lightsTimes[index - 1]), 'Lights Are On timestamps must be strictly increasing');
assert.equal(lightsLines[0][1] + ':' + lightsLines[0][2], '00:25.53', 'Lights Are On first timestamp changed');
assert.equal(lightsLines.at(-1)[1] + ':' + lightsLines.at(-1)[2], '03:09.42', 'Lights Are On last timestamp changed');
assert(app.includes('Tom Rosenthal - Home (Cover).txt'), 'Home repository lyric filename mapping is missing');
assert(app.includes("source:'repo'"), 'Repository lyrics must be marked as the primary lyric source');
const repoCheck = app.indexOf('const lokal=await lirikRepo(s);');
const manualCheck = app.indexOf("if(ada?.source==='manual')return ada;", repoCheck);
assert(repoCheck >= 0 && manualCheck > repoCheck, 'Repository lyrics must override previously cached manual/automatic results');
assert(!app.includes("btn('Versi lain'"), 'Lyric alternate-version control must be removed');
assert(!app.includes("btn('Lirik −0,5 dtk'") && !app.includes("btn('+0,5 dtk'"), 'Manual lyric offset controls must be removed');
assert(!app.includes("btn('Samakan'") && !app.includes('samakan=false'), 'Lyric sync control and its interactive mode must be removed');
assert(app.includes("source:'manual'"), 'User-edited lyrics must be distinguished from automatic lyric results');
assert(app.includes("source:ke===undefined?'lrclib':'lrclib-alternate'"), 'Automatic lyric results must not be mislabelled as manual');
const lyricLoaderStart = app.indexOf('async function ambilLirik(s,ke){');
const lyricSearchStart = app.indexOf("https://lrclib.net/api/search?", lyricLoaderStart);
const repoLoaderStart = app.indexOf('const lokal=await lirikRepo(s);', lyricLoaderStart);
assert(lyricLoaderStart >= 0 && repoLoaderStart > lyricLoaderStart && lyricSearchStart > repoLoaderStart, 'Repository lyric lookup must happen before LRCLIB search');
const syncTool = read('sinkron.html');
assert(syncTool.includes('Tom Rosenthal - Home (Cover).txt'), 'The lyric timing tool must load the existing Home repository file');
assert(Array.isArray(bank) && bank.length > 0, 'Song bank should be a non-empty array');
const songUrls = new Set();
for (const [index, song] of bank.entries()) {
  assert(typeof song.title === 'string' && song.title.trim(), 'Song ' + index + ' has no title');
  assert(typeof song.url === 'string' && song.url.trim(), 'Song ' + index + ' has no audio URL');
  assert(!songUrls.has(song.url), 'Duplicate song URL: ' + song.url);
  songUrls.add(song.url);
}

const cssFiles = [
  'tampilan.css', 'playlist.css', 'jelajah.css',
  'cutube.css', 'wavera.css', 'wavera-motion.css', 'native-edge.css'
];
for (const file of cssFiles) {
  const css = read(file);
  assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length, 'Unbalanced CSS blocks: ' + file);
}
for (const file of ['tampilan.css', 'cutube.css', 'wavera-motion.css']) {
  assert(read(file).includes('prefers-reduced-motion'), 'Reduced-motion support missing: ' + file);
}

assert(app.includes("audio.addEventListener('play'") && app.includes("audio.addEventListener('pause'"), 'Audio play/pause lifecycle handlers are missing');
assert(app.includes("audio.onended") && app.includes("audio.ontimeupdate"), 'Playback progress/end handlers are missing');
assert(app.includes('posisiUlang=Math.max(0,Number(x.t)||0)'), 'MP3 resume must restore the saved playback position before metadata is loaded');
assert(app.includes("setActionHandler('nexttrack'") && app.includes("setActionHandler('previoustrack'"), 'Media Session track handlers are missing');
assert(player.includes('function statusPutar(status)') && player.includes("audio.addEventListener('waiting'") && player.includes("audio.addEventListener('playing'"), 'Accessible playback status synchronization is missing');
assert(motion.includes('--wv-playback-state:buffering-v1') && motion.includes('@keyframes wv-playback-spin'), 'Buffering feedback is missing');
assert(cutube.includes('A space for your music videos.') && !cutube.includes('CuTube sudah siap') && !cutube.includes('cu-add-guide'), 'CuTube empty state should contain only its concise title');
assert(cutube.includes('Videos in your library') && cutube.includes('Results from your library'), 'Mobile CuTube search should not open to a blank state');
assert(cutube.includes('cu-player-loading') && cutube.includes('cu-player-spinner') && cutube.includes('loading.append(spinner,retry)'), 'CuTube must use a spinner-only loading overlay');
assert(cutube.includes('STREAM_WORKER') && cutube.includes("video.addEventListener('ended'") && cutube.includes("video.addEventListener('waiting'") && cutube.includes('openVideo(nextSong,null,true)'), 'CuTube must use native media events for buffering and silent automatic next playback');
assert(!/cu-autonext|autoNextCountdown|Batalkan/.test(cutube), 'Automatic next must not expose a countdown or visible panel');
assert(!/cu-open-drive|cu-fullscreen|Buka di Drive|Fullscreen Landscape/.test(cutube), 'CuTube must not add duplicate Drive or fullscreen controls');
assert(!/cu-autonext|cu-open-drive|cu-fullscreen|cu-player-tools/.test(read('cutube.css')), 'Removed CuTube controls must not retain styling hooks');
assert(!cutube.includes('drivePreview') && !cutube.includes('iframe'), 'CuTube must use the native HTML5 video player instead of the Drive iframe');
assert(cutube.includes('Safari/iOS needs the media element attached before its source is assigned') && cutube.indexOf('host.append(page);') < cutube.lastIndexOf('video.src=streamUrl;'), 'CuTube must attach the video element before assigning the MP4 source for iOS Safari');
assert(!/Timer lirik|cu-lyric|bank\.json|lirik\//.test(cutube), 'CuTube must stay video only, without lyrics');
assert(cutube.includes("HISTORY_KEY='wavera-cutube-history-v1'") && cutube.includes('function readVideoHistory(videos)') && cutube.includes("text('h2','','Continue watching')"), 'CuTube watch history should persist and render conditionally');
assert(cutube.includes("FAVORITES_KEY='wavera-cutube-favorites-v1'") && cutube.includes("LATER_KEY='wavera-cutube-watch-later-v1'") && cutube.includes("QUEUE_KEY='wavera-cutube-queue-v1'"), 'CuTube private library storage keys are missing');
assert(cutube.includes('function readContinueWatching(videos)') && cutube.includes('function saveVideoProgress(song,media,complete=false,force=false)') && cutube.includes('video.addEventListener(\'timeupdate\''), 'CuTube must persist actual watch position and progress');
assert(cutube.includes('pendingResume') && cutube.includes('function applyResume()') && cutube.includes('video.currentTime=target'), 'Continue Watching must resume at the saved position');
assert(cutube.includes('function toggleStoredSong(key,song)') && cutube.includes('function addToQueue(song)') && cutube.includes('function moveQueue(songOrId,delta)'), 'CuTube favorites, Watch Later and editable queue actions are missing');
assert(cutube.includes("shortcut('home','All videos'") && cutube.includes("shortcut('history','History'") && cutube.includes("shortcut('favorites','Favorites'") && cutube.includes("shortcut('later','Watch later'") && cutube.includes("shortcut('queue','Queue'"), 'CuTube personal library navigation is incomplete');
assert(cutube.includes("addEventListener('pagehide'") && cutube.includes("document.visibilityState==='hidden'"), 'CuTube must flush playback progress when the page is closed or backgrounded');
assert(cutube.includes('const queueAhead=readQueue(videos)') && cutube.includes('openVideo(nextSong,null,true)'), 'CuTube auto-next must prioritize the personal queue');
assert(cutube.includes('const featuredSong=videos[0]') && cutube.includes('cu-featured-media'), 'CuTube Discovery should automatically select a static featured video');
assert(cssFiles.includes('cutube.css') && read('cutube.css').includes('body.cu-active nav{') && read('cutube.css').includes('flex-direction:row!important') && read('cutube.css').includes('left:10px!important') && read('cutube.css').includes('right:10px!important') && read('cutube.css').includes('bottom:env(safe-area-inset-bottom)!important'), 'CuTube must override WAVERA desktop sidebar rules and keep a bottom tab bar');
assert(!read('cutube.css').includes('width:68px'), 'CuTube must not replace bottom tabs with a desktop sidebar');
assert(!read('cutube.css').includes('cu-wave-art') && !read('cutube.css').includes('cu-wave-bars'), 'Empty CuTube should not render decorative wave elements');
assert(/data-tab="cutube"[^>]*aria-label="CuTube"/.test(html) && theme.includes('nav .nav-label{display:none!important}'), 'Icon-only navigation must retain accessible tab names');
assert(read('cutube.css').includes('nav [data-tab=cutube] .ikon-cutube::before'), 'CuTube navigation must use its video outline icon');
assert(sw.includes("caches.match('index.html')"), 'Offline navigation fallback is missing');
assert(app.includes('function buka(v){') && app.includes('view=v;') && app.includes('render();'), 'Tab navigation must render the selected tab directly');
assert(!app.includes('document.startViewTransition(') && !app.includes('animasiMasukHalaman('), 'Tab navigation must not trigger page transitions or entrance animations');
assert(app.includes('window.waveraTabSwitch=true;') && app.includes('finally{window.waveraTabSwitch=false;}'), 'Tab rendering must expose and reset its instant-navigation state');
assert(jelajah.includes('if(!window.waveraTabSwitch)hasil.animate('), 'Search-result mode animations must be skipped during tab navigation');
assert(app.includes("fokus.blur()"), 'Navigation should dismiss the focused mobile search keyboard');
assert(app.includes("v.t.split('\\n').forEach(baru)"), 'Plain lyric gaps should remain empty');
assert(app.includes('out.push({w:+m[1]*60+ +m[2],isi})'), 'Timestamped lyric gaps should remain empty rather than receiving a placeholder');
assert(!app.includes("'♪'"), 'Lyric renderer should not inject musical-note placeholders');
assert(app.includes("'Lyrics available '+tersedia"), 'Lyrics status should distinguish available text from timestamped lyrics');
assert(theme.includes('.cu-search input{font-size:16px!important}'), 'CuTube search input must avoid iOS focus zoom');
assert(!theme.includes('#panel p.nada'), 'Musical-note placeholder styling should not be present');

console.log('WAVERA final structural audit passed.');
console.log(JSON.stringify({
  cacheVersion,
  htmlIds: ids.length,
  localHtmlAssets: localRefs.length,
  precachedFiles: precache.length,
  manifestIcons: manifest.icons.length,
  catalogSongs: bank.length,
  cssFiles: cssFiles.length,
  responsiveZoom: 'enabled'
}, null, 2));
