const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app/src/direct/assets/site-watch-observer.js'), 'utf8').replace('__ADSE_GENERATION__', 'a'.repeat(32));
class Video {
  constructor() { this.currentTime = 0; this.playbackRate = 1; this.paused = true; this.volume = .3; this.muted = true; this.readyState = 2; this.duration = 7200; this.seekable = { length: 1 }; this.isConnected = true; this.listeners = new Map(); this.style = { display: 'block', visibility: 'visible', opacity: '1' }; }
  get src() { throw new Error('The adapter must never inspect a media URL'); }
  get currentSrc() { this.sourceReads = (this.sourceReads ?? 0) + 1; if (this.castUrl === undefined) throw new Error('Only an explicit Cast request can read the selected address'); return this.castUrl; }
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
    window, location: { origin }, HTMLVideoElement: Video, URL,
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
function shadow(host, children = [], mode = 'open') {
  const root = element('synthetic-root');
  root.mode = mode; root.host = host; host.shadowRoot = root;
  for (const child of children) { root.children.push(child); child.parentElement = null; child.parentNode = root; }
  return root;
}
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
function presentationSetup({ shell = false, nodes, origin, pageOrigin, embedOrigin, parent, userActivation, selected = false, top } = {}) {
  const video = element('video', {}, new Video());
  const layout = page(nodes ?? [video]);
  const messages = [], timers = [], windowEvents = new Map(), mutations = [], resize = [];
  let random = 0, commandSerial = 0;
  const bridge = { postMessage: text => messages.push(JSON.parse(text)) };
  const window = { [selected ? 'adseSelectedPlayer' : 'adseSitePlayer']: bridge, addEventListener: (name, fn) => windowEvents.set(name, fn) };
  window.top = top ?? parent ?? window; window.parent = parent ?? window.top;
  window.navigator = {userActivation};
  if (pageOrigin) layout.doc.getElementById = () => null;
  const script = source.replace('__ADSE_PAGE_ORIGIN__',pageOrigin ?? '').replace('__ADSE_EMBED_ORIGIN__',embedOrigin ?? '')
    .replace('__ADSE_PLAYER_ONLY__',selected ? 'selected' : '');
  vm.runInNewContext(script, {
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
    ...layout, window, video, messages, nodes: nodes ?? [video],
    receive(event) { windowEvents.get('message')?.(event); flush(); },
    mutate(doc = layout.doc) { for (const observer of mutations) if (observer.target === doc) observer.fn(); flush(); },
    resize() { for (const fn of resize) fn(); flush(); },
    load(frame) { frame.emit('load'); flush(); },
    start() { video.paused = false; video.emit('play'); },
    pagehide() { windowEvents.get('pagehide')?.(); },
    select(origin, extra={}) {
      const document = messages.filter(message=>message.type==='embeds').at(-1)?.document;
      bridge.onmessage?.({data: JSON.stringify({generation:'a'.repeat(32), document, serial:++commandSerial, command:'select-embed',origin,...extra})});
      flush();
    },
    command(command, value, extra = {}) {
      const ready = messages.filter(message => message.type === (shell ? 'shell-ready' : 'ready')).at(-1);
      bridge.onmessage?.({ data: JSON.stringify({ generation: 'a'.repeat(32), document: ready?.document, serial: ++commandSerial, command, ...(command === 'present' ? { mode: value } : value === undefined ? {} : { value }), ...extra }) });
    },
  };
}

test('metadata alone cannot transfer a buffering guest into a blank player', () => {
  const h=presentationSetup();
  const v=h.video;
  v.readyState=1; v.videoWidth=0; v.videoHeight=0;
  h.start();
  assert.deepEqual(h.messages.map(m=>m.type),['ready']);
  h.command('present','player'); assert.equal(h.messages.at(-1).focused,false);
  v.readyState=2; v.emit('loadeddata');
  assert.equal(h.messages.filter(m=>m.type==='state').length,0);
  v.videoWidth=1280; v.videoHeight=720; v.readyState=3; v.emit('playing');
  assert.equal(h.messages.at(-1).playing,true);
  h.command('present','player'); assert.equal(h.messages.at(-1).focused,true);
  v.emit('error'); assert.equal(h.messages.at(-1).type,'media-error');
  assert.equal(v.controls,true);
});

test('a late-attached playing legacy video sends a local start after its initial baseline', () => {
  const v=new Video(); v.paused=false; v.readyState=3;
  const h=setup({videos:[v]});
  assert.deepEqual(h.messages.map(m=>m.type),['ready','state']);
  assert.equal(h.messages.at(-1).playing,true);
  assert.equal(v.sourceReads,undefined);
});

test('an explicitly selected alternative refreshes only the visible iframe, preserving the film page', () => {
  const origin='https://player.example', src=origin+'/movie?id=private';
  for (const wrapped of [false,true]) {
    const selected=element('iframe',{src});
    const wrapper=element('iframe',{src:'/'+'__hdc/c/'+'a'.repeat(64)+'/'});
    if (wrapped) wrapper.contentDocument=page([selected]).doc;
    const nodes=[wrapped ? wrapper : selected,element('iframe',{src:'https://www.youtube.com/embed/demo'})];
    const refreshed=[], sent=[];
    selected.setAttribute=(key,value)=>refreshed.push([key,value]);
    selected.contentWindow={postMessage:(data,to)=>sent.push([data,to])};
    const h=presentationSetup({shell:true,nodes});
    assert.deepEqual(h.messages[0].origins,[origin]);
    assert.equal(JSON.stringify(h.messages).includes('private'),false);
    h.select('https://other.example'); h.select(origin,{document:'b'.repeat(32)});
    assert.equal(refreshed.length,0);
    h.select(origin); h.select(origin);
    assert.deepEqual(refreshed,[['src',src]]);
    assert.deepEqual(sent.at(-1),['adse-player:start',origin]);
    h.command('present','player'); assert.equal(h.messages.at(-1).focused,true);
    assert.equal(selected.style.getPropertyValue('width'),'100vw');
    if (wrapped) assert.equal(wrapper.style.getPropertyValue('width'),'100vw');
    selected.isConnected=false; h.mutate();
    assert.ok(h.messages.some(m=>m.type==='embed-gone'));
    assert.equal(selected.style.getPropertyValue('width'),'');
  }
});

test('embed choice cannot refresh a stale, duplicated or verification-covered frame', () => {
  const origin='https://stream.example';
  for (const intervention of ['remove','duplicate','verification']) {
    const item=element('iframe',{src:origin+'/video'});
    const h=presentationSetup({shell:true,nodes:[item]});
    let refresh=0; item.setAttribute=()=>refresh++;
    if (intervention==='remove') item.isConnected=false;
    else adopt(h.player,element('iframe',{src:intervention==='duplicate'?origin+'/other':'https://challenges.cloudflare.com/widget'}));
    h.select(origin);
    assert.equal(refresh,0);
    assert.equal(h.messages.some(m=>m.type==='shell-ready'),false);
  }
});

test('a selected frame inside the known wrapper accepts only the film top document activation', () => {
  const pageOrigin='https://www.hdfilmcehennemi.nl', embedOrigin='https://player.example';
  const sent=[], top={postMessage:(...args)=>sent.push(args)}, parent={parent:top};
  const h=presentationSetup({origin:embedOrigin,pageOrigin,embedOrigin,parent,top,selected:true});
  assert.deepEqual(sent,[['adse-player:ready',pageOrigin]]);
  h.receive({origin:pageOrigin,source:parent,data:'adse-player:start'});
  assert.equal(h.messages.length,0);
  h.receive({origin:pageOrigin,source:top,data:'adse-player:start'});
  assert.equal(h.messages[0].type,'ready');
  h.start(); h.command('present','player');
  assert.equal(h.messages.at(-1).focused,true);
  h.receive({origin:pageOrigin,source:top,data:'adse-player:stop'});
  assert.equal(h.messages.at(-1).type,'gone');
});

test('a public top-level HTML5 player works without a site-specific container and Cast sends only selected video', () => {
  const origin = 'https://cinema.example';
  const h = presentationSetup({ origin, pageOrigin:origin });
  assert.deepEqual(h.messages.map(m=>m.type), ['ready']);
  h.start(); h.video.emit('playing');
  h.command('present', 'player'); assert.equal(h.messages.at(-1).focused, true);
  assert.equal(h.video.sourceReads ?? 0, 0);
  h.video.castUrl = 'https://cdn.example/title.mp4?v=2';
  h.command('cast-source'); assert.equal(h.messages.at(-1).url,h.video.castUrl);
  assert.equal(h.messages.at(-1).mime,'video/mp4');
  h.command('cast-pause'); assert.equal(h.messages.at(-1).paused,true);
  h.command('present', 'page'); assert.equal(h.video.controls,true);
});

test('nested open web players restore controls, host styles and every presentation level', () => {
  const origin='https://cinema.example', outer=element('site-player'), inner=element('media-player');
  const video=element('video',{},new Video()), controls=element('nav'), footer=element('footer');
  const inside=shadow(inner,[video,controls]); shadow(outer,[inner,footer]);
  inner.style.setProperty('transform','translateY(10px)','important');
  controls.style.setProperty('display','flex');
  const before=[outer,inner,video,controls,footer].map(item=>item.style.cssText);
  const h=presentationSetup({origin,pageOrigin:origin,nodes:[outer]});
  assert.equal(h.messages[0].type,'ready');
  video.paused=false; video.emit('play'); video.emit('playing');
  h.command('present','player'); assert.equal(h.messages.at(-1).focused,true);
  assert.equal(controls.style.getPropertyValue('display'),'none'); assert.equal(footer.style.getPropertyValue('display'),'none');
  assert.equal(inner.style.getPropertyValue('transform'),'none'); assert.equal(video.controls,false);
  assert.equal(video.parentNode,inside);
  video.style.setProperty('height','99px'); h.mutate(inside);
  assert.equal(video.style.getPropertyValue('height'),'100vh');
  video.castUrl='https://media.example/clip.mp4'; h.command('cast-source'); assert.equal(h.messages.at(-1).url,video.castUrl);
  h.command('present','page'); assert.equal(video.controls,true);
  assert.deepEqual([outer,inner,video,controls,footer].map(item=>item.style.cssText),before);
  h.pagehide(); assert.equal(inside.listeners.size,0);
});

test('closed roots, hidden players and over-budget page trees are never partial selections', () => {
  const origin='https://cinema.example';
  const locked=element('locked-player'); shadow(locked,[element('video',{},new Video())],'closed');
  const hidden=element('hidden-player'); hidden.style.setProperty('opacity','0');
  shadow(hidden,[element('video',{},new Video())]);
  const h=presentationSetup({origin,pageOrigin:origin,nodes:[locked,hidden]});
  assert.equal(h.messages.length,0);
  hidden.style.setProperty('opacity','1'); h.mutate();
  assert.equal(h.messages.at(-1).type,'ready');
  for(let i=0;i<48;i++){ const other=element('other-player'); shadow(other); adopt(h.player,other); }
  h.mutate(); assert.equal(h.messages.at(-1).type,'gone');
});

test('a verification frame inside another open component blocks Cast and restores hidden branches', () => {
  const origin='https://cinema.example';
  const video=element('video',{},new Video()), host=element('site-player'), sidebar=element('external-widget');
  shadow(host,[video]); const root=shadow(sidebar);
  const h=presentationSetup({origin,pageOrigin:origin,nodes:[host,sidebar]});
  video.paused=false; video.emit('play'); video.emit('playing'); h.command('present','player');
  assert.equal(sidebar.style.getPropertyValue('display'),'none');
  const challenge=element('iframe',{src:'https://challenges.cloudflare.com/widget'});
  challenge.parentNode=root; root.children.push(challenge);
  h.command('cast-source'); assert.equal(h.messages.at(-1).url,null); assert.equal(video.sourceReads??0,0);
  h.mutate(root); assert.equal(h.messages.at(-1).type,'gone');
  assert.equal(sidebar.getAttribute('style'),null); assert.equal(challenge.getAttribute('style'),null); assert.equal(video.controls,true);
});

test('an autoplaying preview cannot take over before the local viewer interacts', () => {
  const origin='https://cinema.example';
  const userActivation={hasBeenActive:false};
  const node=element('video',{},new Video()); node.paused=false; node.muted=true;
  const h=presentationSetup({origin,pageOrigin:origin,nodes:[node],userActivation});
  node.emit('playing'); node.emit('progress'); assert.equal(h.messages.length,0);
  userActivation.hasBeenActive=true;
  node.emit('play');
  assert.deepEqual(h.messages.map(item=>item.type),['ready','state']);
  assert.equal(h.messages[1].playing,true);
});

test('direct video errors contain no addresses and ordinary external player errors stay local', () => {
  const origin='https://adse-player.invalid';
  const h=presentationSetup({origin,pageOrigin:origin});
  h.video.emit('error'); assert.equal(h.messages.at(-1).type,'media-error');
  assert.deepEqual(Object.keys(h.messages.at(-1)).sort(), ['document','generation','type']);
  const external=presentationSetup({origin:'https://cinema.example',pageOrigin:'https://cinema.example'});
  external.video.emit('error'); assert.equal(external.messages.at(-1).type,'ready');
});

test('only visible, unique HTTPS embed origins are offered, without paths or YouTube', () => {
  const origin = 'https://cinema.example';
  const nodes = [
    'https://player.vimeo.com/video/123?private=ignored', 'https://www.youtube-nocookie.com/embed/id',
    'https://youtube.com/embed/id', 'https://challenges.cloudflare.com/widget', 'https://user@private.example/video',
    'http://invalid.example/video', 'https://repeated.example/one', 'https://repeated.example/two', 'https://tiny.example/embed',
  ].map(src=>element('iframe',{src}));
  nodes.at(-1).width=100;
  const h=presentationSetup({origin,pageOrigin:origin,nodes});
  assert.equal(h.messages.length,1);
  assert.deepEqual(h.messages[0].origins,['https://player.vimeo.com']);
  nodes[0].style.setProperty('display','none'); h.mutate();
  assert.deepEqual(h.messages.at(-1).origins,[]);
  h.mutate(); assert.equal(h.messages.length,2);
});

test('a sole full-screen player is chosen automatically, never one of several or beside another video', () => {
  const origin='https://cinema.example', player='https://player.example.org';
  const frame=(src,attrs={allowfullscreen:''})=>element('iframe',{src,...attrs});
  const auto=(nodes,extra={origin,pageOrigin:origin})=>presentationSetup({...extra,nodes}).messages.filter(m=>m.type==='embeds').at(-1)?.auto;
  assert.equal(auto([frame(player+'/embed/1')]),player);
  assert.equal(auto([frame(player+'/embed/1',{allow:'autoplay; fullscreen'})]),player);
  assert.equal(auto([frame(player+'/embed/1',{})]),undefined);
  assert.equal(auto([frame(player+'/embed/1'),frame('https://second.example.org/embed')]),undefined);
  assert.equal(auto([frame(player+'/embed/1'),element('video',{},new Video())]),undefined);
  assert.equal(auto([frame(player+'/embed/1'),frame('https://challenges.cloudflare.com/widget')]),undefined);
  // The film page follows the same rule and leaves its already supported player alone.
  assert.equal(auto([frame(player+'/embed/1')],{shell:true}),player);
  assert.equal(auto([frame(player+'/embed/1'),frame('https://www.hdfilmcehennemi.mobi/video/embed/abc/')],{shell:true}),undefined);
});

test('the clearly larger of two frames from one site is offered and refreshed, but only by choice', () => {
  const origin='https://cinema.example', player='https://player.example.org';
  const film=element('iframe',{src:player+'/film',allowfullscreen:''}), trailer=element('iframe',{src:player+'/trailer',allowfullscreen:''});
  trailer.width=300; trailer.height=170;
  const refreshed=[];
  for (const [name,item] of [['film',film],['trailer',trailer]]) item.setAttribute=(key)=>{ if(key==='src') refreshed.push(name); };
  const h=presentationSetup({origin,pageOrigin:origin,nodes:[trailer,film]});
  const offer=h.messages.filter(m=>m.type==='embeds').at(-1);
  assert.deepEqual(offer.origins,[player]); assert.equal(offer.auto,undefined);
  h.select(player); assert.deepEqual(refreshed,['film']);
});

test('a selected visible iframe connects only to the exact chosen origin and retires on removal', () => {
  const pageOrigin='https://cinema.example',embedOrigin='https://player.vimeo.com';
  const frame=element('iframe',{src:embedOrigin+'/video/123'}),handshake=[];
  frame.contentWindow={postMessage:(message,target)=>handshake.push([message,target])};
  const h=presentationSetup({origin:pageOrigin,pageOrigin,embedOrigin,shell:true,nodes:[frame]});
  assert.equal(h.messages[0].type,'shell-ready');
  assert.deepEqual(handshake,[['adse-player:start',embedOrigin]]);
  h.command('present','player'); assert.equal(h.messages.at(-1).focused,true);
  h.receive({data:'adse-player:ready',origin:embedOrigin,source:{}});
  assert.equal(handshake.length,1);
  frame.isConnected=false; h.mutate();
  assert.equal(h.messages.at(-1).type,'shell-gone');
  assert.deepEqual(handshake.at(-1),['adse-player:stop',embedOrigin]);
});

test('a selected embedded video must receive its direct parent activation before publishing or accepting control', () => {
  const pageOrigin='https://cinema.example',embedOrigin='https://player.vimeo.com';
  const parent={postMessage() {}};
  const h=presentationSetup({origin:embedOrigin,pageOrigin,embedOrigin,parent});
  h.receive({data:'adse-player:start',origin:'https://other.example',source:parent});
  h.receive({data:'adse-player:start',origin:pageOrigin,source:{}});
  assert.equal(h.messages.length,0);
  h.receive({data:'adse-player:start',origin:pageOrigin,source:parent});
  assert.equal(h.messages[0].type,'ready');
  h.start(); h.command('present','player'); assert.equal(h.messages.at(-1).focused,true);
  h.receive({data:'adse-player:stop',origin:pageOrigin,source:parent});
  assert.equal(h.messages.at(-1).type,'gone'); assert.equal(h.video.controls,true);
  h.command('seek',120); assert.equal(h.video.currentTime,0);
  const unknown=presentationSetup({origin:'https://www.youtube.com',pageOrigin,embedOrigin,parent});
  assert.equal(unknown.messages.length,0);
});

test('the only playing video on a multi-video page wins, while competing players stay ambiguous', () => {
  const origin='https://cinema.example';
  const nodes=[element('video',{},new Video()),element('video',{},new Video())];
  const h=presentationSetup({origin,pageOrigin:origin,nodes});
  assert.equal(h.messages[0].type,'ambiguous');
  nodes[1].paused=false; h.mutate(); assert.equal(h.messages.at(-2).type,'ready');
  assert.equal(h.messages.at(-1).type,'state'); assert.equal(h.messages.at(-1).playing,true);
  h.command('present','player'); assert.equal(h.messages.at(-1).focused,true);
  nodes[1].paused=true; h.mutate(); assert.equal(h.messages.at(-1).focused,true);
  nodes[0].paused=nodes[1].paused=false; h.mutate(); assert.equal(h.messages.at(-1).type,'ambiguous');
});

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

test('only a fresh explicit Cast request reads a genuinely started selected video and returns one bounded snapshot', () => {
  const h = setup(); const video = h.videos[0];
  video.castUrl = 'https://media.example.test/our-film.mp4?signature=temporary';
  video.currentTime = 123; video.playbackRate = 1.25;
  h.mutate(); video.emit('progress'); video.emit('durationchange');
  assert.equal(video.sourceReads ?? 0, 0);
  h.command('cast-source');
  assert.equal(h.messages.at(-1).url, null); assert.equal(Object.keys(h.messages.at(-1)).length, 5);
  assert.equal(video.sourceReads ?? 0, 0, 'metadata alone must not expose an address');
  video.paused = false; video.emit('play');
  h.command('cast-source', undefined, { serial: 2 });
  assert.equal(h.messages.at(-1).url, null, 'a buffering play intent is not actual playback');
  video.emit('playing');
  const ordinary = h.messages.filter(item => item.type !== 'cast-source');
  h.command('cast-source', undefined, { serial: 3 });
  const captured = h.messages.at(-1);
  assert.deepEqual(Object.keys(captured).sort(), ['document','duration','generation','mime','playing','position','rate','serial','type','url']);
  assert.equal(captured.url, video.castUrl); assert.equal(captured.mime, 'video/mp4');
  assert.equal(captured.position, 123); assert.equal(captured.duration, 7200); assert.equal(captured.rate, 1.25); assert.equal(captured.playing, true);
  assert.equal(video.sourceReads, 1);
  assert.equal(ordinary.some(item => Object.hasOwn(item, 'url')), false, 'shared playback and status messages contain no media address');
  video.paused = true;
  h.command('cast-source', undefined, { serial: 4 });
  assert.equal(h.messages.at(-1).playing, false, 'previously started paused videos remain eligible');
  assert.equal(video.sourceReads, 2);
});

test('Cast source commands reject replayed, stale and extended envelopes without inspecting media', () => {
  const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/film.webm';
  video.paused = false; video.emit('play'); video.emit('playing');
  const baseline = h.messages.length;
  for (const extra of [{ generation: 'b'.repeat(32) }, { document: 'b'.repeat(32) }, { serial: 0 }, { serial: 2147483648 }, { url: 'https://other.example.test/film.mp4' }])
    h.command('cast-source', undefined, extra);
  assert.equal(h.messages.length, baseline); assert.equal(video.sourceReads ?? 0, 0);
  h.command('cast-source', undefined, { serial: 5 });
  assert.equal(h.messages.at(-1).serial, 5); assert.equal(video.sourceReads, 1);
  const sent = h.messages.length;
  h.command('cast-source', undefined, { serial: 5 }); h.command('cast-source', undefined, { serial: 4 });
  assert.equal(h.messages.length, sent); assert.equal(video.sourceReads, 1);
});

test('Cast source capture rejects unusable or opaque addresses and derives only finite media MIME types', () => {
  for (const url of ['blob:https://media.example.test/id','data:video/mp4;base64,AAAA','http://media.example.test/film.mp4',
    'https://user:pass@media.example.test/film.mp4','https://@media.example.test/film.mp4','https://media.example.test/film.mp4#',
    'https://media.example.test/film.mp4#part','https://media.example.test/opaque','https://media.example.test/'+ 'x'.repeat(4096)+'.mp4']) {
    const h = setup(); const video = h.videos[0]; video.castUrl = url; video.paused = false; video.emit('play'); video.emit('playing');
    h.command('cast-source'); assert.equal(h.messages.at(-1).url, null, url); assert.equal(Object.keys(h.messages.at(-1)).length, 5);
  }
  for (const [extension,mime] of [['mp4','video/mp4'],['webm','video/webm'],['ogv','video/ogg'],['m3u8','application/x-mpegURL'],['mpd','application/dash+xml']]) {
    const h = setup(); const video = h.videos[0]; video.castUrl = `https://media.example.test/film.${extension}`; video.paused = false; video.emit('play'); video.emit('playing');
    h.command('cast-source'); assert.equal(h.messages.at(-1).mime, mime);
  }
  const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/opaque';
  video.getAttribute = name => name === 'type' ? 'video/mp4; codecs="avc1"' : null;
  video.paused = false; video.emit('play'); video.emit('playing'); h.command('cast-source');
  assert.equal(h.messages.at(-1).mime, 'video/mp4');
});

test('DRM and unavailable playback fail before any selected address is read', () => {
  for (const protect of [video => { video.mediaKeys = {}; }, video => video.emit('encrypted'), video => video.emit('waitingforkey'),
    video => { video.readyState = 0; }, video => { video.seekable = { length: 0 }; }, video => { video.playbackRate = NaN; }]) {
    const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/film.mp4';
    video.paused = false; video.emit('play'); video.emit('playing'); protect(video); h.command('cast-source');
    assert.equal(h.messages.at(-1).url, null); assert.equal(video.sourceReads ?? 0, 0);
  }
});

test('same-element resource changes require new actual playback and ambiguous or replaced selections never leak old addresses', () => {
  const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/first.mp4';
  video.paused = false; video.emit('play'); video.emit('playing'); h.command('cast-source');
  assert.equal(video.sourceReads, 1);
  video.castUrl = 'https://media.example.test/second.mp4'; video.emit('loadstart');
  h.command('cast-source', undefined, { serial: 2 }); assert.equal(h.messages.at(-1).url, null); assert.equal(video.sourceReads, 1);
  video.emit('play'); video.emit('playing'); h.command('cast-source', undefined, { serial: 3 });
  assert.equal(h.messages.at(-1).url, video.castUrl); assert.equal(video.sourceReads, 2);
  const oldDocument = h.messages.at(-1).document;
  const replacement = new Video(); replacement.castUrl = 'https://media.example.test/replacement.mp4';
  h.videos.push(replacement); h.command('cast-source', undefined, { serial: 4 });
  assert.equal(h.messages.at(-1).url, null); assert.equal(video.sourceReads, 2, 'uniqueness is checked immediately, before the debounce scan');
  video.isConnected = false; h.videos.shift(); h.mutate();
  const count = h.messages.length; h.command('cast-source', undefined, { serial: 5, document: oldDocument });
  assert.equal(h.messages.length, count); assert.equal(replacement.sourceReads ?? 0, 0);
  h.command('cast-source', undefined, { serial: 6 }); assert.equal(h.messages.at(-1).url, null);
  replacement.paused = false; replacement.emit('play'); replacement.emit('playing'); h.command('cast-source', undefined, { serial: 7 });
  assert.equal(h.messages.at(-1).url, replacement.castUrl); assert.equal(replacement.sourceReads, 1);
});

test('presentation, ordinary playback and page departure never inspect or later reveal a Cast source', () => {
  const h = presentationSetup(); h.video.castUrl = 'https://media.example.test/private-film.mp4';
  h.start(); h.video.emit('playing'); h.command('present', 'player'); h.mutate(); h.resize();
  h.command('pause'); h.command('rate', 1.25); h.command('volume', .7); h.command('present', 'page');
  assert.equal(h.video.sourceReads ?? 0, 0);
  assert.equal(h.messages.some(item => Object.hasOwn(item, 'url')), false);
  h.pagehide(); const count = h.messages.length; h.command('cast-source');
  assert.equal(h.messages.length, count); assert.equal(h.video.sourceReads ?? 0, 0);
});

test('Cast handoff confirms one source-scoped local pause without reading the address again or echoing playback', () => {
  const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/film.mp4';
  video.paused = false; video.emit('play'); video.emit('playing');
  h.command('cast-pause');
  assert.equal(h.messages.at(-1).paused, false); assert.equal(video.paused, false); assert.equal(video.sourceReads ?? 0, 0);
  h.command('cast-source', undefined, { serial: 2 });
  const states = h.messages.filter(item => item.type === 'state').length;
  h.command('cast-pause', undefined, { serial: 3 });
  const reply = h.messages.at(-1);
  assert.deepEqual(Object.keys(reply).sort(), ['document','generation','paused','serial','type']);
  assert.equal(reply.type, 'cast-paused'); assert.equal(reply.serial, 3); assert.equal(reply.paused, true); assert.equal(video.paused, true);
  assert.equal(video.sourceReads, 1);
  video.emit('pause'); h.advance(2000); video.emit('progress');
  assert.equal(h.messages.filter(item => item.type === 'state').length, states, 'backend handoff pause must not pause the shared room');
  h.command('cast-pause', undefined, { serial: 4 });
  assert.equal(h.messages.at(-1).paused, false, 'a source capture authorizes only one handoff');
});

test('Cast pause refuses stale envelopes and resource changes without pausing the replacement film', () => {
  const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/first.mp4';
  video.paused = false; video.emit('play'); video.emit('playing'); h.command('cast-source');
  const count = h.messages.length;
  for (const extra of [{ serial: 1 }, { serial: 0 }, { document: 'b'.repeat(32), serial: 2 }, { serial: 2, playing: false }]) h.command('cast-pause', undefined, extra);
  assert.equal(h.messages.length, count); assert.equal(video.paused, false);
  video.emit('emptied'); video.castUrl = 'https://media.example.test/second.mp4'; video.emit('play'); video.emit('playing');
  h.command('cast-pause', undefined, { serial: 3 });
  assert.equal(h.messages.at(-1).paused, false); assert.equal(video.paused, false); assert.equal(video.sourceReads, 1);
  h.command('cast-source', undefined, { serial: 4 }); video.emit('encrypted');
  h.command('cast-pause', undefined, { serial: 5 });
  assert.equal(h.messages.at(-1).paused, false); assert.equal(video.paused, false); assert.equal(video.sourceReads, 2);
});

test('Cast pause failure is explicit and selection ambiguity cannot stop a phone player', () => {
  const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/film.mp4';
  video.paused = false; video.emit('play'); video.emit('playing'); h.command('cast-source');
  video.pause = () => { throw new Error('Normal player rejected pause'); };
  h.command('cast-pause', undefined, { serial: 2 });
  assert.equal(h.messages.at(-1).paused, false); assert.equal(Object.keys(h.messages.at(-1)).length, 5);
  h.command('cast-source', undefined, { serial: 3 });
  h.videos.push(new Video()); h.command('cast-pause', undefined, { serial: 4 });
  assert.equal(h.messages.at(-1).paused, false); assert.equal(video.paused, false); assert.equal(video.sourceReads, 2);
});

test('same-element source or DRM changes revoke a captured Cast resource once without altering normal player identity', () => {
  const h = setup(); const video = h.videos[0]; video.castUrl = 'https://media.example.test/film.mp4';
  const document = h.messages[0].document;
  const baseline = h.messages.length; video.emit('loadstart');
  assert.equal(h.messages.length, baseline, 'ordinary loading without a captured resource creates no Cast event');
  video.paused = false; video.emit('play'); video.emit('playing'); h.command('cast-source');
  h.command('cast-pause', undefined, { serial: 2 }); video.emit('pause');
  assert.equal(h.messages.some(item => item.type === 'cast-invalidated'), false, 'the confirmed handoff pause must keep its Cast resource');
  video.emit('emptied');
  assert.deepEqual(h.messages.at(-1), { generation: 'a'.repeat(32), document, type: 'cast-invalidated' });
  const count = h.messages.length; video.emit('loadstart'); video.emit('emptied');
  assert.equal(h.messages.length, count, 'one resource revocation does not repeat during loading churn');
  video.paused = false; video.emit('play'); video.emit('playing'); h.command('cast-source', undefined, { serial: 3 });
  assert.equal(h.messages.at(-1).document, document, 'Cast revocation does not reset the ordinary readiness capability');
  video.emit('encrypted');
  assert.equal(h.messages.at(-1).type, 'cast-invalidated'); assert.equal(Object.keys(h.messages.at(-1)).length, 3);
  const revoked = h.messages.length; video.emit('waitingforkey');
  assert.equal(h.messages.length, revoked); assert.equal(video.sourceReads, 2);
});

test('a verification widget appearing before the debounce scan blocks Cast before any source read', () => {
  for (const hiddenByPresentation of [false,true]) {
    const h = presentationSetup(); h.video.castUrl = 'https://media.example.test/film.mp4';
    const branch = element('footer'); adopt(h.body, branch);
    h.start(); h.video.emit('playing'); h.command('present', 'player');
    const verification = element('iframe', { src: 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/widget' });
    if(hiddenByPresentation) adopt(branch, verification); else adopt(h.body, verification);
    h.command('cast-source');
    assert.equal(h.messages.at(-1).url, null); assert.equal(h.video.sourceReads ?? 0, 0);
    assert.equal(h.video.paused, false, 'rejecting Cast never pauses normal phone playback');
    assert.equal(verification.getAttribute('style'), null, 'Cast capture never changes a verification frame');
    h.mutate();
    assert.equal(h.messages.at(-1).type, 'gone'); assert.equal(h.video.controls, true);
    assert.equal(h.video.sourceReads ?? 0, 0);
  }
});

test('only the matching associated source can declare an extensionless selected media type', () => {
  const h = presentationSetup(); h.video.castUrl = 'https://media.example.test/watch?id=ours'; h.video.baseURI = 'https://media.example.test/player/';
  adopt(h.video, element('source', { src: 'https://media.example.test/unselected', type: 'video/mp4' }));
  h.start(); h.video.emit('playing'); h.command('cast-source');
  assert.equal(h.messages.at(-1).url, null, 'an unselected source must not lend its type to an opaque selected URL');
  const matched = element('source', { src: '../watch?id=ours', type: 'application/vnd.apple.mpegurl; codecs="avc1"' }); adopt(h.video, matched);
  h.command('cast-source');
  assert.equal(h.messages.at(-1).url, h.video.castUrl); assert.equal(h.messages.at(-1).mime, 'application/x-mpegURL');
  const reads = h.video.sourceReads;
  h.mutate(); h.video.emit('progress'); assert.equal(h.video.sourceReads, reads, 'associated source reads remain an explicit Cast operation');
  adopt(h.video, element('source', { src: '../watch?id=ours', type: 'video/webm' })); h.command('cast-source');
  assert.equal(h.messages.at(-1).url, null, 'conflicting matching source types fail closed');
});

test('associated source MIME lookup is bounded and never permits blob or DRM media', () => {
  const h = presentationSetup(); h.video.castUrl = 'blob:https://media.example.test/opaque';
  adopt(h.video, element('source', { src: h.video.castUrl, type: 'video/mp4' })); h.start(); h.video.emit('playing'); h.command('cast-source');
  assert.equal(h.messages.at(-1).url, null);
  h.video.castUrl = 'https://media.example.test/opaque'; h.video.mediaKeys = {};
  const reads = h.video.sourceReads; h.command('cast-source'); assert.equal(h.messages.at(-1).url, null); assert.equal(h.video.sourceReads, reads);
  h.video.mediaKeys = null;
  for(let index=0;index<33;index++) adopt(h.video, element('source', { src: h.video.castUrl, type: 'video/mp4' }));
  h.command('cast-source'); assert.equal(h.messages.at(-1).url, null);
});

function adaptiveCast() {
  const origin = "https://cinema.example";
  const h = presentationSetup({ origin, pageOrigin: origin });
  h.video.baseURI = origin + "/watch/";
  h.video.castUrl = "blob:" + origin + "/phone-only";
  h.start(); h.video.emit("playing");
  h.command("present", "player");
  return h;
}

test('Cast uses only the selected Video.js current HTTPS media, never its local blob handle or source list', () => {
  const h = adaptiveCast();
  h.video.closest = () => h.player;
  h.player.classList = { contains: name => name === "video-js" };
  let reads = 0;
  h.window.videojs = { getPlayer: el => ({
    el: () => el,
    currentSource() { reads++; return { src: "../movie/playlist", type: "application/vnd.apple.mpegurl" }; },
    currentSources() { throw Error("no alternatives"); },
  }) };
  h.video.emit("progress"); h.mutate(); assert.equal(reads, 0);
  h.command("cast-source");
  assert.equal(reads, 1);
  const selected = h.messages.at(-1);
  assert.equal(selected.url, "https://cinema.example/movie/playlist");
  assert.equal(selected.mime, "application/x-mpegURL");
  assert.equal(Object.keys(selected).length, 10);
  h.command("cast-pause"); assert.equal(h.messages.at(-1).paused, true);
  assert.equal(reads, 1);
});

test('Cast accepts one current JW source on the matching player and refuses conflicting or protected selections', () => {
  const h = adaptiveCast();
  h.video.closest = () => h.player;
  h.player.id = "player";
  h.player.classList = { contains: name => name === "jwplayer" };
  const active = { file: "https://media.example/selected", type: "hls" };
  let sources = [active], container = h.player;
  h.window.jwplayer = id => id === h.player.id && ({
    getContainer: () => container,
    getPlaylistItem: () => ({ sources, allSources: [{ file: "https://media.example/alternate.mp4" }] }),
  });
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, active.file);
  assert.equal(h.messages.at(-1).mime, "application/x-mpegURL");
  for (const invalid of [[active, active], [{ ...active, drm: {} }], [{ ...active, withCredentials: true }],
    [{ file: "http://media.example/open.m3u8" }], [{ file: "https://user:pass@media.example/playlist.m3u8" }]]) {
    sources = invalid; h.command("cast-source"); assert.equal(h.messages.at(-1).url, null);
  }
  container = h.body; sources = [active];
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, null);
});

test('Cast rejects unrelated HLS and Shaka instances, encrypted playback and unrelated direct URLs', () => {
  const h = adaptiveCast();
  const playlist = "https://cdn.example/stream";
  h.window.hls = { media: new Video(), url: playlist };
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, null);
  h.window.hls.media = h.video;
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, playlist);
  h.video.castUrl = "https://cdn.example/different";
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, null);
  h.video.castUrl = playlist;
  h.command("cast-source"); assert.equal(h.messages.at(-1).mime, "application/x-mpegURL");
  delete h.window.hls;
  h.video.castUrl = "blob:https://cinema.example/stream";
  const player = { getAssetUri: () => playlist, getManifestType: () => "DASH", getMediaElement: () => new Video() };
  h.video.ui = { getControls: () => ({ getPlayer: () => player }) };
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, null);
  player.getMediaElement = () => h.video;
  h.command("cast-source"); assert.equal(h.messages.at(-1).mime, "application/dash+xml");
  player.drmInfo = () => ({});
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, null);
  h.video.emit("encrypted");
  const reads = h.video.sourceReads;
  h.command("cast-source"); assert.equal(h.messages.at(-1).url, null);
  assert.equal(h.video.sourceReads, reads);
});
