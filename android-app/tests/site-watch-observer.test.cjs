const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/site-watch-observer.js'), 'utf8').replace('__ADSE_GENERATION__', 'a'.repeat(32));
class Video {
  constructor() { this.currentTime = 0; this.playbackRate = 1; this.paused = true; this.volume = .3; this.muted = true; this.readyState = 2; this.duration = 7200; this.seekable = { length: 1 }; this.isConnected = true; this.listeners = new Map(); this.style = { display: 'block', visibility: 'visible', opacity: '1' }; }
  get src() { throw new Error('The adapter must never inspect a media URL'); }
  getBoundingClientRect() { return { width: 640, height: 360 }; }
  addEventListener(type, callback) { this.listeners.set(type, callback); }
  removeEventListener(type) { this.listeners.delete(type); }
  emit(type) { this.listeners.get(type)?.({ type }); }
  pause() { this.paused = true; }
  play() { this.paused = false; return this.playResult ?? Promise.resolve(); }
}
function setup({ videos = [new Video()], origin = 'https://www.hdfilmcehennemi.mobi', container = true } = {}) {
  const messages = [], timers = [], windowEvents = new Map(); let clock = 0, random = 0, observer;
  const bridge = { postMessage: (text) => messages.push(JSON.parse(text)) };
  const node = { querySelectorAll: () => videos };
  const window = { adseSitePlayer: bridge, addEventListener: (type, callback) => windowEvents.set(type, callback) };
  vm.runInNewContext(source, {
    window, location: { origin }, HTMLVideoElement: Video,
    document: { getElementById: (id) => id === 'videoplayer' && container ? node : null, addEventListener() {} },
    MutationObserver: class { constructor(callback) { observer = callback; } observe() {} },
    getComputedStyle: (video) => video.style, performance: { now: () => clock },
    crypto: { getRandomValues: (array) => { array.fill(++random); return array; } },
    setTimeout: (callback) => { timers.push(callback); return timers.length; },
  });
  return {
    messages, videos, bridge,
    advance: (milliseconds) => { clock += milliseconds; },
    mutate() { observer?.(); while (timers.length) timers.shift()(); },
    gesture() { windowEvents.get('pointerdown')?.(); },
    command(command, value, extra = {}) {
      const ready = messages.filter((message) => message.type === 'ready').at(-1);
      bridge.onmessage?.({ data: JSON.stringify({ generation: 'a'.repeat(32), document: ready?.document, serial: 1, command, ...(value === undefined ? {} : { value }), ...extra }) });
    },
  };
}
test('DOM churn and media progress never synthesize local playback controls', () => {
  const h = setup(); assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
  h.advance(10000); h.mutate(); h.mutate(); h.videos[0].emit('progress');
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
  h.videos[0].paused = false; h.videos[0].emit('play');
  assert.equal(h.messages.at(-1).type, 'state'); assert.equal(h.messages.at(-1).playing, true);
});
test('buffered delayed command completions do not echo; local controls still publish', () => {
  const h = setup(); const video = h.videos[0];
  h.command('rate', 1.5); h.command('seek', 100); h.command('play');
  h.advance(10000); video.currentTime = 105;
  video.emit('seeked'); video.emit('play'); video.emit('ratechange');
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
  assert.equal(video.volume, .3); assert.equal(video.muted, true);
  h.gesture(); video.pause(); video.emit('pause');
  assert.equal(h.messages.at(-1).type, 'state'); assert.equal(h.messages.at(-1).playing, false);
});
test('replacement changes the player capability and ignores stale play rejection', async () => {
  const old = new Video(); let reject;
  old.playResult = new Promise((_resolve, failure) => { reject = failure; });
  const h = setup({ videos: [old] }); const previous = h.messages[0].document;
  h.command('play'); old.isConnected = false;
  const replacement = new Video(); h.videos.splice(0, 1, replacement); h.mutate();
  assert.notEqual(h.messages.at(-1).document, previous);
  reject(new Error('old request')); await Promise.resolve(); await Promise.resolve();
  assert.equal(h.messages.some((message) => message.type === 'blocked'), false);
  h.command('seek', 20, { document: previous }); assert.equal(replacement.currentTime, 0);
});
test('only one visible video in the known player is supported; no banner/origin fallback', () => {
  const ambiguous = setup({ videos: [new Video(), new Video()] });
  assert.deepEqual(ambiguous.messages.map((message) => message.type), ['ambiguous']);
  const hidden = new Video(); hidden.style.visibility = 'hidden';
  assert.equal(setup({ videos: [hidden, new Video()] }).messages[0].type, 'ready');
  assert.equal(setup({ container: false }).messages.length, 0);
  assert.equal(setup({ origin: 'https://www.hdfilmcehennemi.nl' }).messages.length, 0);
});
test('readiness requires seekable metadata and command protocol rejects extra capabilities', () => {
  const video = new Video(); video.seekable.length = 0;
  const h = setup({ videos: [video] }); assert.equal(h.messages.length, 0);
  video.seekable.length = 1; video.emit('canplay'); assert.equal(h.messages[0].type, 'ready');
  h.command('seek', 90, { generation: 'b'.repeat(32) }); assert.equal(video.currentTime, 0);
  h.command('seek', 90, { url: 'https://example.test/' }); assert.equal(video.currentTime, 0);
  h.command('seek', Infinity); assert.equal(video.currentTime, 0);
  h.command('rate', 4); assert.equal(video.playbackRate, 1);
  h.command('fullscreen'); h.command('volume', 1);
  assert.equal(video.volume, .3); assert.equal(video.muted, true);
});
