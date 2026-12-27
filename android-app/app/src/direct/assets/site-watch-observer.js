(() => {
  "use strict";
  const generation = "__ADSE_GENERATION__";
  // Native substitutes only validated, exact HTTPS origins for this one WebView.
  const pageOrigin = "__ADSE_PAGE_ORIGIN__", embedOrigin = "__ADSE_EMBED_ORIGIN__";
  const generic = pageOrigin.startsWith("https://"), embedded = embedOrigin.startsWith("https://");
  const main = window.top === window;
  const pickedChild = "__ADSE_PLAYER_ONLY__" === "selected";
  if (main && pickedChild) return;
  const playerOrigins = ["https://hdfilmcehennemi.mobi", "https://www.hdfilmcehennemi.mobi"];
  const filmOrigins = ["https://hdfilmcehennemi.nl", "https://www.hdfilmcehennemi.nl"];
  const legacyShell = !generic && filmOrigins.includes(location.origin);
  let shell = generic ? embedded && main : legacyShell;
  if (generic) {
    const wrapped = pickedChild && filmOrigins.includes(pageOrigin) && window.parent.parent === window.top;
    if (main ? location.origin !== pageOrigin : !embedded || (!wrapped && window.parent !== window.top) || location.origin !== embedOrigin) return;
  } else if (!playerOrigins.includes(location.origin) && !(shell && main)) return;
  const bridge = pickedChild ? window.adseSelectedPlayer : window.adseSitePlayer;
  if (!bridge || typeof bridge.postMessage !== "function" || !crypto?.getRandomValues) return;
  const post = (type, fields = {}) => bridge.postMessage(JSON.stringify({ generation, document: documentId, type, ...fields }));
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
  let documentId = randomId();
  const pickerId = randomId();
  let picked = null;
  let video = null, frame = null, announced = false, serial = 0, suppressUntil = 0, scanTimer = null, ambiguous = false;
  let expected = null, started = false, focused = null, dead = false;
  let castStarted = false, encryptedSeen = false;
  let castResource = {}, castCapture = null;
  let capturedResource = false;
  let observedSizes = [], nestedFrame = null, nestedDocument = null, observedWrapper = null;
  let connected = !generic || main, offeredFrames = "", offeredAuto = null;
  const observedLoads = new Set();
  const observedRoots = new Map();
  const mutationOptions = { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "src", "controls", "slot"] };
  const scheduleScan = () => { if (!dead && scanTimer === null) scanTimer = setTimeout(scan, 200); };
  const wrapperChanges = legacyShell ? new MutationObserver(scheduleScan) : null;
  const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(scheduleScan) : null;
  const valid = (position, rate) => Number.isFinite(position) && position >= 0 && position <= 86400 && Number.isFinite(rate) && rate >= 0.25 && rate <= 2;
  const duration = () => Number.isFinite(video?.duration) && video.duration >= 0 && video.duration <= 86400 ? video.duration : 0;
  const media = () => ({ duration: duration(), volume: video.volume });
  const visible = (element) => {
    const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
    return element.isConnected && rect.width >= 120 && rect.height >= 60 && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
  };
  function parentOf(node) {
    if (!generic) return node.parentElement;
    if (node.assignedSlot) return node.assignedSlot;
    const root = node.parentNode;
    return node.parentElement ?? (root?.mode === "open" && root.host?.shadowRoot === root ? root.host : null);
  }
  function observeRoots(roots) {
    const events = ["playing", "pause", "slotchange"];
    for (const [root, observer] of observedRoots) if (!roots.has(root)) {
      observer.disconnect(); observedRoots.delete(root);
      for (const event of events) root.removeEventListener(event, scheduleScan, true);
    }
    for (const root of roots) if (!observedRoots.has(root)) {
      const observer = new MutationObserver(scheduleScan);
      observer.observe(root, mutationOptions); observedRoots.set(root, observer);
      for (const event of events) root.addEventListener(event, scheduleScan, true);
    }
  }
  // Only public DOM in this document. Never open a closed component or enter a frame.
  // Refuse partial selections when a page exceeds our inspection budget.
  function inspectPage(watch = false) {
    if (!generic) return null;
    const roots = new Set(), guarded = new Set(), videos = [], frames = [];
    const queue = document.documentElement ? [document.documentElement] : [];
    let complete = true;
    for (let i = 0; i < queue.length && complete; i++) {
      const node = queue[i];
      if (node instanceof HTMLVideoElement) videos.push(node);
      else if (node.tagName === "IFRAME") frames.push(node);
      if (videos.length > 64 || frames.length > 128) { complete = false; break; }
      const root = node.shadowRoot;
      if (root?.mode === "open" && root.host === node) {
        if (roots.size >= 48) { complete = false; break; }
        roots.add(root);
      }
      for (const tree of [node, roots.has(root) ? root : null]) {
        if (!tree) continue;
        const children = tree.children;
        if (queue.length + children.length > 8192) { complete = false; break; }
        for (let j = 0; j < children.length; j++) queue.push(children[j]);
      }
    }
    if (watch) observeRoots(roots);
    // Mark every ancestor of a frame or another video, including shadow hosts.
    // A hidden verification frame must not be concealed by our own sibling styles.
    for (let node of [...frames, ...videos]) {
      let depth = 0;
      while (node && depth++ < 64) { guarded.add(node); node = parentOf(node); }
      if (node) complete = false;
    }
    return { complete, guarded, videos: complete ? videos : [], frames: complete ? frames : [] };
  }
  function frameOrigin(value) {
    if (typeof value !== "string" || !value || value.length > 8192) return null;
    try {
      const address = new URL(value, document.baseURI || location.origin);
      if (address.protocol !== "https:" || address.username || address.password || address.port || address.pathname.startsWith("/recaptcha/")) return null;
      if (/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|googlevideo\.com|ytimg\.com|challenges\.cloudflare\.com|recaptcha\.net|hcaptcha\.com|makel196\.github\.io)$/i.test(address.hostname)) return null;
      return address.origin;
    } catch { return null; }
  }
  function visibleEmbed(item) {
    const rect = item.getBoundingClientRect();
    return visible(item) && verificationVisible(item) && rect.width >= 200 && rect.height >= 110;
  }
  function choices(frames) {
    const choices = [];
    if (frames.length > 128) return choices;
    for (const outer of frames) {
      if (!visibleEmbed(outer)) continue;
      const wrapper = knownWrapper(outer.getAttribute("src"));
      let inner = [outer];
      if (wrapper) {
        try { inner = Array.from(outer.contentDocument?.querySelectorAll("iframe") ?? []); }
        catch { continue; }
      }
      if (inner.length > 128) continue;
      for (const item of inner) {
        const src = item.getAttribute("src");
        if (item.getAttribute("srcdoc") !== null || !visibleEmbed(item) || legacyShell && directEmbed(src)) continue;
        const origin = frameOrigin(src);
        if (!origin || legacyShell && (playerOrigins.includes(origin) || /hdfilmcehennemi\.(?:nl|mobi)\./.test(origin))) continue;
        choices.push({ outer, item, origin });
      }
    }
    // A choice is by origin, never by an opaque stream URL or an arbitrary frame index.
    // One site's clearly largest frame is its player; equal frames remain ambiguous.
    const area = ({ item }) => { const rect = item.getBoundingClientRect(); return rect.width * rect.height; };
    return choices.filter(entry => choices.every(other => {
      if (other === entry || other.origin !== entry.origin) return true;
      entry.repeated = true;
      return area(entry) >= area(other) * 1.5;
    })).slice(0, 8);
  }
  // The only full-screen capable embed on a page without another player needs no menu.
  // Several players, a page video or a verification step still wait for the viewer's choice.
  function onlyPlayer(entries, frames, scope) {
    if (entries.length !== 1 || entries[0].repeated || scope?.videos.length ||
        frames.some(item => visible(item) && (directEmbed(item.getAttribute("src")) || knownWrapper(item.getAttribute("src"))))) return null;
    const { item, origin } = entries[0];
    if (item.getAttribute("allowfullscreen") == null && !/(^|[\s;])fullscreen\b/.test(item.getAttribute("allow") ?? "")) return null;
    return verificationFrames(document.documentElement, scope ?? { frames }).some(verificationVisible) ? null : origin;
  }
  function offerEmbeds(frames, scope) {
    const entries = choices(frames), unique = entries.map(entry => entry.origin), auto = onlyPlayer(entries, frames, scope);
    if (offeredFrames !== unique.join(" ") || offeredAuto !== auto) {
      offeredFrames = unique.join(" "); offeredAuto = auto;
      post("embeds", { document: pickerId, origins: unique, ...(auto ? { auto } : {}) });
    }
    return frames;
  }
  function notifyFrame(target, state) {
    if ((!generic && !picked) || !target) return;
    try { (picked?.item ?? target).contentWindow?.postMessage("adse-player:" + state, picked?.origin ?? embedOrigin); } catch { /* Frame navigated. */ }
  }
  function directEmbed(value) {
    if (generic) return embedded && frameOrigin(value) === embedOrigin;
    if (typeof value !== "string" || value.length > 2048 || !/^https:\/\/(?:www\.)?hdfilmcehennemi\.mobi\//.test(value)) return false;
    try {
      const address = new URL(value);
      return playerOrigins.includes(address.origin) && !address.username && !address.password && !address.port && !address.hash && /^\/video\/embed\/[^/]+\/?$/.test(address.pathname);
    } catch { return false; }
  }
  function knownWrapper(value) {
    if (generic) return false;
    if (typeof value !== "string" || !/^(?:https:\/\/(?:www\.)?hdfilmcehennemi\.nl)?\/__hdc\/c\/[a-f0-9]{64}\/$/.test(value)) return false;
    try { return new URL(value, location.origin).origin === location.origin; } catch { return false; }
  }
  function wrapperContents(target) {
    if (picked && picked.outer === target) {
      const wrapped = picked.item !== target;
      return { doc: wrapped ? picked.item.ownerDocument : null, frame: wrapped ? picked.item : null,
        possible: wrapped ? [picked.item] : [], invalid: !picked.item.isConnected };
    }
    if (!target || !knownWrapper(target.getAttribute("src"))) return { doc: null, frame: null, possible: [], invalid: false };
    let doc = null;
    try { doc = target.contentDocument; } catch { /* Normal SOP keeps a redirected cross-origin player opaque. */ }
    if (!doc) return { doc: null, frame: null, possible: [], invalid: false };
    try {
      const possible = Array.from(doc.querySelectorAll("iframe")).filter(item => directEmbed(item.getAttribute("src")));
      const candidates = possible.filter(visible);
      return { doc, frame: candidates.length === 1 ? candidates[0] : null, possible, invalid: candidates.length !== 1 };
    } catch { return { doc, frame: null, possible: [], invalid: true }; }
  }
  function observeSizes(elements) {
    if (!sizes || elements.length === observedSizes.length && elements.every((element, index) => element === observedSizes[index])) return;
    sizes.disconnect(); observedSizes = elements;
    for (const element of observedSizes) sizes.observe(element);
  }
  function observeLoads(elements) {
    for (const element of observedLoads) if (!elements.includes(element)) { element.removeEventListener("load", scheduleScan); observedLoads.delete(element); }
    for (const element of elements) if (!observedLoads.has(element)) { element.addEventListener("load", scheduleScan); observedLoads.add(element); }
  }
  function restore() {
    const previous = focused;
    focused = null;
    if (!previous) return;
    for (const entry of previous.styles.reverse()) {
      try {
        for (const [name, value, priority] of entry.properties) {
          if (value) entry.element.style.setProperty(name, value, priority);
          else entry.element.style.removeProperty(name);
        }
        if (entry.empty && entry.element.style.length === 0) entry.element.removeAttribute("style");
      } catch { /* A detached site node must not prevent restoration of the rest. */ }
    }
    if (previous.video) { try {
      previous.video.controls = previous.controls;
      if (previous.controlsAttribute !== null) previous.video.setAttribute("controls", previous.controlsAttribute);
      else if (!previous.controls) previous.video.removeAttribute("controls");
    } catch { /* Renderer is leaving. */ } }
  }
  function verificationFrames(element, scope) {
    const frames = scope?.frames ?? [...(element.tagName?.toLowerCase() === "iframe" ? [element] : []), ...Array.from(element.querySelectorAll?.("iframe") ?? [])];
    if (frames.length > 128) throw new Error("Too many frames");
    return frames.filter(item => {
      try { const address = new URL(item.getAttribute("src"), location.origin); return address.protocol === "https:" && (address.hostname === "challenges.cloudflare.com" || /(^|\.)(recaptcha\.net|hcaptcha\.com)$/.test(address.hostname) || address.pathname.startsWith("/recaptcha/")); }
      catch { return false; }
    });
  }
  function verificationVisible(element) {
    const rect = element.getBoundingClientRect();
    if (!element.isConnected || rect.width <= 0 || rect.height <= 0) return false;
    let node = element, depth = 0;
    while (node && depth++ < 32) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0" || node.getAttribute("hidden") !== null) return false;
      node = parentOf(node);
    }
    return true;
  }
  function siblings(items) {
    const branches = new Set();
    for (const item of items) {
      let selected = item.target;
      for (const parent of item.parents) {
        const root = selected.parentNode;
        const children = root?.mode === "open" && root.host === parent ? root.children
          : selected.assignedSlot === parent ? parent.assignedElements() : parent.children ?? [];
        if (children.length > 128) throw new Error("Too many player siblings");
        for (const child of children) if (child !== selected && !["HEAD", "SCRIPT", "STYLE", "LINK", "META", "TEMPLATE", "NOSCRIPT"].includes(child.tagName?.toUpperCase())) branches.add(child);
        selected = parent;
      }
    }
    if (branches.size > 256) throw new Error("Too many player branches");
    return [...branches];
  }
  function containsOtherPlayer(element) {
    if (element.tagName?.toLowerCase() === "video" || element.querySelectorAll?.("video").length) return true;
    const frames = [...(element.tagName?.toLowerCase() === "iframe" ? [element] : []), ...Array.from(element.querySelectorAll?.("iframe") ?? [])];
    return frames.some(item => directEmbed(item.getAttribute("src")) || knownWrapper(item.getAttribute("src")));
  }
  function protectedBranch(branch, scope) {
    return scope ? scope.guarded.has(branch) : verificationFrames(branch).length || containsOtherPlayer(branch);
  }
  function verifyPresentation(record, scope) {
    if (scope && !scope.complete) return false;
    for (const item of record.items) {
      if (!item.target.isConnected || verificationFrames(item.doc.documentElement, scope).some(verificationVisible)) return false;
      let child = item.target;
      for (const parent of item.parents) { if (parentOf(child) !== parent) return false; child = parent; }
    }
    // Never let an inserted verification widget stay hidden under our own sibling presentation.
    if (record.styles.some(entry => entry.values.display === "none" && protectedBranch(entry.element, scope))) return false;
    return true;
  }
  function maintainFocus(scope) {
    const record = focused;
    if (!record) return true;
    try {
      if (!verifyPresentation(record, scope)) return false;
      for (const branch of siblings(record.items)) {
        if (protectedBranch(branch, scope) || record.styles.some(entry => entry.element === branch && entry.values.display === "none")) continue;
        record.style(branch, { display: "none" });
      }
      // Responsive site code can overwrite a focused layout during the native inline resize.
      // Reapply the desired properties without replacing their original restoration baseline.
      const desired = new Map();
      for (const entry of record.styles) desired.set(entry.element, { ...desired.get(entry.element), ...entry.values });
      for (const [element, values] of desired) for (const [name, value] of Object.entries(values)) {
        if (element.style.getPropertyValue(name) !== value || element.style.getPropertyPriority(name) !== "important") element.style.setProperty(name, value, "important");
      }
      if (record.video && record.video.controls) record.video.controls = false;
      return true;
    } catch { return false; }
  }
  function focus(target) {
    if (!target?.isConnected || !shell && (!announced || !started || target !== video)) { restore(); return false; }
    restore();
    const targets = [{ target, doc: document }];
    if (shell) {
      const inner = wrapperContents(target);
      if (inner.invalid) return false;
      if (inner.frame) targets.push({ target: inner.frame, doc: inner.doc });
    }
    for (const item of targets) {
      item.parents = [];
      for (let node = parentOf(item.target); node && item.parents.length < 32; node = parentOf(node)) {
        item.parents.push(node);
        if (node === item.doc.documentElement) break;
      }
      if (!item.parents.includes(item.doc.body) || item.parents.at(-1) !== item.doc.documentElement) return false;
    }
    const record = { target, items: targets, styles: [], video: shell ? null : video, controls: shell ? false : video.controls, controlsAttribute: shell ? null : video.getAttribute("controls") };
    function style(element, values) {
      if (record.styles.length >= 512) throw new Error("Too many presentation changes");
      if (!element.style || typeof element.style.setProperty !== "function") throw new Error("Unsupported layout");
      const properties = Object.keys(values).map(name => [name, element.style.getPropertyValue(name), element.style.getPropertyPriority(name)]);
      record.styles.push({ element, properties, values, empty: element.getAttribute("style") === null });
      for (const [name, value] of Object.entries(values)) element.style.setProperty(name, value, "important");
    }
    record.style = style;
    try {
      const scope = inspectPage();
      if (!verifyPresentation(record, scope)) return false;
      const branches = siblings(targets).filter(branch => !protectedBranch(branch, scope));
      focused = record;
      // Isolate only the selected player's ancestor path, preserving each original style.
      // No site node is moved or removed and verification branches are never concealed.
      for (const branch of branches) style(branch, { display: "none" });
      for (const item of targets) {
        for (const parent of item.parents) style(parent, {
          position: "static", transform: "none", filter: "none", perspective: "none", contain: "none",
          overflow: "visible", "clip-path": "none", clip: "auto", "max-width": "none", "max-height": "none",
          margin: "0", padding: "0", border: "0", "z-index": "auto",
        });
        for (const element of [item.doc.documentElement, item.doc.body]) style(element, {
          width: "100%", height: "100%", "min-width": "0", "min-height": "0", overflow: "hidden", "background-color": "#000",
        });
        style(item.target, {
          position: "fixed", left: "0", top: "0", right: "auto", bottom: "auto", width: "100vw", height: "100vh",
          "min-width": "0", "min-height": "0", "max-width": "none", "max-height": "none", margin: "0", padding: "0",
          border: "0", "box-sizing": "border-box", "z-index": "2147483647", "object-fit": "contain", "background-color": "#000",
        });
      }
      if (!shell) video.controls = false;
      return true;
    } catch { restore(); return false; }
  }
  function send(type, terminal = false) {
    if (!video || !valid(video.currentTime, video.playbackRate) || !Number.isFinite(video.volume) || video.volume < 0 || video.volume > 1) return;
    if (type === "state" && !terminal && performance.now() < suppressUntil) return;
    post(type, { playing: !video.paused && !video.ended, position: video.currentTime, rate: video.playbackRate, ...media() });
  }
  function changed(event) {
    if (!video || dead) return;
    if ((focused || generic && main && pageOrigin === "https://adse-player.invalid") && (event?.type === "error" || video.error)) {
      if (focused) { restore(); started = false; announced = false; }
      post("media-error"); return;
    }
    if (["encrypted", "waitingforkey"].includes(event?.type)) { encryptedSeen = true; castCapture = null; invalidateCastResource(); return; }
    if (["loadstart", "emptied"].includes(event?.type)) { invalidateCastResource(); resetCastResource(); return; }
    // A silent autoplay preview must not take over the room before the person starts the player.
    if (generic && !started && !video.paused && window.navigator?.userActivation?.hasBeenActive === false) return;
    // A play event is intent only. A guest can sit at HAVE_METADATA while the first
    // frame is still buffering. Keep the original UI until a picture is available.
    const firstPicture = !started && !video.paused && !video.ended;
    if (firstPicture && (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0)) return;
    if (event?.type === "playing" && !video.paused && !video.ended) castStarted = true;
    if (!video.paused && !video.ended) started = true;
    if (!announced && video.readyState >= 1 && duration() > 0 && video.seekable?.length > 0 && valid(video.currentTime, video.playbackRate)) {
      announced = true; send("ready");
      // Players that create <video> on the first tap can already be playing when we attach.
      if (started && !video.paused && !video.ended) send("state");
      return;
    }
    if (!announced) return;
    if (firstPicture && event?.type !== "play" && !expected?.pending.has("play")) { send("state"); return; }
    if (event?.type === "ended") { send("state", true); return; }
    if (["durationchange", "volumechange"].includes(event?.type)) {
      if (Number.isFinite(video.volume) && video.volume >= 0 && video.volume <= 1) post("media", media());
      return;
    }
    if (!["play", "pause", "seeked", "ratechange"].includes(event?.type)) return;
    if (expected?.pending.has(event.type)) {
      // Consume each expected completion once, including a buffered delayed seek.
      // A new local pointer/key action clears this bounded set first.
      expected.pending.delete(event.type); return;
    }
    send("state");
  }
  const events = ["loadedmetadata", "loadeddata", "canplay", "durationchange", "volumechange", "progress", "play", "playing", "pause", "seeked", "ratechange", "ended", "encrypted", "waitingforkey", "loadstart", "emptied", "error"];
  function invalidateCastResource() {
    if (!capturedResource) return;
    capturedResource = false;
    post("cast-invalidated");
  }
  function resetCastResource() { castStarted = false; encryptedSeen = false; castResource = {}; castCapture = null; capturedResource = false; }
  function castVideoReady() {
    try {
      if (shell || !video?.isConnected || !announced || !started || !castStarted || encryptedSeen || video.mediaKeys ||
        video.readyState < 1 || !(video.seekable?.length > 0) || !valid(video.currentTime, video.playbackRate)) return false;
      const scope = inspectPage();
      if (focused && !verifyPresentation(focused, scope)) return false;
      if (document.documentElement && verificationFrames(document.documentElement, scope).some(verificationVisible)) return false;
      return selectedVideo(videoElements(scope)).selected === video;
    } catch { return false; }
  }
  // MediaSource-backed players use a phone-local blob: handle. Only ask a player
  // bound to this exact video for its documented current source, on Cast tap.
  // Never enumerate alternative URLs, inspect requests or relay player headers.
  function currentPlayerSource() {
    const container = video.closest?.(".video-js, .jwplayer");
    if (container) {
      const elements = container.querySelectorAll("video");
      if (elements.length !== 1 || elements[0] !== video) return null;
      if (container.classList.contains("video-js")) {
        const player = window.videojs?.getPlayer?.(container);
        if (!player || player.el?.() !== container) return null;
        const item = player.currentSource?.();
        if (!item || item.keySystems || item.drm || item.withCredentials) return null;
        return { url: item.src, type: item.type };
      }
      if (container.id && typeof window.jwplayer === "function") {
        const player = window.jwplayer(container.id);
        if (player?.getContainer?.() !== container) return null;
        const item = player.getPlaylistItem?.();
        if (!item || item.drm || item.sources?.length !== 1) return null;
        const playing = item.sources[0];
        if (playing?.drm || playing?.withCredentials) return null;
        return { url: playing?.file, type: playing?.type };
      }
    }
    const shaka = video.ui?.getControls?.()?.getPlayer?.();
    if (shaka?.getMediaElement?.() === video) {
      if (shaka.isLive?.() || shaka.isAudioOnly?.() || shaka.drmInfo?.()) return null;
      return { url: shaka.getAssetUri?.(), type: shaka.getManifestType?.() };
    }
    const hls = video.hls ?? window.hls;
    if (hls?.media === video) return { url: hls.url, type: "hls" };
    return null;
  }
  function playerAddress(item) {
    if (typeof item?.url !== "string" || !item.url || item.url.length > 4096 ||
        item.url.includes("#") || /[\s\\]/.test(item.url) || /^(?:https:)?\/\/[^/]*@/i.test(item.url)) return null;
    const url = new URL(item.url, video.baseURI ?? document.baseURI);
    if (url.protocol !== "https:" || url.username || url.password || url.href.length > 4096) return null;
    return url.href;
  }
  function castSource() {
    // The native host requests this once from a real Cast action. Ordinary observation
    // and playback never read a media address or copy headers, cookies or credentials.
    try {
      if (!castVideoReady()) return { url: null };
      const activeUrl = video.currentSrc;
      const local = typeof activeUrl === "string" && activeUrl.startsWith("blob:");
      if (local && new URL(activeUrl).origin !== location.origin) return { url: null };
      const exposed = local ? currentPlayerSource() : null;
      const selected = local ? playerAddress(exposed) : activeUrl;
      if (typeof selected !== "string" || !selected || selected.length > 4096 || selected.includes("#") || !/^https:\/\//i.test(selected) || /^https:\/\/[^/]*@/i.test(selected)) return { url: null };
      const address = new URL(selected);
      if (address.protocol !== "https:" || !address.hostname || address.username || address.password || address.hash || address.href.length > 4096) return { url: null };
      const types = { "video/mp4": "video/mp4", "video/webm": "video/webm", "video/ogg": "video/ogg", "application/x-mpegurl": "application/x-mpegURL", "application/vnd.apple.mpegurl": "application/x-mpegURL", "application/dash+xml": "application/dash+xml" };
      const knownType = value => {
        const type = typeof value === "string" ? value.split(";")[0].trim().toLowerCase() : "";
        return Object.hasOwn(types, type) ? types[type] : null;
      };
      const playerType = item => {
        const alias = { hls: "application/x-mpegURL", dash: "application/dash+xml", mp4: "video/mp4", webm: "video/webm" };
        const type = typeof item?.type === "string" ? item.type.toLowerCase() : "";
        return Object.hasOwn(alias, type) ? alias[type] : knownType(type);
      };
      const declaredType = element => knownType(element.getAttribute?.("type"));
      let declared = local ? playerType(exposed) : declaredType(video);
      if (!local && !declared) {
        const sources = video.querySelectorAll?.("source") ?? [];
        if (sources.length > 32) return { url: null };
        const matches = new Set();
        for (const source of sources) {
          if (source.parentElement !== video) continue;
          const candidate = source.getAttribute?.("src");
          if (typeof candidate !== "string" || !candidate || candidate.length > 4096) continue;
          try {
            if (new URL(candidate, video.baseURI ?? document.baseURI).href !== address.href) continue;
            const mime = declaredType(source); if (mime) matches.add(mime);
          } catch { /* An unselected or malformed source cannot provide the selected media type. */ }
        }
        if (matches.size > 1) return { url: null };
        declared = matches.values().next().value ?? null;
      }
      const extension = address.pathname.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
      const extensions = { mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogg: "video/ogg", ogv: "video/ogg", m3u8: "application/x-mpegURL", mpd: "application/dash+xml" };
      let mime = declared ?? (Object.hasOwn(extensions, extension) ? extensions[extension] : null);
      if (!mime && !local) {
        const item = currentPlayerSource();
        if (playerAddress(item) === address.href) mime = playerType(item);
      }
      if (!mime) return { url: null };
      return { url: address.href, position: video.currentTime, duration: duration(), rate: video.playbackRate, playing: !video.paused && !video.ended, mime };
    } catch { return { url: null }; }
  }
  function videoElements(scope) {
    if (scope) return scope.videos;
    const container = document.getElementById("videoplayer");
    const known = container instanceof HTMLVideoElement ? [container] : Array.from(container?.querySelectorAll("video") ?? []).slice(0, 64);
    if (known.length || window.navigator?.userActivation?.hasBeenActive !== true) return known;
    // Some versions of a known embed create the video outside #videoplayer after Play.
    const videos = Array.from(document.querySelectorAll?.("video") ?? []);
    return videos.length <= 64 ? videos.filter(item => item === video || !item.paused && !item.ended) : [];
  }
  function selectedVideo(elements) {
    const candidates = elements.filter(item => item instanceof HTMLVideoElement && visible(item) && (!generic || verificationVisible(item)));
    if (generic && candidates.length > 1) {
      const playing = candidates.filter(item => !item.paused && !item.ended);
      if (playing.length === 1) return { selected: playing[0], ambiguous: false };
      if (playing.length === 0 && focused && candidates.includes(video)) return { selected: video, ambiguous: false };
    }
    return { selected: candidates.length === 1 ? candidates[0] : null, ambiguous: candidates.length > 1 };
  }
  function clearVideo() {
    if (!video) return;
    restore();
    for (const event of events) video.removeEventListener(event, changed);
    post("gone");
    video = null; announced = false; started = false; expected = null;
    resetCastResource(); documentId = randomId();
  }
  function clearFrame() {
    if (!frame) return;
    restore(); notifyFrame(frame, "stop"); post("shell-gone");
    frame = null; nestedFrame = null; nestedDocument = null; documentId = randomId();
  }
  function releasePick() {
    clearFrame();
    picked = null; shell = legacyShell; offeredFrames = ""; offeredAuto = null;
    post("embed-gone", { document: pickerId });
    scheduleScan();
  }
  function pickEmbed(origin) {
    const scope = inspectPage();
    const frames = scope?.frames ?? Array.from(document.querySelectorAll("iframe"));
    const match = choices(frames).find(entry => entry.origin === origin);
    if (!match || verificationFrames(document.documentElement, scope).some(verificationVisible)) {
      releasePick();
      return;
    }
    // Only a native picker action can refresh this existing iframe. Its path, query
    // and the rest of the site's current selection never leave this document.
    clearVideo(); clearFrame();
    picked = match; shell = true;
    try {
      const src = match.item.getAttribute("src");
      if (!match.item.isConnected || frameOrigin(src) !== origin) return releasePick();
      match.item.setAttribute("src", src);
      scan();
    } catch { releasePick(); }
  }
  function scan() {
    scanTimer = null;
    if (dead || !connected) return;
    const scope = inspectPage(true);
    if (shell) {
      const frames = scope?.frames ?? Array.from(document.querySelectorAll?.("iframe") ?? []);
      if (legacyShell && !picked && !focused) offerEmbeds(frames, scope);
      if (picked && (!frames.includes(picked.outer) || !picked.item.isConnected ||
        !visible(picked.outer) || !visible(picked.item) || frameOrigin(picked.item.getAttribute("src")) !== picked.origin ||
        picked.item !== picked.outer && picked.outer.contentDocument !== picked.item.ownerDocument)) return releasePick();
      const possible = picked ? [picked.outer] : frames.filter(item => directEmbed(item.getAttribute("src")) || knownWrapper(item.getAttribute("src")));
      const candidates = possible.filter(visible);
      const outer = candidates.length === 1 ? candidates[0] : null;
      const inner = wrapperContents(outer);
      if (wrapperChanges && inner.doc !== observedWrapper) {
        wrapperChanges.disconnect(); observedWrapper = inner.doc;
        if (observedWrapper) wrapperChanges.observe(observedWrapper, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "src"] });
      }
      const observed = legacyShell && !picked ? frames.slice(0,128) : possible;
      observeSizes([...observed, ...inner.possible]);
      observeLoads([...observed, ...inner.possible]);
      const selected = inner.invalid ? null : outer;
      if (frame === selected && frame?.isConnected && nestedFrame === inner.frame && nestedDocument === inner.doc) {
        if (focused && !maintainFocus(scope)) clearFrame();
        return;
      }
      clearFrame();
      frame = selected; nestedFrame = inner.frame; nestedDocument = inner.doc; documentId = randomId();
      if (frame) { post("shell-ready"); notifyFrame(frame, "start"); }
      return;
    }
    const elements = videoElements(scope);
    const container = generic ? null : document.getElementById("videoplayer");
    const possibleFrames = generic && main && !focused ? offerEmbeds(scope.frames, scope) : [];
    observeSizes([...(container && !(container instanceof HTMLVideoElement) ? [container] : []), ...elements, ...possibleFrames]);
    const { selected, ambiguous: multiple } = selectedVideo(elements);
    if (video === selected && video?.isConnected) {
      if (focused && !maintainFocus(scope)) clearVideo();
      return;
    }
    clearVideo();
    video = selected; announced = false; expected = null; started = false; resetCastResource(); documentId = randomId();
    if (multiple && !ambiguous) post("ambiguous");
    ambiguous = multiple;
    if (video) {
      for (const event of events) video.addEventListener(event, changed);
      if (!video.paused && !video.ended && video.readyState >= 3) castStarted = true;
      changed();
    }
  }
  bridge.onmessage = (event) => {
    if (dead || !connected || typeof event.data !== "string" || event.data.length > 512) return;
    let command; try { command = JSON.parse(event.data); } catch { return; }
    if (!command || command.generation !== generation ||
      !Number.isSafeInteger(command.serial) || command.serial < 1 || command.serial < serial || command.serial > 2147483647) return;
    if (command.command === "select-embed") {
      if (!main || picked || focused || embedded || command.document !== pickerId || Object.keys(command).length !== 5 ||
          command.serial <= serial || !offeredFrames.split(" ").includes(command.origin) || !command.origin) return;
      serial = command.serial;
      pickEmbed(command.origin);
      return;
    }
    if (command.document !== documentId) return;
    if (command.command === "cast-source") {
      if (Object.keys(command).length !== 4 || command.serial <= serial) return;
      serial = command.serial;
      castCapture = null;
      const source = castSource();
      if (source.url) { castCapture = { video, resource: castResource }; capturedResource = true; }
      post("cast-source", { serial, ...source });
      return;
    }
    if (command.command === "cast-pause") {
      if (Object.keys(command).length !== 4 || command.serial <= serial) return;
      serial = command.serial;
      const captured = castCapture; castCapture = null;
      let paused = false;
      if (captured?.video === video && captured.resource === castResource && castVideoReady()) {
        suppressUntil = performance.now() + 1500;
        expected = { serial, playing: false, position: video.currentTime, rate: video.playbackRate, at: performance.now(), pending: new Set(["pause"]) };
        try { video.pause(); paused = video.paused === true; } catch { /* The native host will keep phone playback on failure. */ }
      }
      post("cast-paused", { serial, paused });
      return;
    }
    if (command.command === "present") {
      if (Object.keys(command).length !== 5 || !["player", "page"].includes(command.mode)) return;
      serial = command.serial;
      let active = false;
      if (command.mode === "page") restore(); else active = focus(shell ? frame : video);
      post("presentation", { serial, mode: command.mode, focused: active });
      return;
    }
    if (shell || !video || !["play", "pause", "seek", "rate", "volume"].includes(command.command)) return;
    const withValue = ["seek", "rate", "volume"].includes(command.command);
    const unmute = command.command === "volume" && command.unmute === true;
    if (Object.keys(command).length !== (withValue ? unmute ? 6 : 5 : 4) || withValue && (typeof command.value !== "number" || !Number.isFinite(command.value))) return;
    if (command.command === "seek" && (command.value < 0 || command.value > 86400) ||
      command.command === "rate" && (command.value < 0.25 || command.value > 2) ||
      command.command === "volume" && (command.value < 0 || command.value > 1)) return;
    serial = command.serial;
    if (command.command === "volume") {
      try { video.volume = command.value; if (unmute) video.muted = false; } catch { post("blocked"); }
      return;
    }
    suppressUntil = performance.now() + 1500;
    if (!expected || expected.serial !== serial) expected = { serial, playing: !video.paused, position: video.currentTime, rate: video.playbackRate, at: performance.now(), pending: new Set() };
    try {
      if (command.command === "rate") { expected.rate = command.value; expected.pending.add("ratechange"); video.playbackRate = command.value; }
      else if (command.command === "seek") { expected.position = command.value; expected.pending.add("seeked"); if (Math.abs(video.currentTime - command.value) > 0.7) video.currentTime = command.value; }
      else if (command.command === "pause") { expected.playing = false; expected.pending.add("pause"); video.pause(); }
      else {
        expected.playing = true; expected.pending.add("play");
        const target = video, acceptedSerial = serial, acceptedDocument = documentId;
        const attempt = target.play();
        if (attempt?.catch) attempt.catch(() => {
          if (video === target && serial === acceptedSerial && documentId === acceptedDocument) post("blocked");
        });
      }
    } catch { post("blocked"); }
  };
  new MutationObserver(scheduleScan).observe(document, mutationOptions);
  if (main) {
    window.addEventListener("message", event => {
      if (!dead && frame && event.origin === (picked?.origin ?? embedOrigin) &&
          event.source === (picked?.item ?? frame).contentWindow && event.data === "adse-player:ready") notifyFrame(frame, "start");
    });
  }
  if (generic || !shell) {
    window.addEventListener("load", scheduleScan);
    window.addEventListener("pointerdown", scheduleScan, true);
    document.addEventListener("playing", scheduleScan, true);
    document.addEventListener("pause", scheduleScan, true);
    if (embedded && !main) {
      window.addEventListener("message", event => {
        if (dead || event.origin !== pageOrigin || event.source !== window.top) return;
        if (event.data === "adse-player:start" && !connected) { connected = true; scan(); }
        else if (event.data === "adse-player:stop" && connected) {
          connected = false; observeRoots(new Set());
          clearVideo();
        }
      });
      window.top.postMessage("adse-player:ready", pageOrigin);
    }
  }
  document.addEventListener("DOMContentLoaded", scan);
  window.addEventListener("resize", scheduleScan);
  window.addEventListener("pointerdown", () => { suppressUntil = 0; expected = null; }, true);
  window.addEventListener("keydown", () => { suppressUntil = 0; expected = null; }, true);
  window.addEventListener("pagehide", () => {
    if (dead) return;
    restore(); if (shell && frame) post("shell-gone"); else if (video) post("gone");
    dead = true; castCapture = null; sizes?.disconnect(); wrapperChanges?.disconnect();
    observeRoots(new Set());
    for (const element of observedLoads) element.removeEventListener("load", scheduleScan);
    observedLoads.clear();
  });
  scan();
})();
