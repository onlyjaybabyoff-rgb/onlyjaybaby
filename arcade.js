// ARCADE D'ENTRÉE — « Let's play a game » puis mini-jeu « prends la sortie » (Allieur), puis la promo.
// Route en perspective sur l'écran vert, voitures à éviter (3 vies), panneaux, et le panneau graffiti
// ALLIEUR en couleur sous le portique d'arrivée. ← → (ou Q/D, A/D), toucher la moitié gauche/droite
// de l'écran ou les manettes. Échap ou « Passer » pour entrer directement.
(function(){
  var root = document.documentElement;
  var A = document.getElementById('arcade');
  if(!A) return;
  if(!root.classList.contains('arcade-on')){ A.parentNode.removeChild(A); return; }

  var $ = function(id){ return document.getElementById(id); };
  var cab = $('acCab'), scr = $('acScreen'), cv = $('acCanvas'), ctx = cv.getContext('2d');
  var msg = $('acMsg'), btnStart = $('acStart'), btnSkip = $('acSkip'), btnListen = $('acListen'), stL = $('acLeft'), stR = $('acRight'), btnSnd = $('acSnd');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tactile = window.matchMedia && matchMedia('(pointer: coarse)').matches;

  var INK = '#1f4a14', LIME = '#b8f04a', LIME2 = '#dcff94', ORANGE = '#f28c28';
  var ink = function(a){ return 'rgba(31,74,20,' + a + ')'; };

  // ---------- état ----------
  var state = 'title', parti = false, raf = 0, last = 0, W = 0, H = 0, DPR = 1;
  var TOTAL = 1200, LANE = 3, ZP = 6, CH = 3.5, ZN = 4;   // ZN : distance du bas de l'écran
  var dist, speed, lane, px, lives, inv, flash, cars, signs, nextCar, t, winT, shownHint;
  var enseigne = new Image(); enseigne.src = 'allieur-enseigne.png';

  function reset(){
    dist = 0; speed = 70; lane = 0; px = 0; lives = 3; inv = 0; flash = 0; t = 0; winT = 0; nextCar = 70; cars = [];
    signs = [
      {d:200, txt:['LES MÊMES', 'RUES']}, {d:500, txt:['LES MÊMES', 'GENS']}, {d:790, txt:["L'ANCIEN", 'MOI']},
      {d:TOTAL - 260, txt:['SORTIE', 'ALLIEUR ↑'], exit:true}
    ];
  }
  reset();
  A.setAttribute('data-state', state);
  function setState(s){ state = s; A.setAttribute('data-state', s); }

  // ---------- son (petits bips, coupables) ----------
  var AC = null, mute = false;
  function tone(f, d, type, v, f2, delay){
    if(mute) return;
    try{
      if(!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if(AC.state === 'suspended') AC.resume();
      var tt = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(f, tt);
      if(f2) o.frequency.exponentialRampToValueAtTime(f2, tt + d);
      g.gain.setValueAtTime(v || .035, tt); g.gain.exponentialRampToValueAtTime(.0001, tt + d);
      o.connect(g); g.connect(AC.destination); o.start(tt); o.stop(tt + d + .03);
    }catch(e){}
  }
  var sfx = {
    start: function(){ [523, 659, 784, 1046].forEach(function(f, i){ tone(f, .12, 'square', .03, 0, i * .09); }); },
    blip: function(){ tone(880, .05, 'square', .02); },
    crash: function(){ tone(220, .4, 'sawtooth', .05, 55); tone(90, .3, 'square', .03, 40, .05); },
    win: function(){ [784, 988, 1175, 1568, 1175, 1568].forEach(function(f, i){ tone(f, .14, 'square', .03, 0, i * .1); }); },
    over: function(){ [392, 330, 262, 196].forEach(function(f, i){ tone(f, .22, 'triangle', .04, 0, i * .18); }); }
  };
  btnSnd.addEventListener('click', function(e){
    e.stopPropagation(); mute = !mute; btnSnd.setAttribute('aria-pressed', mute ? 'false' : 'true');
    btnSnd.setAttribute('aria-label', mute ? 'Activer le son' : 'Couper le son'); if(!mute) sfx.blip();
  });

  // ---------- taille ----------
  function size(){
    var r = scr.getBoundingClientRect();
    DPR = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
    cv.width = Math.max(1, Math.round(W * DPR)); cv.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if(!raf) draw();
  }
  if('ResizeObserver' in window) new ResizeObserver(size).observe(scr); else window.addEventListener('resize', size);
  size();

  // ---------- projection ----------
  var HOR, F, camX = 0;
  function P(X, Y, z){ return [W / 2 + F * (X - camX) / z, HOR - F * (Y - CH) / z]; }

  // ---------- dessin ----------
  function rr(x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fond(){
    var g = ctx.createRadialGradient(W / 2, H * .45, 10, W / 2, H * .45, Math.max(W, H) * .75);
    g.addColorStop(0, LIME2); g.addColorStop(.55, LIME); g.addColorStop(1, '#9fd63a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function paysage(){
    // soleil rayé
    var sx = W * .76 - camX * 2, sy = HOR - H * .14, sr = H * .085;
    ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.clip();
    ctx.fillStyle = ink(.32); ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    ctx.fillStyle = LIME;
    for(var k = 0; k < 5; k++){ var yy = sy + sr * (.1 + k * .2); ctx.fillRect(sx - sr, yy, sr * 2, 1.2 + k * .9); }
    ctx.restore();
    // collines
    ctx.fillStyle = ink(.22); ctx.beginPath(); ctx.moveTo(0, HOR);
    for(var i = 0; i <= 40; i++){
      var x = i / 40 * W, a = i * .55 - camX * .05;
      ctx.lineTo(x, HOR - H * (.035 + .03 * Math.sin(a) + .02 * Math.sin(a * 2.3 + 1)));
    }
    ctx.lineTo(W, HOR); ctx.fill();
    // immeubles au loin (les mêmes rues)
    ctx.fillStyle = ink(.34);
    var bx = -camX * 4 % 40;
    for(var b = -1; b < W / 26 + 2; b++){
      var hh = H * (.025 + .04 * Math.abs(Math.sin(b * 12.9898 + 3))), x0 = b * 26 + bx;
      if(x0 > W * .32 && x0 < W * .6) continue;
      ctx.fillRect(x0, HOR - hh, 18, hh);
    }
    ctx.fillStyle = INK; ctx.fillRect(0, HOR - 1, W, 2);
  }
  function route(){
    var zf = 220, a = P(-4.5, 0, 2), b = P(4.5, 0, 2), c = P(4.5, 0, zf), d = P(-4.5, 0, zf);
    ctx.fillStyle = ink(.13); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    [-4.5, 4.5].forEach(function(X){ var p = P(X, 0, 2), q = P(X, 0, zf); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); });
    // tirets
    ctx.fillStyle = INK;
    var d0 = Math.ceil(dist / 12) * 12;
    for(var dd = d0; dd < dist + zf; dd += 12){
      var z1 = Math.max(2, dd - dist), z2 = dd - dist + 5;
      if(z2 < 2) continue;
      [-1.5, 1.5].forEach(function(X){
        var p1 = P(X - .09, 0, z1), p2 = P(X + .09, 0, z1), p3 = P(X + .09, 0, z2), p4 = P(X - .09, 0, z2);
        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.lineTo(p4[0], p4[1]); ctx.fill();
      });
    }
    // balises
    ctx.strokeStyle = INK;
    var e0 = Math.ceil(dist / 25) * 25;
    for(var de = e0; de < dist + 160; de += 25){
      var z = de - dist; if(z < 2.5) continue;
      [-6.2, 6.2].forEach(function(X){ var p = P(X, 0, z), q = P(X, 1, z); ctx.lineWidth = Math.max(1, 6 / z); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); });
    }
  }
  function voiture(X, z, joueur){
    var p = P(X, 0, z), s = F / z, w = 1.9 * s, h = 1.3 * s, x = p[0] - w / 2, y = p[1] - h;
    if(p[1] < HOR + 1) return;
    if(joueur && inv > 0 && Math.floor(inv * 12) % 2) return;
    ctx.fillStyle = ink(.25); ctx.beginPath(); ctx.ellipse(p[0], p[1], w * .62, Math.max(1, h * .07), 0, 0, 7); ctx.fill();
    ctx.fillStyle = INK;
    rr(x + w * .04, y + h * .92, w * .18, h * .1, 2); ctx.fill(); rr(x + w * .78, y + h * .92, w * .18, h * .1, 2); ctx.fill();
    rr(x, y + h * .36, w, h * .6, Math.max(1, w * .07)); ctx.fill();
    rr(x + w * .13, y, w * .74, h * .44, Math.max(1, w * .1)); ctx.fill();
    ctx.fillStyle = LIME2; rr(x + w * .2, y + h * .07, w * .6, h * .26, Math.max(1, w * .05)); ctx.fill();
    ctx.fillStyle = joueur ? ORANGE : LIME2;
    ctx.fillRect(x + w * .06, y + h * .5, w * .2, h * .13); ctx.fillRect(x + w * .74, y + h * .5, w * .2, h * .13);
    if(joueur && w > 40){
      ctx.fillStyle = LIME2; ctx.fillRect(x + w * .36, y + h * .7, w * .28, h * .14);
      ctx.fillStyle = INK; ctx.font = '800 ' + Math.round(h * .11) + 'px Manrope, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('OJB', x + w * .5, y + h * .775);
    }
  }
  function panneau(s, z){
    var X = 7.4, top = P(X - 3, 6.2, z), bot = P(X + 3, 3.8, z), post = P(X, 0, z);
    if(post[1] < HOR) return;
    var w = bot[0] - top[0], h = bot[1] - top[1];
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, 5 / z);
    ctx.beginPath(); ctx.moveTo(post[0], post[1]); ctx.lineTo(post[0], bot[1]); ctx.stroke();
    ctx.fillStyle = INK; rr(top[0], top[1], w, h, Math.max(1, w * .05)); ctx.fill();
    ctx.strokeStyle = LIME2; ctx.lineWidth = Math.max(1, w * .02); rr(top[0] + w * .04, top[1] + h * .06, w * .92, h * .88, Math.max(1, w * .04)); ctx.stroke();
    var fs = h * .3; if(fs < 5) return;
    ctx.fillStyle = s.exit ? ORANGE : LIME2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = Math.round(fs) + "px Anton, Impact, sans-serif";
    ctx.fillText(s.txt[0], top[0] + w / 2, top[1] + h * .33);
    ctx.fillText(s.txt[1], top[0] + w / 2, top[1] + h * .7);
  }
  function portique(z){
    var l = P(-6.8, 0, z), r = P(6.8, 0, z), lt = P(-6.8, 6.4, z), rt = P(6.8, 6.4, z);
    if(l[1] < HOR) return;
    var s = F / z;
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, .35 * s);
    ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(lt[0], lt[1]); ctx.moveTo(r[0], r[1]); ctx.lineTo(rt[0], rt[1]); ctx.stroke();
    var b1 = P(-6.8, 5.6, z), b2 = P(6.8, 6.3, z);
    ctx.fillStyle = INK; ctx.fillRect(b1[0], b2[1], b2[0] - b1[0], b1[1] - b2[1]);
    ctx.strokeStyle = LIME; ctx.lineWidth = Math.max(1, .06 * s); ctx.beginPath();
    for(var k = 0; k < 12; k++){ var xa = b1[0] + (b2[0] - b1[0]) * k / 12, xb = b1[0] + (b2[0] - b1[0]) * (k + 1) / 12; ctx.moveTo(xa, b1[1]); ctx.lineTo(xb, b2[1]); }
    ctx.stroke();
    // le panneau graffiti, en couleur
    var bw = 13 * s, bh = enseigne.naturalWidth ? bw * enseigne.naturalHeight / enseigne.naturalWidth : bw * .48, bx = P(0, 0, z)[0] - bw / 2, by = b2[1] - bh * .82;
    if(enseigne.complete && enseigne.naturalWidth) ctx.drawImage(enseigne, bx, by, bw, bh);
    else { ctx.fillStyle = INK; ctx.font = Math.round(bh * .5) + 'px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ALLIEUR', bx + bw / 2, by + bh / 2); }
  }
  function hud(){
    var m = Math.max(10, Math.min(W, H) * .045);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = INK;
    ctx.font = '800 ' + Math.round(m * .42) + 'px Manrope, sans-serif';
    ctx.fillText("J'COMPTE LA DISTANCE", m, m * .9);
    ctx.font = Math.round(m * 1.25) + 'px Anton, Impact, sans-serif';
    var rest = Math.max(0, TOTAL - dist) / 1000;
    ctx.fillText(rest.toFixed(1).replace('.', ',') + ' KM', m, m * 1.5);
    // vies
    for(var i = 0; i < 3; i++){
      var hx = W - m - (i + 1) * m * .95, hy = m * 1.05, hs = m * .7;
      ctx.fillStyle = i < lives ? INK : ink(.2);
      ctx.beginPath(); ctx.moveTo(hx + hs / 2, hy + hs * .9);
      ctx.bezierCurveTo(hx - hs * .2, hy + hs * .35, hx + hs * .1, hy - hs * .15, hx + hs / 2, hy + hs * .22);
      ctx.bezierCurveTo(hx + hs * .9, hy - hs * .15, hx + hs * 1.2, hy + hs * .35, hx + hs / 2, hy + hs * .9); ctx.fill();
    }
    // barre de progression
    ctx.fillStyle = ink(.25); ctx.fillRect(m, m * .45, W - 2 * m, 3);
    ctx.fillStyle = INK; ctx.fillRect(m, m * .45, (W - 2 * m) * Math.min(1, dist / TOTAL), 3);
    if(t < 2.6){
      ctx.globalAlpha = Math.min(1, (2.6 - t) * 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(m * .5) + 'px Manrope, sans-serif';
      ctx.fillText(tactile ? 'TOUCHE À GAUCHE OU À DROITE' : '← → POUR CHANGER DE VOIE', W / 2, HOR - H * .11);
      ctx.globalAlpha = 1;
    }
  }
  function draw(){
    if(!W || !H) return;
    F = Math.min(H * .58 * ZN / CH, W * .62); HOR = H - F * CH / ZN;   // écran vertical : les 3 voies restent dans le cadre
    fond();
    if(state === 'title') return;
    if(state === 'win'){ dessinFin(); return; }
    paysage(); route();
    var items = [];
    cars.forEach(function(c){ var z = c.d - dist; if(z > 2 && z < 220) items.push({z:z, f:function(){ voiture(c.x, z, false); }}); });
    signs.forEach(function(s){ var z = s.d - dist; if(z > 2.5 && z < 200) items.push({z:z, f:function(){ panneau(s, z); }}); });
    var zg = TOTAL + 40 - dist; if(zg > 2.5 && zg < 260) items.push({z:zg, f:function(){ portique(zg); }});
    items.push({z:ZP, f:function(){ voiture(px, ZP, true); }});
    items.sort(function(a, b){ return b.z - a.z; }).forEach(function(it){ it.f(); });
    hud();
    if(flash > 0){ ctx.fillStyle = 'rgba(31,74,20,' + (flash * .8) + ')'; ctx.fillRect(0, 0, W, H); }
  }
  function dessinFin(){
    var k = Math.min(1, winT / .6), e = 1 - Math.pow(1 - k, 3);
    ctx.fillStyle = ink(.12); ctx.fillRect(0, H * .62, W, H * .38);
    if(enseigne.complete && enseigne.naturalWidth){
      var bw = W * (.55 + .33 * e), bh = bw * enseigne.naturalHeight / enseigne.naturalWidth;
      ctx.drawImage(enseigne, W / 2 - bw / 2, H * .38 - bh / 2 - (1 - e) * 30, bw, bh);
    }
  }

  // ---------- boucle ----------
  function step(now){
    raf = requestAnimationFrame(step);
    var dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if(state === 'play') update(dt);
    else if(state === 'win') winT += dt;
    if(flash > 0) flash = Math.max(0, flash - dt * 3);
    draw();
  }
  function update(dt){
    t += dt;
    var prog = Math.min(1, dist / TOTAL);
    speed = 55 + 30 * prog;
    dist += speed * dt;
    px += (lane * LANE - px) * Math.min(1, dt * 13);
    camX = px * .55;
    if(inv > 0) inv -= dt;
    // circulation
    nextCar -= speed * dt;
    if(nextCar <= 0 && dist < TOTAL - 220){
      var n = prog > .3 && Math.random() < .45 ? 2 : 1, ls = [-1, 0, 1].sort(function(){ return Math.random() - .5; });
      for(var i = 0; i < n; i++) cars.push({x:ls[i] * LANE, d:dist + 150, v:.45 + Math.random() * .12});
      nextCar = 46 + Math.random() * 38 - prog * 12;
    }
    for(var j = cars.length - 1; j >= 0; j--){
      var c = cars[j]; c.d += speed * c.v * dt;
      var z = c.d - dist;
      if(z < 2){ cars.splice(j, 1); continue; }
      if(!c.hit && inv <= 0 && Math.abs(z - ZP) < 2 && Math.abs(c.x - px) < 1.85){
        c.hit = true; lives--; inv = 1.3; flash = 1; sfx.crash();
        if(!reduce){ cab.classList.remove('ac-shake'); void cab.offsetWidth; cab.classList.add('ac-shake'); }
        if(navigator.vibrate) try{ navigator.vibrate(120); }catch(e){}
        if(lives <= 0){ fin(false); return; }
      }
    }
    if(dist >= TOTAL + 40 - ZP){ fin(true); }
  }

  // ---------- messages ----------
  function montre(cls, html){
    msg.className = 'ac-msg show' + (cls ? ' ' + cls : ''); msg.innerHTML = html;
    var b = msg.querySelector('button'); if(b) setTimeout(function(){ b.focus({preventScroll:true}); }, 60);
  }
  function cache(){ msg.className = 'ac-msg'; msg.innerHTML = ''; }
  var autoT = 0;
  function fin(gagne){
    if(gagne){
      setState('win'); winT = 0; sfx.win();
      try{ localStorage.setItem('ojb-fonds-code', 'PORTIQUE'); }catch(e){}
      try{ window.dispatchEvent(new CustomEvent('ojb:fonds')); }catch(e){}
      montre('win', '<div class="big">Sortie prise.</div><div class="sub">ALLIEUR · ' + (sortie ? 'disponible partout' : 'le 11 décembre 2026') + '</div>' +
        '<div class="sub ac-code">Code fonds d\'écran : <b>PORTIQUE</b></div>' +
        '<div class="ac-row"><button type="button" class="ac-mbtn" data-act="fonds">Mes fonds d\'écran →</button>' +
        '<button type="button" class="ac-mbtn ghost" data-act="enter">Entrer</button></div>');
    } else {
      setState('over'); sfx.over();
      montre('', '<div class="big">Game over.</div><div class="sub">Toujours les mêmes rues…</div>' +
        '<div class="ac-row"><button type="button" class="ac-mbtn" data-act="again">Rejouer</button>' +
        '<button type="button" class="ac-mbtn ghost" data-act="enter">Entrer quand même</button></div>');
    }
  }
  msg.addEventListener('click', function(e){
    var b = e.target.closest('button'); if(!b) return;
    e.stopPropagation();
    var act = b.getAttribute('data-act');
    if(act === 'again') demarrer(); else entrer(act === 'fonds' ? 'fonds' : undefined);
  });

  // ---------- commandes ----------
  function demarrer(){
    if(parti) return;
    clearTimeout(autoT); cache(); reset(); setState('play'); sfx.start();
    if(document.fonts && document.fonts.load) document.fonts.load('40px Anton');
    scr.focus({preventScroll:true});
  }
  function bouge(d){
    if(parti) return;
    if(state === 'title' || state === 'over'){ demarrer(); return; }
    if(state !== 'play') return;
    var nl = Math.max(-1, Math.min(1, lane + d));
    if(nl !== lane){ lane = nl; sfx.blip(); }
    var st = d < 0 ? stL : stR, cl = d < 0 ? 'tl' : 'tr';
    st.classList.add(cl); clearTimeout(st._t); st._t = setTimeout(function(){ st.classList.remove(cl); }, 170);
  }
  scr.addEventListener('pointerdown', function(e){
    if(e.target.closest('button')) return;
    if(state === 'title'){ demarrer(); return; }
    if(state === 'win'){ return; }
    if(state !== 'play') return;
    var r = scr.getBoundingClientRect();
    bouge(e.clientX - r.left < r.width / 2 ? -1 : 1);
  });
  stL.addEventListener('pointerdown', function(e){ e.preventDefault(); bouge(-1); });
  stR.addEventListener('pointerdown', function(e){ e.preventDefault(); bouge(1); });
  stL.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); bouge(-1); } });
  stR.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); bouge(1); } });
  btnStart.addEventListener('click', function(e){ e.stopPropagation(); if(state === 'win') entrer(); else demarrer(); });
  btnSkip.addEventListener('click', function(){ entrer(); });
  // « Écouter maintenant » : l'extrait du dernier titre part tout de suite (dans le clic, pour que le navigateur l'autorise), puis on arrive sur le lecteur
  // le jour de la sortie (et les 14 jours suivants), le bouton ouvre la première écoute d'Allieur
  var E = window.ETE, now = Date.now();
  var sortie = !!(E && now >= E.date), premiere = sortie && now < E.date + 14 * 864e5;
  if(premiere) btnListen.innerHTML = '<span aria-hidden="true">▶</span> Première écoute d\'Allieur';
  btnListen.addEventListener('click', function(){
    try{ window.dispatchEvent(new CustomEvent(premiere ? 'ojb:premiere' : 'ojb:ecouter')); }catch(e){}
    entrer(premiere ? 'presave' : 'ecoute');
  });
  function clavier(e){
    if(parti) return;
    var k = e.key;
    if(k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'q' || k === 'Q'){ e.preventDefault(); bouge(-1); }
    else if(k === 'ArrowRight' || k === 'd' || k === 'D'){ e.preventDefault(); bouge(1); }
    else if(k === 'Escape'){ entrer(); }
    else if((k === 'Enter' || k === ' ') && document.activeElement === scr){ e.preventDefault(); if(state === 'title' || state === 'over') demarrer(); else if(state === 'win') entrer(); }
  }
  window.addEventListener('keydown', clavier);

  // ---------- sortie vers le site ----------
  function entrer(dest){
    if(parti) return;
    clearTimeout(autoT);
    parti = true;
    window.removeEventListener('keydown', clavier);
    try{ sessionStorage.setItem('ojb-arcade', '1'); }catch(e){}
    var done = false;
    function fini(){
      if(done) return; done = true;
      cancelAnimationFrame(raf); raf = 0;
      root.classList.remove('arcade-on');
      if(A.parentNode) A.parentNode.removeChild(A);
      document.body.classList.add('hero-in');
      try{ if(AC) AC.close(); }catch(e){}
      var h = document.getElementById(dest || 'hero') || document.getElementById('hero');
      if(h) h.scrollIntoView({block:'start', behavior:dest && !reduce ? 'smooth' : 'auto'});
    }
    if(reduce){ A.classList.add('ac-out'); setTimeout(fini, 450); return; }
    // on plonge dans l'écran
    var r = scr.getBoundingClientRect(), c = cab.getBoundingClientRect();
    var s = Math.max(innerWidth / r.width, innerHeight / r.height) * 1.12;
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    cab.style.transformOrigin = (cx - c.left) + 'px ' + (cy - c.top) + 'px';
    cab.style.transform = 'translate(' + (innerWidth / 2 - cx) + 'px,' + (innerHeight / 2 - cy) + 'px) scale(' + s + ')';
    setTimeout(function(){ A.classList.add('ac-out'); }, 700);
    setTimeout(fini, 1450);
  }

  if(document.fonts && document.fonts.load){ document.fonts.load('40px Anton').then(function(){ if(!raf) draw(); }, function(){}); }
  raf = requestAnimationFrame(function(n){ last = n; step(n); });
  setTimeout(function(){ try{ btnListen.focus({preventScroll:true}); }catch(e){} }, 300);
})();
