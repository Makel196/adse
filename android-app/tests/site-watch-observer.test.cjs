const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/site-watch-observer.js'), 'utf8').replace('__ADSE_GENERATION__', 'a'.repeat(32));
class Video {
  constructor() { this.currentTime = 0; this.playbackRate = 1; this.paused = true; this.volume = .3; this.muted = true; this.readyState = 2; this.duration = 7200; this.seekable = { length: 1 }; this.isConnected = true; this.listeners = new Map(); this.style = { display: 'block', visibility: 'visible', opacity: '1' }; }
  get src() { throw new Error('The adapter must never inspect a media URL'); }
  getBoundingClientRect() { return { width: this.width ?? 640, height: this.height ?? 360 }; }
  addEventListener(type, callback) { this.listeners.set(type, callback); }
  removeEventListener(type) { this.listeners.delete(type); }
  emit(type) { this.listeners.get(type)?.({ type }); }
  pause() { this.paused = true; }
  play() { this.paused = false; return this.playResult ?? Promise.resolve(); }
}
function setup({ videos = [new Video()], origin = 'https://www.hdfilmcehennemi.mobi', container = true, resizeSupported = true } = {}) {
  const messages = [], timers = [], windowEvents = new Map(); let clock = 0, random = 0, observer, mutationOptions, sizeChanged;
  const bridge = { postMessage: (text) => messages.push(JSON.parse(text)) };
  const node = { querySelectorAll: () => videos };
  const window = { adseSitePlayer: bridge, addEventListener: (type, callback) => windowEvents.set(type, callback) };
  vm.runInNewContext(source, {
    window, location: { origin }, HTMLVideoElement: Video,
    document: { getElementById: (id) => id === 'videoplayer' && container ? node : null, addEventListener() {} },
    MutationObserver: class { constructor(callback) { observer = callback; } observe(_target, options) { mutationOptions = options; } },
    ResizeObserver: resizeSupported ? class { constructor(callback) { sizeChanged = callback; } observe() {} disconnect() {} } : undefined,
    getComputedStyle: (video) => video.style, performance: { now: () => clock },
    crypto: { getRandomValues: (array) => { array.fill(++random); return array; } },
    setTimeout: (callback) => { timers.push(callback); return timers.length; },
  });
  return {
    messages, videos, bridge,
    advance: (milliseconds) => { clock += milliseconds; },
    mutate() { observer?.(); while (timers.length) timers.shift()(); },
    attribute(name) { if (mutationOptions?.attributes && mutationOptions.attributeFilter?.includes(name)) observer?.(); while (timers.length) timers.shift()(); },
    resize() { sizeChanged?.(); while (timers.length) timers.shift()(); },
    resizeWindow() { windowEvents.get('resize')?.(); while (timers.length) timers.shift()(); },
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
  h.command('fullscreen'); h.command('volume', 2);
  assert.equal(video.volume, .3); assert.equal(video.muted, true);
});

test('a player revealed only by a CSS class becomes ready without synthesizing controls', () => {
  const video = new Video(); video.style.visibility = 'hidden';
  const h = setup({ videos: [video] }); assert.equal(h.messages.length, 0);
  video.style.visibility = 'visible'; h.attribute('class');
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
  h.attribute('class'); h.attribute('style'); h.attribute('hidden');
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
  const oldDocument = h.messages[0].document;
  video.style.display = 'none'; h.attribute('style');
  assert.equal(h.messages.at(-1).type, 'gone');
  video.style.display = 'block'; h.attribute('style');
  assert.equal(h.messages.at(-1).type, 'ready');
  assert.notEqual(h.messages.at(-1).document, oldDocument);
});

test('layout-only video growth is detected by ResizeObserver and does not echo progress', () => {
  const video = new Video(); video.width = 0;
  const h = setup({ videos: [video] }); assert.equal(h.messages.length, 0);
  video.width = 640; h.resize();
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
  h.resize(); video.emit('progress');
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
});

test('window resize detects a responsive player without ResizeObserver support', () => {
  const video = new Video(); video.height = 0;
  const h = setup({ videos: [video], resizeSupported: false }); assert.equal(h.messages.length, 0);
  video.height = 360; h.resizeWindow();
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
  h.resizeWindow();
  assert.deepEqual(h.messages.map((message) => message.type), ['ready']);
});

class InlineStyle {
  constructor(values = {}) { this.values = new Map(Object.entries(values).map(([key, value]) => [key, [String(value), '']])); }
  setProperty(name, value, priority = '') { this.values.set(name, [String(value), priority]); }
  getPropertyValue(name) { return this.values.get(name)?.[0] ?? ''; }
  getPropertyPriority(name) { return this.values.get(name)?.[1] ?? ''; }
  removeProperty(name) { this.values.delete(name); }
  get length() { return this.values.size; }
  get cssText() { return [...this.values].map(([key, [value, priority]]) => `${key}:${value}${priority ? ' !' + priority : ''}`).join(';'); }
}
function element(tag, attrs = {}, value) {
  const node = value ?? {};
  node.tagName = tag.toUpperCase(); node.style = new InlineStyle(value?.style ?? {});
  node.children = []; node.parentElement = null; node.isConnected = true;
  node.listeners ??= new Map();
  node.addEventListener ??= (name, callback) => node.listeners.set(name, callback);
  node.removeEventListener ??= name => node.listeners.delete(name);
  node.emit ??= name => node.listeners.get(name)?.({ type: name });
  const attributes = new Map(Object.entries(attrs));
  node.getAttribute = name => {
    if (node instanceof Video && ['src', 'currentSrc'].includes(name)) throw new Error('Never inspect a media address');
    return name === 'style' ? node.style.length ? node.style.cssText : attributes.get(name) ?? null : attributes.get(name) ?? null;
  };
  node.removeAttribute = name => { attributes.delete(name); };
  node.setAttribute = (name, value) => { assert.notEqual(name, 'src', 'presentation must not replace any address'); attributes.set(name, value); };
  node.getBoundingClientRect = () => ({ width: node.width ?? 640, height: node.height ?? 360 });
  node.querySelectorAll = tag => {
    const found = [];
    for (const child of node.children) {
      if (child.tagName?.toLowerCase() === tag) found.push(child);
      found.push(...child.querySelectorAll(tag));
    }
    return found;
  };
  node.appendChild = node.removeChild = node.replaceChildren = () => { throw new Error('Presentation must not move or remove DOM nodes'); };
  if (node instanceof Video) node.controls = true;
  return node;
}
function adopt(parent, child) { parent.children.push(child); child.parentElement = parent; }
function page(nodes = []) {
  const html = element('html'); const body = element('body'); const player = element('div'); adopt(html, body); adopt(body, player);
  for (const child of nodes) adopt(player, child);
  const doc = {
    documentElement: html, body,
    getElementById: name => name === 'videoplayer' ? player : null,
    querySelectorAll: selector => html.querySelectorAll(selector), addEventListener() {},
  };
  for (const node of [html, body, player, ...nodes]) node.ownerDocument = doc;
  return { doc, html, body, player };
}
function presentationSetup({ shell = false, nodes, origin } = {}) {
  const video = element('video', {}, new Video());
  const layout = page(nodes ?? [video]);
  const messages = [], timers = [], windowEvents = new Map(), mutations = [], resize = [];
  let random = 0, commandSerial = 0;
  const bridge = { postMessage: text => messages.push(JSON.parse(text)) };
  const window = { adseSitePlayer: bridge, addEventListener: (name, fn) => windowEvents.set(name, fn) }; window.top = window;
  vm.runInNewContext(source, {
    window, document: layout.doc, location: { origin: origin ?? (shell ? 'https://www.hdfilmcehennemi.nl' : 'https://www.hdfilmcehennemi.mobi') },
    HTMLVideoElement: Video, URL,
    MutationObserver: class { constructor(fn) { this.fn = fn; mutations.push(this); } observe(target) { this.target = target; } disconnect() { this.target = null; } },
    ResizeObserver: class { constructor(fn) { resize.push(fn); } observe() {} disconnect() {} },
    getComputedStyle: node => ({ display: node.style.getPropertyValue('display') || 'block', visibility: node.style.getPropertyValue('visibility') || 'visible', opacity: node.style.getPropertyValue('opacity') || '1' }),
    performance: { now: () => 5000 }, crypto: { getRandomValues: array => { array.fill(++random); return array; } },
    setTimeout: fn => { timers.push(fn); return timers.length; },
  });
  const flush = () => { let count = 0; while (timers.length) { assert.ok(++count < 10, 'presentation style mutation must not loop'); timers.shift()(); } };
  return {
    ...layout, video, messages, nodes: nodes ?? [video],
    mutate(doc = layout.doc) { for (const observer of mutations) if (observer.target === doc) observer.fn(); flush(); },
    resize() { for (const fn of resize) fn(); flush(); },
    load(frame) { frame.emit('load'); flush(); },
    start() { video.paused = false; video.emit('play'); },
    pagehide() { windowEvents.get('pagehide')?.(); },
    command(command, value, extra = {}) {
      const ready = messages.filter(message => message.type === (shell ? 'shell-ready' : 'ready')).at(-1);
      bridge.onmessage?.({ data: JSON.stringify({ generation: 'a'.repeat(32), document: ready?.document, serial: ++commandSerial, command, ...(command === 'present' ? { mode: value } : value === undefined ? {} : { value }), ...extra }) });
    },
  };
}

test('video presentation waits for real playing and restores touched styles and controls exactly', () => {
  const h = presentationSetup(); const video = h.video;
  video.setAttribute('controls', 'controls');
  h.body.style.setProperty('overflow', 'scroll', 'important'); video.style.setProperty('object-fit', 'cover', 'important');
  const parent = video.parentElement, initialBody = h.body.style.cssText, initialVideo = video.style.cssText;
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, false); assert.equal(video.controls, true);
  h.start(); const sharedCount = h.messages.filter(message => message.type === 'state').length;
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  assert.equal(video.controls, false); assert.equal(video.style.getPropertyValue('position'), 'fixed');
  assert.equal(video.parentElement, parent, 'the original video remains under its original player');
  video.style.setProperty('outline', '7px solid blue');
  h.mutate(); assert.equal(h.messages.filter(message => message.type === 'state').length, sharedCount);
  h.command('present', 'page'); assert.equal(h.messages.at(-1).focused, false);
  assert.equal(video.controls, true); assert.equal(h.body.style.cssText, initialBody);
  assert.equal(video.getAttribute('controls'), 'controls');
  video.style.removeProperty('outline'); assert.equal(video.style.cssText, initialVideo);
  assert.equal(video.style.getPropertyPriority('object-fit'), 'important');
});

test('main shell focuses only a unique known embed and leaves verification frames untouched', () => {
  const frame = element('iframe', { src: 'https://www.hdfilmcehennemi.mobi/video/embed/abc123' });
  const verification = element('iframe', { src: 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/widget' });
  verification.style.setProperty('display', 'none');
  verification.style.setProperty('transform', 'scale(.9)');
  const h = presentationSetup({ shell: true, nodes: [verification, frame] });
  assert.deepEqual(h.messages.map(message => message.type), ['shell-ready']);
  const ownParent = frame.parentElement, untouched = verification.style.cssText;
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  assert.equal(frame.parentElement, ownParent); assert.equal(verification.style.cssText, untouched);
  h.command('present', 'page'); assert.equal(frame.getAttribute('style'), null); assert.equal(verification.style.cssText, untouched);
  for (const src of ['https://hdfilmcehennemi.mobi.evil.test/video/embed/a', 'https://user@hdfilmcehennemi.mobi/video/embed/a', 'https://hdfilmcehennemi.mobi:443/video/embed/a', 'http://hdfilmcehennemi.mobi/video/embed/a', 'https://hdfilmcehennemi.mobi/raw.mp4'])
    assert.equal(presentationSetup({ shell: true, nodes: [element('iframe', { src })] }).messages.length, 0);
  const duplicate = presentationSetup({ shell: true, nodes: [frame, element('iframe', { src: 'https://hdfilmcehennemi.mobi/video/embed/another' })] });
  assert.equal(duplicate.messages.some(message => message.type === 'shell-ready'), false);
});

test('same-origin known wrappers focus their existing nested embed and restore both documents', () => {
  const innerFrame = element('iframe', { src: 'https://hdfilmcehennemi.mobi/video/embed/abc' });
  const inner = page([innerFrame]); const wrapper = element('iframe', { src: `/__hdc/c/${'a'.repeat(64)}/` });
  wrapper.contentDocument = inner.doc;
  const h = presentationSetup({ shell: true, nodes: [wrapper] });
  assert.equal(h.messages[0].type, 'shell-ready'); h.command('present', 'player');
  assert.equal(h.messages.at(-1).focused, true); assert.equal(innerFrame.style.getPropertyValue('position'), 'fixed');
  assert.equal(innerFrame.parentElement, inner.player); assert.equal(wrapper.parentElement, h.player);
  h.command('present', 'page'); assert.equal(innerFrame.getAttribute('style'), null); assert.equal(wrapper.getAttribute('style'), null);
  assert.equal(inner.body.getAttribute('style'), null); assert.equal(h.body.getAttribute('style'), null);
  const empty = element('iframe', { src: `/__hdc/c/${'b'.repeat(64)}/` }); empty.contentDocument = page().doc;
  assert.equal(presentationSetup({ shell: true, nodes: [empty] }).messages.length, 0);
});

test('inline focus excludes unrelated footer branches and exactly restores their original styles and attributes', () => {
  const h = presentationSetup(); h.start();
  const footer = element('nav', { 'aria-label': 'Site menüsü', class: 'original-navigation' });
  footer.style.setProperty('position', 'fixed'); footer.style.setProperty('bottom', '0'); footer.style.setProperty('z-index', '2147483647'); footer.style.setProperty('display', 'flex', 'important');
  adopt(h.body, footer);
  const tools = element('div', { 'data-original': 'kept' }); tools.style.setProperty('display', 'grid'); adopt(h.player, tools);
  h.player.style.setProperty('transform', 'translateY(12px)');
  const baseline = [footer.style.cssText, tools.style.cssText, h.player.style.cssText];
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  assert.equal(footer.style.getPropertyValue('display'), 'none'); assert.equal(tools.style.getPropertyValue('display'), 'none');
  assert.equal(h.video.style.getPropertyValue('height'), '100vh'); assert.equal(h.video.parentElement, h.player);
  h.command('present', 'page');
  assert.deepEqual([footer.style.cssText, tools.style.cssText, h.player.style.cssText], baseline);
  assert.equal(footer.getAttribute('class'), 'original-navigation'); assert.equal(tools.getAttribute('data-original'), 'kept');
});

test('inline shell and known nested wrapper both isolate their footer without moving an iframe', () => {
  const innerFrame = element('iframe', { src: 'https://hdfilmcehennemi.mobi/video/embed/abc' });
  const inner = page([innerFrame]); const innerFooter = element('footer'); adopt(inner.body, innerFooter);
  const wrapper = element('iframe', { src: `/__hdc/c/${'a'.repeat(64)}/` }); wrapper.contentDocument = inner.doc;
  const h = presentationSetup({ shell: true, nodes: [wrapper] }); const footer = element('nav'); adopt(h.body, footer);
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  assert.equal(footer.style.getPropertyValue('display'), 'none'); assert.equal(innerFooter.style.getPropertyValue('display'), 'none');
  assert.equal(innerFrame.parentElement, inner.player); assert.equal(wrapper.parentElement, h.player);
  wrapper.isConnected = false; h.mutate();
  assert.equal(h.messages.at(-1).type, 'shell-gone');
  for (const node of [footer, innerFooter, wrapper, innerFrame]) assert.equal(node.getAttribute('style'), null);
});

test('visible verification keeps the original page untouched and a newly inserted widget retires focus safely', () => {
  const frame = element('iframe', { src: 'https://hdfilmcehennemi.mobi/video/embed/abc' });
  const h = presentationSetup({ shell: true, nodes: [frame] });
  const branch = element('aside'); const verification = element('iframe', { src: 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/widget' }); adopt(branch, verification); adopt(h.body, branch);
  branch.style.setProperty('position', 'fixed'); const baseline = branch.style.cssText;
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, false);
  for (const node of [h.html, h.body, h.player, frame, verification]) assert.equal(node.getAttribute('style'), null);
  assert.equal(branch.style.cssText, baseline);
  verification.style.setProperty('display', 'none');
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  assert.equal(branch.style.cssText, baseline, 'even hidden verification branches are never concealed by presentation');
  verification.style.removeProperty('display'); h.mutate();
  assert.equal(h.messages.at(-1).type, 'shell-gone'); assert.equal(frame.getAttribute('style'), null);
  assert.equal(branch.style.cssText, baseline); assert.equal(verification.getAttribute('style'), null);
});

test('inline resize reasserts the original focus baseline and handles new footer or challenge branches without playback events', () => {
  const h = presentationSetup(); h.start(); const original = h.video.style.cssText;
  h.command('present', 'player'); const shared = h.messages.filter(message => message.type === 'state').length;
  h.video.style.setProperty('height', '160px'); h.video.style.setProperty('position', 'relative'); h.player.style.setProperty('transform', 'scale(.8)');
  h.video.controls = true;
  const footer = element('nav'); adopt(h.body, footer); h.mutate();
  assert.equal(h.video.style.getPropertyValue('height'), '100vh'); assert.equal(h.video.style.getPropertyValue('position'), 'fixed');
  assert.equal(h.player.style.getPropertyValue('transform'), 'none'); assert.equal(footer.style.getPropertyValue('display'), 'none');
  assert.equal(h.video.controls, false);
  assert.equal(h.messages.filter(message => message.type === 'state').length, shared);
  const challenge = element('iframe', { src: 'https://challenges.cloudflare.com/widget' }); adopt(footer, challenge); h.mutate();
  assert.equal(h.messages.at(-1).type, 'gone'); assert.equal(h.video.style.cssText, original); assert.equal(footer.getAttribute('style'), null);
  assert.equal(challenge.getAttribute('style'), null);
});

test('wrapper visibility and replacement revoke old presentation capabilities without playback events', () => {
  const innerFrame = element('iframe', { src: 'https://hdfilmcehennemi.mobi/video/embed/abc' }); innerFrame.style.setProperty('visibility', 'hidden');
  const inner = page([innerFrame]); const wrapper = element('iframe', { src: `/__hdc/c/${'a'.repeat(64)}/` }); wrapper.contentDocument = inner.doc;
  const h = presentationSetup({ shell: true, nodes: [wrapper] }); assert.equal(h.messages.length, 0);
  innerFrame.style.setProperty('visibility', 'visible'); h.mutate(inner.doc); assert.equal(h.messages.at(-1).type, 'shell-ready');
  const oldDocument = h.messages.at(-1).document;
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  innerFrame.isConnected = false; h.mutate(inner.doc); assert.equal(h.messages.at(-1).type, 'shell-gone');
  assert.equal(wrapper.style.length, 0); assert.equal(innerFrame.style.getPropertyValue('position'), '');
  h.command('present', 'player', { document: oldDocument }); assert.equal(h.messages.at(-1).type, 'shell-gone');
  assert.equal(h.messages.some(message => message.type === 'state'), false);
});

test('stable inline focus writes no styles and one responsive drift repair settles without a mutation loop', () => {
  const h = presentationSetup(); h.start(); h.command('present', 'player');
  let writes = 0;
  for (const element of [h.html,h.body,h.player,h.video]) {
    const set = element.style.setProperty.bind(element.style);
    element.style.setProperty = (...args) => { writes++; set(...args); };
  }
  h.mutate(); assert.equal(writes, 0);
  h.body.style.setProperty('overflow', 'scroll'); writes = 0;
  h.mutate(); assert.equal(writes, 1); assert.equal(h.body.style.getPropertyValue('overflow'), 'hidden');
  writes = 0; h.mutate(); assert.equal(writes, 0);
});

test('a known wrapper redirect becomes discoverable on its normal load without cross-origin inspection', () => {
  const wrapper = element('iframe', { src: `/__hdc/c/${'a'.repeat(64)}/` });
  let inner = page().doc; let reads = 0;
  Object.defineProperty(wrapper, 'contentDocument', { get() { reads++; return inner; } });
  const h = presentationSetup({ shell: true, nodes: [wrapper] }); assert.equal(h.messages.length, 0);
  inner = null; h.load(wrapper);
  assert.equal(h.messages.at(-1).type, 'shell-ready');
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  assert.ok(reads >= 2, 'only the browser-provided contentDocument boundary is consulted');
  h.pagehide(); assert.equal(wrapper.listeners.has('load'), false);
});

test('presentation rollback, pagehide and refocus never replace or inspect the video source', () => {
  const h = presentationSetup(); const video = h.video; h.start();
  const original = video.style.cssText;
  let fail = true; const set = video.style.setProperty.bind(video.style);
  video.style.setProperty = (name, value, priority) => { if (fail && name === 'width') { fail = false; throw new Error('layout unavailable'); } set(name, value, priority); };
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, false); assert.equal(video.style.cssText, original);
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true, 'refocus remains possible with the same video');
  const before = h.messages.length; h.command('present', 'player', { url: 'https://example.test/' }); assert.equal(h.messages.length, before);
  h.pagehide(); assert.equal(h.messages.at(-1).type, 'gone'); assert.equal(video.style.cssText, original); assert.equal(video.controls, true);
  const goneCount = h.messages.length; video.emit('pause'); h.command('present', 'player'); assert.equal(h.messages.length, goneCount);
});

test('duration and local volume are bounded media information and explicit unmute stays local', () => {
  const h = presentationSetup(); assert.equal(h.messages[0].duration, 7200); assert.equal(h.messages[0].volume, .3);
  h.command('volume', .7); assert.equal(h.video.volume, .7); assert.equal(h.video.muted, true);
  h.video.emit('volumechange'); assert.equal(h.messages.at(-1).type, 'media');
  assert.deepEqual(Object.keys(h.messages.at(-1)).sort(), ['document', 'duration', 'generation', 'type', 'volume']);
  h.command('volume', .6, { unmute: true }); assert.equal(h.video.muted, false); assert.equal(h.video.volume, .6);
  h.command('volume', .2, { unmute: false }); assert.equal(h.video.volume, .6);
  h.command('volume', 2); assert.equal(h.video.volume, .6);
  h.video.duration = Infinity; h.video.emit('durationchange'); assert.equal(h.messages.at(-1).duration, 0);
  assert.equal(h.messages.filter(message => message.type === 'state').length, 0);
});

test('actual media end stops authoritative playback even after seeking to the final frame', () => {
  const h = setup(); const video = h.videos[0];
  video.paused = false; video.emit('play');
  h.command('seek', video.duration);
  video.currentTime = video.duration; video.ended = true; video.emit('ended');
  assert.equal(h.messages.at(-1).type, 'state'); assert.equal(h.messages.at(-1).playing, false);
  assert.equal(h.messages.at(-1).position, video.duration);
  assert.equal(Object.keys(h.messages.at(-1)).length, 8, 'terminal playback retains the exact state schema');
});
