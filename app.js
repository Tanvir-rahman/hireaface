const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- Hero: the face holds still, the world changes ---------- */
const WORLDS = ['casting', 'perfume', 'game', 'film'].map(n => `img/${n}.webp`);
const tabs = $$('.worlds button:not(#pause)'), hero = $('.hero');
let now = 0, prev = 0, mix = 1, playing = !calm, timer, draw = null;
function go(i) {
  if (i === now || mix < 1) return;
  prev = now; now = i; mix = draw && !calm ? 0 : 1;
  if (!draw) $('#still').src = WORLDS[i];
  mark();
}
function mark() {
  tabs.forEach((b, i) => { b.classList.toggle('on', i === now); b.setAttribute('aria-pressed', i === now); });
  $('.worlds').classList.toggle('play', playing);
  $('#pause').textContent = playing ? 'Pause' : 'Play';
  clearTimeout(timer);
  if (playing) timer = setTimeout(() => { if (scrollY < innerHeight && !document.hidden) go((now + 1) % 4); else mark(); }, 5200);
}
tabs.forEach((b, i) => b.onclick = () => { playing = false; go(i); mark(); });
$('#pause').onclick = () => { playing = !playing; mark(); };

const FRAG = `precision highp float;
varying vec2 v;uniform sampler2D A,B,C;uniform vec2 res,m;uniform float mix_,t,lens;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15;}
void main(){
  float a=res.x/res.y,s=a/(2200./1228.);vec2 u=v;
  if(s>1.)u.y=(u.y-.62)/s+.62;else u.x=(u.x-.5)*s+.5;
  vec2 f=(u-vec2(.5,.56))*vec2(1.79,1.);
  float depth=smoothstep(.62,.05,length(f*vec2(1.25,.85)));
  u=(u-.5)*(.965-.008*sin(t*.5))+.5;
  u+=(m-.5)*vec2(-.020,-.014)*(depth-.35);
  float w=fbm(f*4.+t*.12);
  float field=length(f)*.75+w*.34;
  float e=mix_*1.32-.12,k=smoothstep(e+.035,e-.035,field),edge=k*(1.-k)*4.;
  if(mix_>=1.){k=1.;edge=0.;}
  vec2 push=normalize(f+.0001)*edge*.035;
  vec3 c=mix(texture2D(A,u+push).rgb,texture2D(B,u-push).rgb,k);
  c+=edge*vec3(1.,.78,.55)*.5;
  vec2 d=(v-m)*vec2(a,1.);
  float l=length(d)+(fbm(v*vec2(a,1.)*5.+t*.25)-.5)*.16;
  float q=smoothstep(lens,lens-.035,l)*step(.01,lens),rim=q*(1.-q)*4.;
  c=mix(c,texture2D(C,u-normalize(d+.0001)*rim*.02).rgb,q)+rim*.10;
  c+=(h(v*res+fract(t))-.5)*.035;
  gl_FragColor=vec4(c,1.);
}`;
function startGL(imgs) {
  const cv = $('#gl'), gl = cv.getContext('webgl', { antialias: false });
  if (!gl) return;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return console.error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  imgs.forEach((im, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  });
  const U = Object.fromEntries(['A', 'B', 'C', 'res', 'm', 'mix_', 't', 'lens'].map(k => [k, gl.getUniformLocation(pr, k)]));
  const size = () => { const d = Math.min(devicePixelRatio, 1.5); cv.width = cv.clientWidth * d; cv.height = cv.clientHeight * d; gl.viewport(0, 0, cv.width, cv.height); if (calm) draw(0); };
  let tx = .5, ty = .5, x = .5, y = .5, lens = 0, want = 0, last = 0;
  draw = time => {
    const dt = Math.min(.05, (time - last) / 1000); last = time;
    if (mix < 1) mix = Math.min(1, mix + dt / 1.7);
    x += (tx - x) * .09; y += (ty - y) * .09; lens += (want - lens) * .07;
    gl.uniform1i(U.A, prev); gl.uniform1i(U.B, now); gl.uniform1i(U.C, (now + 1) % 4);
    gl.uniform2f(U.res, cv.width, cv.height); gl.uniform2f(U.m, x, y);
    gl.uniform1f(U.mix_, mix); gl.uniform1f(U.t, calm ? 0 : time / 1000 % 1000); gl.uniform1f(U.lens, lens);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  addEventListener('resize', size); size();
  if (calm) tabs.forEach(b => b.addEventListener('click', () => draw(0)));
  else {
    hero.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; tx = e.clientX / innerWidth; ty = 1 - (e.clientY + scrollY) / hero.offsetHeight; want = e.target.closest('button') ? 0 : .2; });
    hero.addEventListener('pointerleave', () => want = 0);
    const loop = time => { if (scrollY < innerHeight) draw(time); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  cv.classList.add('on');
}
Promise.all(WORLDS.map(src => { const i = new Image(); i.src = src; return i.decode().then(() => i); })).then(startGL).catch(console.error);
mark();

/* ---------- Scroll-driven scenes ---------- */
const say = $('#say');
say.innerHTML = say.textContent.split(' ').map(w => `<span>${w}</span>`).join(' ');
const words = [...say.children], how = $('.how'), pin = $('.pin'), steps = $$('.how li'), prints = $('#prints'), nav = $('.nav'), cast = $('.cast');
function scenes() {
  const vh = innerHeight, under = el => { const r = el.getBoundingClientRect(); return r.top < 40 && r.bottom > 40; };
  const s = say.getBoundingClientRect(), sp = calm ? 1 : clamp((vh * .82 - s.top) / (s.height + vh * .32));
  words.forEach((w, i) => w.style.setProperty('--o', clamp(sp * (words.length + 5) - i, .16, 1)));
  nav.classList.toggle('dark', under($('.say')) || under($('.faq')) || (cast.classList.contains('light') && under(cast)));
  nav.style.background = under($('.say')) || under($('.faq')) ? 'var(--grey)' : under($('.partner')) ? 'var(--red)' : '';
  const h = how.getBoundingClientRect();
  let p = clamp(-h.top / (h.height - vh));
  const step = Math.min(3, Math.floor(p / .25));
  if (calm) p = [.05, .45, .7, 1][step]; // no scrubbing: jump between finished scenes
  const set = (k, v) => pin.style.setProperty(k, v);
  set('--grow', 1 + 90 * span(p, .13, .29) ** 3); set('--rest', 1 - span(p, .25, .29));
  set('--s', span(p, .29, .35) - span(p, .47, .5)); set('--a', span(p, .38, .43));
  set('--t', 1 - span(p, .5, .61)); set('--film', 1 + 60 * span(p, .73, .83) ** 3); set('--rest2', 1 - span(p, .79, .83));
  set('--c', span(p, .8, 1));
  steps.forEach((li, i) => li.classList.toggle('on', i === step));
  if (!calm) { const r = prints.getBoundingClientRect(); [...prints.children].forEach((el, i) => el.style.setProperty('--drop', 1 - span(clamp((vh - r.top) / vh), .15 + i * .09, .5 + i * .1))); }
}
addEventListener('scroll', () => requestAnimationFrame(scenes), { passive: true }); addEventListener('resize', scenes);

/* ---------- Cast: names, terms and backdrop colour ---------- */
const CAST = [
  ['Kofi', 'kofi', '#1748a0', 'Fashion, cars, games', 'Alcohol, politics'],
  ['Ingrid', 'ingrid', '#c9cecf', 'Beauty, travel, film', 'Medical claims'],
  ['Ren', 'ren', '#4a1d5c', 'Music, games, streetwear', 'Gambling'],
  ['Orla', 'orla', '#173b2a', 'Skincare, books, film', 'Fur, alcohol'],
  ['Farid', 'farid', '#a53a0b', 'Food, watches, drama', 'Tobacco, politics'],
];
const names = $('#names'), frame = $('#frame');
names.innerHTML = CAST.map(([n, , , yes, no], i) => `<button type="button" aria-expanded="false" aria-controls="t${i}">${n}</button><dl id="t${i}"><div><dt>Says yes to</dt><dd>${yes}</dd><dt>Says no to</dt><dd>${no}</dd></div></dl>`).join('');
const btns = [...names.querySelectorAll('button')];
let who = -1;
function pick(i) {
  if (i === who) return; who = i;
  btns.forEach((b, j) => { b.setAttribute('aria-expanded', j === i); b.nextElementSibling.classList.toggle('open', j === i); });
  cast.style.setProperty('--bg', CAST[i][2]); cast.classList.toggle('light', i === 1); scenes();
  const im = new Image(); im.alt = `Example model ${CAST[i][0]}`; im.src = `img/${CAST[i][1]}.webp`;
  im.decode().catch(() => {}).then(() => { if (who !== i) return; frame.append(im); setTimeout(() => { while (frame.children.length > 1 && frame.lastChild === im) frame.firstChild.remove(); }, 1100); });
}
btns.forEach((b, i) => b.onclick = () => pick(i));
pick(0);

/* ---------- Partner: loose prints you can drag ---------- */
const wide = innerWidth > 820;
const SPOTS = wide ? [[60, 13, -9], [79, 12, 7], [66, 44, 5], [83, 48, -6], [74, 27, 12]] : [[4, 22, -9], [38, 14, 5], [70, 24, 10], [20, 34, 4], [55, 38, -7]];
prints.innerHTML = CAST.map(([, f], i) => `<img src="img/${f}.webp" alt="" draggable="false" loading="lazy" style="--x:${SPOTS[i][0]}%;--y:${SPOTS[i][1]}%;--r:${SPOTS[i][2]}deg">`).join('');
let top_ = 1;
prints.onpointerdown = e => {
  const el = e.target; if (el.tagName !== 'IMG') return;
  const ox = e.clientX - (parseFloat(el.style.getPropertyValue('--dx')) || 0), oy = e.clientY - (parseFloat(el.style.getPropertyValue('--dy')) || 0);
  el.style.zIndex = ++top_; el.setPointerCapture(e.pointerId);
  el.onpointermove = m => { el.style.setProperty('--dx', m.clientX - ox + 'px'); el.style.setProperty('--dy', m.clientY - oy + 'px'); };
  el.onpointerup = el.onpointercancel = () => el.onpointermove = null;
};

const EMAIL = 'support@appmotives.com', WHO = ['Co-founder', 'Model or creator', 'Model agency', 'Brand or ad studio', 'AI tool maker', 'Investor'];
$('#who').innerHTML = WHO.map(w => `<label><input type="radio" name="who" value="${w}"><span>${w}</span></label>`).join('');
$('#who').onchange = e => {
  const w = e.target.value;
  $('#mail').href = `mailto:${EMAIL}?subject=${encodeURIComponent('Hire a Face partnership: ' + w)}&body=${encodeURIComponent(`Hi Hire a Face,\n\nI'm getting in touch as: ${w}\n\nAbout me:\n\nHow I'd like to work together:\n\n`)}`;
};
$('#copy').onclick = async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(EMAIL); b.textContent = 'Email address copied'; }
  catch { b.textContent = 'Couldn’t copy. Select the address above'; }
  setTimeout(() => b.textContent = 'Copy email address', 2500);
};
scenes();
