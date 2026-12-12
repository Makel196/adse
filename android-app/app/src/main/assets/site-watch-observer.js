(() => {
  "use strict";
  const generation = "__ADSE_GENERATION__";
  const playerOrigins = ["https://hdfilmcehennemi.mobi", "https://www.hdfilmcehennemi.mobi"];
  const shell = ["https://hdfilmcehennemi.nl", "https://www.hdfilmcehennemi.nl"].includes(location.origin);
  if (!playerOrigins.includes(location.origin) && !(shell && window.top === window)) return;
  const bridge = window.adseSitePlayer;
  if (!bridge || typeof bridge.postMessage !== "function" || !crypto?.getRandomValues) return;
  const post = (type, fields = {}) => bridge.postMessage(JSON.stringify({ generation, document: documentId, type, ...fields }));
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
  let documentId = randomId();
  let video = null, frame = null, announced = false, serial = 0, suppressUntil = 0, scanTimer = null, ambiguous = false;
  let expected = null, started = false, focused = null, dead = false;
  let observedSizes = [], nestedFrame = null, nestedDocument = null, observedWrapper = null;
  const observedLoads = new Set();
  const scheduleScan = () => { if (!dead && scanTimer === null) scanTimer = setTimeout(scan, 200); };
  const wrapperChanges = shell ? new MutationObserver(scheduleScan) : null;
  const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(scheduleScan) : null;
  const valid = (position, rate) => Number.isFinite(position) && position >= 0 && position <= 86400 && Number.isFinite(rate) && rate >= 0.25 && rate <= 2;
  const duration = () => Number.isFinite(video?.duration) && video.duration >= 0 && video.duration <= 86400 ? video.duration : 0;
  const media = () => ({ duration: duration(), volume: video.volume });
  const visible = (element) => {
    const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
    return element.isConnected && rect.width >= 120 && rect.height >= 60 && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
  };
  function directEmbed(value) {
    if (typeof value !== "string" || value.length > 2048 || !/^https:\/\/(?:www\.)?hdfilmcehennemi\.mobi\//.test(value)) return false;
    try {
      const address = new URL(value);
      return playerOrigins.includes(address.origin) && !address.username && !address.password && !address.port && !address.hash && /^\/video\/embed\/[^/]+\/?$/.test(address.pathname);
    } catch { return false; }
  }
  function knownWrapper(value) {
    if (typeof value !== "string" || !/^(?:https:\/\/(?:www\.)?hdfilmcehennemi\.nl)?\/__hdc\/c\/[a-f0-9]{64}\/$/.test(value)) return false;
    try { return new URL(value, location.origin).origin === location.origin; } catch { return false; }
  }
  function wrapperContents(target) {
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
    if (previous.video) { try { previous.video.controls = previous.controls; } catch { /* Renderer is leaving. */ } }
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
      for (let node = item.target.parentElement; node && item.parents.length < 32; node = node.parentElement) {
        item.parents.push(node);
        if (node === item.doc.documentElement) break;
      }
      if (!item.parents.includes(item.doc.body) || item.parents.at(-1) !== item.doc.documentElement) return false;
    }
    const record = { target, styles: [], video: shell ? null : video, controls: shell ? false : video.controls };
    focused = record;
    function style(element, values) {
      if (!element.style || typeof element.style.setProperty !== "function") throw new Error("Unsupported layout");
      const properties = Object.keys(values).map(name => [name, element.style.getPropertyValue(name), element.style.getPropertyPriority(name)]);
      record.styles.push({ element, properties, empty: element.getAttribute("style") === null });
      for (const [name, value] of Object.entries(values)) element.style.setProperty(name, value, "important");
    }
    try {
      // Change only the selected player and its ancestor layout; no site node is moved or removed.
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
    if (!video.paused && !video.ended) started = true;
    if (!announced && video.readyState >= 1 && duration() > 0 && video.seekable?.length > 0 && valid(video.currentTime, video.playbackRate)) {
      announced = true; send("ready"); return;
    }
    if (!announced) return;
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
  const events = ["loadedmetadata", "canplay", "durationchange", "volumechange", "progress", "play", "pause", "seeked", "ratechange", "ended"];
  function scan() {
    scanTimer = null;
    if (dead) return;
    if (shell) {
      const possible = Array.from(document.querySelectorAll?.("iframe") ?? []).filter(item => directEmbed(item.getAttribute("src")) || knownWrapper(item.getAttribute("src")));
      const candidates = possible.filter(visible);
      const outer = candidates.length === 1 ? candidates[0] : null;
      const inner = wrapperContents(outer);
      if (wrapperChanges && inner.doc !== observedWrapper) {
        wrapperChanges.disconnect(); observedWrapper = inner.doc;
        if (observedWrapper) wrapperChanges.observe(observedWrapper, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "src"] });
      }
      observeSizes([...possible, ...inner.possible]);
      observeLoads([...possible, ...inner.possible]);
      const selected = inner.invalid ? null : outer;
      if (frame === selected && frame?.isConnected && nestedFrame === inner.frame && nestedDocument === inner.doc) return;
      if (frame) { restore(); post("shell-gone"); }
      frame = selected; nestedFrame = inner.frame; nestedDocument = inner.doc; documentId = randomId();
      if (frame) post("shell-ready");
      return;
    }
    const container = document.getElementById("videoplayer");
    const elements = container instanceof HTMLVideoElement ? [container] : Array.from(container?.querySelectorAll("video") ?? []);
    observeSizes(container ? container instanceof HTMLVideoElement ? elements : [container, ...elements] : []);
    const candidates = elements.filter(item => item instanceof HTMLVideoElement && visible(item));
    const selected = candidates.length === 1 ? candidates[0] : null;
    if (video === selected && video?.isConnected) return;
    if (video) { restore(); for (const event of events) video.removeEventListener(event, changed); post("gone"); }
    video = selected; announced = false; expected = null; started = false; documentId = randomId();
    if (candidates.length > 1 && !ambiguous) post("ambiguous");
    ambiguous = candidates.length > 1;
    if (video) { for (const event of events) video.addEventListener(event, changed); changed(); }
  }
  bridge.onmessage = (event) => {
    if (dead || typeof event.data !== "string" || event.data.length > 512) return;
    let command; try { command = JSON.parse(event.data); } catch { return; }
    if (!command || command.generation !== generation || command.document !== documentId ||
      !Number.isSafeInteger(command.serial) || command.serial < 1 || command.serial < serial || command.serial > 2147483647) return;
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
  new MutationObserver(scheduleScan).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "src"] });
  document.addEventListener("DOMContentLoaded", scan);
  window.addEventListener("resize", scheduleScan);
  window.addEventListener("pointerdown", () => { suppressUntil = 0; expected = null; }, true);
  window.addEventListener("keydown", () => { suppressUntil = 0; expected = null; }, true);
  window.addEventListener("pagehide", () => {
    if (dead) return;
    restore(); if (shell && frame) post("shell-gone"); else if (video) post("gone");
    dead = true; sizes?.disconnect(); wrapperChanges?.disconnect();
    for (const element of observedLoads) element.removeEventListener("load", scheduleScan);
    observedLoads.clear();
  });
  scan();
})();
