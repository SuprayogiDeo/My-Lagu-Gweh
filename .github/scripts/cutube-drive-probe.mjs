import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const catalogUrl = 'https://raw.githubusercontent.com/SuprayogiDeo/My-Lagu-Gweh/main/video.json';
const catalogResponse = await fetch(catalogUrl, { cache: 'no-store' });
assert(catalogResponse.ok, 'Could not download the public CuTube catalog.');
const catalog = await catalogResponse.json();
const sample = catalog.find(item => item?.gdrive_id && Number(item.video_duration) > 0);
assert(sample, 'No valid Google Drive video found in video.json.');

const mediaUrl = 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(sample.gdrive_id);
const rangeResponse = await fetch(mediaUrl, {
  headers: { Range: 'bytes=0-1023', 'User-Agent': 'WAVERA-CuTube-Drive-Probe/1.0' },
  redirect: 'follow'
});
const rangeInfo = {
  status: rangeResponse.status,
  finalHost: new URL(rangeResponse.url).host,
  contentType: rangeResponse.headers.get('content-type'),
  contentLength: rangeResponse.headers.get('content-length'),
  contentRange: rangeResponse.headers.get('content-range'),
  acceptRanges: rangeResponse.headers.get('accept-ranges'),
  disposition: rangeResponse.headers.get('content-disposition')
};
if (rangeResponse.body) {
  const reader = rangeResponse.body.getReader();
  try { await reader.read(); } finally { await reader.cancel().catch(() => {}); }
}

const browser = await chromium.launch({
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required']
});
let mediaInfo;
try {
  const page = await browser.newPage();
  mediaInfo = await page.evaluate(async source => {
    const video = document.createElement('video');
    video.controls = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    document.body.append(video);

    const events = [];
    for (const name of ['loadstart','loadedmetadata','loadeddata','canplay','playing','waiting','seeking','seeked','ended','error','stalled']) {
      video.addEventListener(name, () => events.push(name));
    }
    const waitFor = (predicate, ms) => new Promise(resolve => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (predicate()) { clearInterval(timer); resolve(true); }
        else if (Date.now() - started > ms) { clearInterval(timer); resolve(false); }
      }, 100);
    });

    video.src = source;
    video.load();
    const metadata = await waitFor(() => video.readyState >= 1 || video.error, 60000);
    const result = {
      metadata,
      duration: Number.isFinite(video.duration) ? video.duration : null,
      readyState: video.readyState,
      networkState: video.networkState,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      seekableRanges: [...Array(video.seekable.length)].map((_,i) => ({
        start: video.seekable.start(i), end: video.seekable.end(i)
      })),
      error: video.error ? { code: video.error.code, message: video.error.message } : null,
      events
    };
    if (!metadata || video.error) return result;

    const canplay = await waitFor(() => video.readyState >= 3 || video.error, 30000);
    result.canplay = canplay;
    result.readyStateAfterCanplay = video.readyState;
    if (!canplay || video.error) {
      result.error = video.error ? {code:video.error.code,message:video.error.message} : result.error;
      return result;
    }

    try {
      await video.play();
      result.playResolved = true;
      await waitFor(() => !video.paused || video.error, 5000);
      result.playing = !video.paused;
    } catch (error) {
      result.playResolved = false;
      result.playError = String(error);
    }

    if (result.playing && Number.isFinite(video.duration) && video.duration > 3) {
      const endTarget = Math.max(0, video.duration - 1.25);
      try {
        video.currentTime = endTarget;
        result.seeked = await waitFor(() => Math.abs(video.currentTime - endTarget) < 0.8 || video.error, 20000);
        result.currentTimeAfterSeek = video.currentTime;
        if (result.seeked && !video.error) {
          video.playbackRate = 16;
          await video.play().catch(() => {});
          result.ended = await waitFor(() => events.includes('ended') || video.error, 8000) && events.includes('ended');
        }
      } catch (error) {
        result.seekError = String(error);
      }
    }
    result.events = events;
    result.error = video.error ? { code: video.error.code, message: video.error.message } : null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    return result;
  }, mediaUrl);
} finally {
  await browser.close();
}

console.log(JSON.stringify({ sample: { title: sample.title, artist: sample.artist, gdriveId: sample.gdrive_id, catalogDuration: sample.video_duration }, rangeInfo, mediaInfo }, null, 2));

assert.equal(rangeInfo.status, 206, 'Google Drive should support byte-range requests.');
assert.match(rangeInfo.contentType || '', /^video\\/mp4/i, 'Google Drive should return an MP4 response.');
assert.match(rangeInfo.disposition || '', /attachment/i, 'The current Drive endpoint should expose the attachment header that blocks direct HTML5 playback.');
console.log('Confirmed: Google Drive byte ranges work, but its download response is marked as an attachment. CuTube needs the inline streaming Worker before switching to HTML5.');
