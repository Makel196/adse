function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

export function buildPreviewHtml(lanUrls = []) {
  const phoneUrl = lanUrls[0] ?? "";
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#fbf7fc" />
  <title>ADSE · İkinize ait bir dünya</title>
  <link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />
  <style>
    @font-face{font-family:Manrope;src:url('/fonts/Manrope_500Medium.ttf') format('truetype');font-weight:500;font-display:swap}
    @font-face{font-family:Manrope;src:url('/fonts/Manrope_700Bold.ttf') format('truetype');font-weight:700;font-display:swap}
    @font-face{font-family:Manrope;src:url('/fonts/Manrope_800ExtraBold.ttf') format('truetype');font-weight:800;font-display:swap}
    *{box-sizing:border-box}body{margin:0;background:#fbf7fc;color:#382e48;font:500 14px Manrope,system-ui,sans-serif}button,a,select{font:inherit}button,a{-webkit-tap-highlight-color:transparent}button{border:0;cursor:pointer}a{color:inherit;text-decoration:none}button:focus-visible,a:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #a591ed;outline-offset:4px}
    .page{max-width:1400px;margin:auto;min-height:100dvh;padding:28px 44px;display:flex;flex-direction:column}.masthead{display:flex;align-items:center;justify-content:space-between;gap:16px}.brand{display:flex;align-items:center;gap:12px}.brand img{width:44px;height:44px}.brand-name{font-size:23px;font-weight:800;letter-spacing:-1px}.brand-sub{font-size:11px;color:#9a8ea6;letter-spacing:.3px}.pill{display:flex;align-items:center;gap:7px;background:#edf5ef;color:#567660;border-radius:30px;padding:9px 13px;font-size:11px;font-weight:700}.dot{width:6px;height:6px;background:#8dc3a0;border-radius:50%}
    main{flex:1;display:grid;grid-template-columns:minmax(270px,.8fr) minmax(400px,1fr);gap:70px;align-items:center}.intro{max-width:400px;padding:35px 0}.eyebrow{color:#a18abd;font-size:10px;font-weight:800;letter-spacing:2px;text-transform:uppercase}.intro h1{font-size:clamp(35px,3.6vw,53px);line-height:1.2;letter-spacing:-2px;margin:18px 0 20px;font-weight:800}.intro h1 span{color:#c181b0}.lead{max-width:320px;font-size:14px;line-height:1.9;color:#92849d}.mini-cards{display:flex;gap:12px;flex-wrap:wrap;margin-top:35px}.mini-card{display:flex;align-items:center;gap:9px;padding:12px 15px;border-radius:19px;font-size:11px;font-weight:700}.mini-card:nth-child(1){background:#f0e9fa;color:#9980bb}.mini-card:nth-child(2){background:#fae8ee;color:#c2829c}.mini-card:nth-child(3){background:#e6f1ec;color:#6d9b83}.mini-card span{font-size:17px}.aside-bottom{display:flex;align-items:center;gap:11px;margin-top:45px;color:#a99ab2;font-size:11px;line-height:1.8}.hearts{display:flex;align-items:center}.heart{width:30px;height:30px;border-radius:11px;background:#e2d7f5;display:grid;place-items:center;color:#ad96ca;font-size:16px;transform:rotate(-10deg)}.heart:last-child{margin-left:-7px;background:#f3d9e5;color:#d6a2b8;transform:rotate(10deg)}
    .studio{display:flex;flex-direction:column;min-width:0;gap:16px;align-items:center}.controls{display:flex;align-items:center;justify-content:space-between;width:100%;max-width:470px;gap:12px}.select-wrap{display:flex;flex-direction:column;gap:4px}.control-label{color:#a89bad;font-size:9px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase}.select{border:0;border-radius:12px;color:#6a567c;background:#f0e9f5;font-size:11px;font-weight:700;padding:9px 30px 9px 12px;max-width:220px;cursor:pointer}.control-actions{display:flex;align-items:center;gap:8px}.action{display:inline-flex;align-items:center;justify-content:center;gap:7px;border-radius:13px;background:#fff;color:#927ca3;font-size:11px;font-weight:700;padding:11px 13px;box-shadow:0 3px 16px #49315305}.action svg{width:14px;height:14px;flex-shrink:0}.stage{width:100%;height:calc(100dvh - 215px);min-height:300px;display:grid;place-items:center;position:relative}.stage:before{content:'';position:absolute;width:85%;height:90%;border-radius:50%;background:radial-gradient(ellipse,#eadff4a3,transparent 70%);z-index:-1}.scaled-phone{position:relative}.phone{padding:9px;border-radius:49px;background:#fdfcfe;box-shadow:0 20px 55px #60467c19,0 3px 10px #60467c10,inset 0 0 0 1px #eee4f1;transform-origin:top left;position:absolute;top:0;left:0}.screen{position:relative;overflow:hidden;border-radius:40px;background:#faf6fb;display:flex;flex-direction:column;width:100%;height:100%}.status{height:36px;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:0 25px;position:relative;color:#584864;background:#faf6fb}.time{font-size:12px;font-weight:800}.island{position:absolute;left:50%;top:10px;transform:translateX(-50%);width:79px;height:20px;background:#453b4c;border-radius:20px}.status svg{width:48px;height:13px}iframe{border:0;display:block;width:100%;flex:1;min-height:0;background:#faf6fb}.home-indicator{height:15px;flex-shrink:0;display:grid;place-items:center;background:#faf6fb}.home-indicator:after{content:'';width:105px;height:4px;background:#bfaecb;border-radius:9px}.below{width:100%;max-width:470px;display:flex;align-items:center;justify-content:space-between;gap:12px}.caption{font-size:10px;color:#b0a1b9}.phone-link{position:relative}summary{list-style:none;cursor:pointer;font-size:10px;font-weight:700;color:#9c83b5;padding:4px}summary::-webkit-details-marker{display:none}.popover{position:absolute;right:0;bottom:30px;width:300px;padding:20px;background:#fff;border-radius:23px;box-shadow:0 10px 45px #5d3b791c;z-index:5}.popover strong{display:block;font-size:13px;color:#7c648e}.popover p{font-size:11px;line-height:1.8;color:#a08daa;margin:9px 0}.link-field{display:block;width:100%;font-size:11px;overflow-wrap:anywhere;padding:11px;background:#f6eff9;border-radius:10px;color:#9e7fb1}.copy{background:#eadff5;color:#9373a9;width:100%;margin-top:10px}.foot{font-size:10px;color:#c0b1c8;margin-top:12px;display:flex;justify-content:space-between}.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#79608c;color:white;border-radius:15px;padding:12px 20px;font-size:12px;box-shadow:0 8px 30px #58466722;z-index:20}.toast[hidden]{display:none}
    @media(max-width:1000px){.page{padding:22px 28px}main{gap:30px;grid-template-columns:minmax(240px,.7fr) minmax(350px,1fr)}.intro h1{font-size:38px}.mini-cards{gap:8px}.mini-card{padding:10px 12px}}
    @media(max-width:790px){.page{padding:18px 24px}.intro{display:none}main{display:flex;justify-content:center;margin-top:20px}.studio{width:100%;max-width:500px}.stage{height:calc(100dvh - 235px)}.foot{margin-top:20px}}
    @media(max-width:460px){.page{padding:14px 16px}.brand img{width:35px;height:35px}.brand-name{font-size:20px}.brand-sub{font-size:9px}.pill{font-size:9px;padding:8px 10px}main{margin-top:18px}.controls{gap:8px}.select{font-size:10px;padding-right:17px;max-width:190px}.action{font-size:10px;padding:10px}.stage{height:calc(100dvh - 222px);min-height:240px}.foot{font-size:9px}.caption{font-size:9px}.popover{width:min(300px,calc(100vw - 32px))}}
    @media(prefers-reduced-motion:no-preference){.intro{animation:appear .5s ease-out}.studio{animation:appear .6s ease-out}@keyframes appear{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}}
  </style>
</head>
<body>
  <div class="page">
    <header class="masthead"><a class="brand" href="/preview"><img src="/icons/icon.svg" alt="" /><div><div class="brand-name">ADSE<span style="color:#d09cb9">.</span></div><div class="brand-sub">Adil &amp; Sevgi</div></div></a><span class="pill"><span class="dot"></span>Önizleme hazır</span></header>
    <main>
      <aside class="intro"><div class="eyebrow">Mesafeler küçük, sevgimiz büyük</div><h1>İkinize ait<br /><span>küçük bir dünya.</span></h1><p class="lead">İzlenecek filmler, kurulacak hayaller ve biriktirilecek güzel anlar. Hepsi, sizin yerinizde.</p><div class="mini-cards"><div class="mini-card"><span>♥</span>Birlikte hayal et</div><div class="mini-card"><span>✦</span>Küçük anlar biriktir</div><div class="mini-card"><span>☁</span>Hep yanında hisset</div></div><div class="aside-bottom"><div class="hearts"><span class="heart">♥</span><span class="heart">♥</span></div><span>Sadece Adil &amp; Sevgi için.<br />Biraz sen, biraz ben. Çokça biz.</span></div></aside>
      <section class="studio" aria-label="Telefon önizlemesi">
        <div class="controls"><label class="select-wrap"><span class="control-label">Telefon görünümü</span><select class="select" id="device"><option value="390,844">iPhone · 390 × 844</option><option value="360,800">Android · 360 × 800</option><option value="430,932">Büyük ekran · 430 × 932</option><option value="320,568">Küçük ekran · 320 × 568</option></select></label><div class="control-actions"><button class="action" id="reload" type="button" title="Önizlemeyi yenile" aria-label="Önizlemeyi yenile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 10a8 8 0 1 0-1 8M20 4v6h-6"/></svg></button><a class="action" href="/" target="_blank" rel="noopener">Uygulamayı aç <span aria-hidden="true">↗</span></a></div></div>
        <div class="stage" id="stage"><div class="scaled-phone" id="scaled-phone"><div class="phone" id="phone"><div class="screen"><div class="status" aria-hidden="true"><span class="time" id="clock">09:41</span><span class="island"></span><svg viewBox="0 0 48 13" fill="#847091"><rect x="1" y="7" width="3" height="5" rx="1"/><rect x="6" y="4" width="3" height="8" rx="1"/><rect x="11" y="1" width="3" height="11" rx="1"/><path d="M18 4q6-6 12 0l-2 2q-4-4-8 0zm3 3q3-3 6 0l-3 4z"/><rect x="34" y="2" width="11" height="9" rx="2"/><rect x="46" y="5" width="2" height="3" rx="1"/></svg></div><iframe id="app-frame" src="/" title="ADSE uygulaması" allow="clipboard-write"></iframe><div class="home-indicator" aria-hidden="true"></div></div></div></div></div>
        <div class="below"><span class="caption" id="size-caption">Telefon ekranına göre ölçeklenir</span><details class="phone-link"><summary>Telefonumda aç ↗</summary><div class="popover"><strong>Telefonunda da bir bak.</strong>${phoneUrl ? `<p>Bilgisayar ve telefon aynı Wi-Fi ağına bağlıyken bu adresi telefonunun tarayıcısında açabilirsin.</p><a class="link-field" id="lan-url" href="${escapeHtml(phoneUrl)}">${escapeHtml(phoneUrl)}</a><button type="button" class="action copy" id="copy-link">Adresi kopyala</button><p>Bu yerel önizleme, bilgisayar açıkken çalışır.</p>` : `<p>Bir Wi-Fi bağlantısı bulunamadı. Bilgisayarını ağa bağlayıp önizlemeyi yeniden aç.</p>`}</div></details></div>
      </section>
    </main>
    <footer class="foot"><span>İki kalp. Bir sürü güzel plan.</span><span>♥ Adil &amp; Sevgi</span></footer>
  </div>
  <div class="toast" id="toast" role="status" hidden></div>
  <script>
    const stage = document.getElementById('stage');
    const phone = document.getElementById('phone');
    const scaled = document.getElementById('scaled-phone');
    const device = document.getElementById('device');
    const frame = document.getElementById('app-frame');
    try { const saved = localStorage.getItem('adse-preview-device'); if ([...device.options].some(o => o.value === saved)) device.value = saved; } catch {}
    function fit() {
      const [width, height] = device.value.split(',').map(Number);
      const outerWidth = width + 18;
      const outerHeight = height + 18;
      const scale = Math.min(1, Math.max(0.1, (stage.clientWidth - 12) / outerWidth), Math.max(0.1, (stage.clientHeight - 12) / outerHeight));
      phone.style.width = outerWidth + 'px'; phone.style.height = outerHeight + 'px'; phone.style.transform = 'scale(' + scale + ')';
      scaled.style.width = outerWidth * scale + 'px'; scaled.style.height = outerHeight * scale + 'px';
      document.getElementById('size-caption').textContent = width + ' × ' + height + ' · %' + Math.round(scale * 100) + ' görünüm';
    }
    device.addEventListener('change', () => { try { localStorage.setItem('adse-preview-device', device.value); } catch {} fit(); });
    new ResizeObserver(fit).observe(stage); fit();
    function clock() { document.getElementById('clock').textContent = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }
    clock(); setInterval(clock, 30000);
    document.getElementById('reload').addEventListener('click', () => frame.contentWindow.location.reload());
    const copy = document.getElementById('copy-link');
    if (copy) copy.addEventListener('click', async () => {
      const link = document.getElementById('lan-url');
      try { await navigator.clipboard.writeText(link.href); document.getElementById('toast').textContent = 'Telefon adresi kopyalandı ♥'; }
      catch { document.getElementById('toast').textContent = 'Adresi seçip kopyalayabilirsin.'; const range = document.createRange(); range.selectNodeContents(link); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); }
      document.getElementById('toast').hidden = false; setTimeout(() => document.getElementById('toast').hidden = true, 2400);
    });
  </script>
</body></html>`;
}
