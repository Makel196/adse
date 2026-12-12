(() => {
  "use strict";
  const generation = "__ADSE_GENERATION__";
  if (!["https://hdfilmcehennemi.mobi", "https://www.hdfilmcehennemi.mobi"].includes(location.origin)) return;
  const bridge = window.adseSitePlayer;
  if (!bridge || typeof bridge.postMessage !== "function" || !crypto?.getRandomValues) return;
  const post = bridge.postMessage.bind(bridge);
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
  let documentId = randomId();
  let video = null, announced = false, serial = 0, suppressUntil = 0, scanTimer = null, ambiguous = false;
  let expected = null;
  let observedSizes = [];
  const scheduleScan = () => { if (scanTimer === null) scanTimer = setTimeout(scan, 200); };
  const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(scheduleScan) : null;
  const valid = (position, rate) => Number.isFinite(position) && position >= 0 && position <= 86400 && Number.isFinite(rate) && rate >= 0.25 && rate <= 2;
  function send(type) {
    if (!video || !valid(video.currentTime, video.playbackRate)) return;
    if (type === "state" && performance.now() < suppressUntil) return;
    post(JSON.stringify({ generation, document: documentId, type, playing: !video.paused, position: video.currentTime, rate: video.playbackRate }));
  }
  function changed(event) {
    if (!video) return;
    if (!announced && video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0 && video.duration <= 86400 &&
      video.seekable?.length > 0 && valid(video.currentTime, video.playbackRate)) {
      announced = true; send("ready"); return;
    }
    if (!announced) return;
    if (!["play", "pause", "seeked", "ratechange"].includes(event?.type)) return;
    if (expected?.pending.has(event?.type)) {
      // Consume each expected completion once, including a buffered delayed seek.
      // A new local pointer/key action clears this bounded set first.
      expected.pending.delete(event.type); return;
    }
    send("state");
  }
  const events = ["loadedmetadata", "canplay", "durationchange", "progress", "play", "pause", "seeked", "ratechange"];
  function scan() {
    scanTimer = null;
    const container = document.getElementById("videoplayer");
    const elements = container instanceof HTMLVideoElement ? [container] : Array.from(container?.querySelectorAll("video") ?? []);
    const nextSizes = container ? container instanceof HTMLVideoElement ? elements : [container, ...elements] : [];
    if (sizes && (nextSizes.length !== observedSizes.length || nextSizes.some((element, index) => element !== observedSizes[index]))) {
      sizes.disconnect(); observedSizes = nextSizes;
      for (const element of observedSizes) sizes.observe(element);
    }
    const candidates = elements.filter((item) => {
      const rect = item.getBoundingClientRect(), style = getComputedStyle(item);
      return item instanceof HTMLVideoElement && item.isConnected && rect.width >= 120 && rect.height >= 60 &&
        style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
    });
    const selected = candidates.length === 1 ? candidates[0] : null;
    if (video === selected && video?.isConnected) return;
    if (video) {
      for (const event of events) video.removeEventListener(event, changed);
      post(JSON.stringify({ generation, document: documentId, type: "gone" }));
    }
    video = selected; announced = false; expected = null; documentId = randomId();
    if (candidates.length > 1 && !ambiguous) post(JSON.stringify({ generation, document: documentId, type: "ambiguous" }));
    ambiguous = candidates.length > 1;
    if (video) { for (const event of events) video.addEventListener(event, changed); changed(); }
  }
  bridge.onmessage = (event) => {
    if (!video || typeof event.data !== "string" || event.data.length > 512) return;
    let command; try { command = JSON.parse(event.data); } catch { return; }
    if (!command || command.generation !== generation || command.document !== documentId ||
      !Number.isSafeInteger(command.serial) || command.serial < 1 || command.serial < serial || command.serial > 2147483647 ||
      !["play", "pause", "seek", "rate"].includes(command.command)) return;
    const withValue = command.command === "seek" || command.command === "rate";
    if (Object.keys(command).length !== (withValue ? 5 : 4) ||
      withValue && (typeof command.value !== "number" || !Number.isFinite(command.value))) return;
    if (command.command === "seek" && (command.value < 0 || command.value > 86400) ||
      command.command === "rate" && (command.value < 0.25 || command.value > 2)) return;
    serial = command.serial;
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
          if (video === target && serial === acceptedSerial && documentId === acceptedDocument)
            post(JSON.stringify({ generation, document: documentId, type: "blocked" }));
        });
      }
    } catch { post(JSON.stringify({ generation, document: documentId, type: "blocked" })); }
  };
  new MutationObserver(scheduleScan).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
  document.addEventListener("DOMContentLoaded", scan);
  window.addEventListener("resize", scheduleScan);
  window.addEventListener("pointerdown", () => { suppressUntil = 0; expected = null; }, true);
  window.addEventListener("keydown", () => { suppressUntil = 0; expected = null; }, true);
  window.addEventListener("pagehide", () => { if (video) post(JSON.stringify({ generation, document: documentId, type: "gone" })); });
  scan();
})();
