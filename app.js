'use strict';

/* ============ Cấu hình nhanh ============ */
const DEFAULT_TAGS = ['Hình học', 'Đại số', 'Giải tích', 'Xác suất', 'Số học', 'Lượng giác', 'Mẹo tính nhanh'];
const THUMB_DIR = 'thumbs';
const CFG_KEY = 'mathclips.cfg';
/* ========================================= */

const $ = (s, r = document) => r.querySelector(s);
const PLATFORMS = {
  youtube:  { name: 'YouTube',  color: '#ff0033' },
  tiktok:   { name: 'TikTok',   color: '#111111' },
  facebook: { name: 'Facebook', color: '#1877f2' },
  other:    { name: 'Link',     color: '#667085' },
};

const state = { videos: [], active: new Set(), q: '' };
let cfg = loadCfg();
const isAdmin = () => !!(cfg.token && cfg.owner && cfg.repo);

/* ---------- helpers ---------- */
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(c => c != null && e.append(c));
  return e;
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const cleanTag = s => s.trim().replace(/\s+/g, ' ');
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.className = 'toast'), 3200);
}
function setStatus(node, msg, kind = '') {
  node.textContent = msg;
  node.className = 'status ' + kind;
}
function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

/* ---------- config ---------- */
function guessRepo() {
  const h = location.hostname;
  if (h.endsWith('.github.io')) {
    const seg = location.pathname.split('/')[1];
    return { owner: h.split('.')[0], repo: seg || h };
  }
  return { owner: '', repo: '' };
}
function loadCfg() {
  const base = { ...guessRepo(), branch: 'main', path: 'videos.json', token: '' };
  try { return { ...base, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; }
  catch { return base; }
}
function saveCfg() {
  try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
}

/* ---------- platform / metadata ---------- */
function detectPlatform(url) {
  let h = '';
  try { h = new URL(url).hostname.toLowerCase(); } catch { return 'other'; }
  if (/youtube\.com|youtu\.be/.test(h)) return 'youtube';
  if (/tiktok\.com/.test(h)) return 'tiktok';
  if (/facebook\.com|fb\.watch|fb\.com/.test(h)) return 'facebook';
  return 'other';
}
function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0];
    const m = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{6,})/);
    if (m) return m[2];
    return u.searchParams.get('v') || '';
  } catch { return ''; }
}
async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
async function fetchMeta(url) {
  const platform = detectPlatform(url);
  const out = { platform, title: '', thumbnail: '' };
  const enc = encodeURIComponent(url);
  const tries = [];
  if (platform === 'youtube') {
    const id = youtubeId(url);
    if (id) out.thumbnail = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    tries.push(`https://www.youtube.com/oembed?format=json&url=${enc}`);
  } else if (platform === 'tiktok') {
    tries.push(`https://www.tiktok.com/oembed?url=${enc}`);
  }
  if (platform !== 'facebook') tries.push(`https://noembed.com/embed?url=${enc}`);
  for (const t of tries) {
    try {
      const j = await getJson(t);
      if (j.title && !out.title) out.title = j.title;
      if (j.thumbnail_url && !out.thumbnail) out.thumbnail = j.thumbnail_url;
      if (out.title && out.thumbnail) break;
    } catch { /* thử nguồn kế tiếp */ }
  }
  return out;
}

/* ---------- images ---------- */
async function resizeToJpeg(blob) {
  const bmp = await createImageBitmap(blob);
  const w = Math.min(640, bmp.width);
  const h = Math.round((bmp.height * w) / bmp.width);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const dataUrl = c.toDataURL('image/jpeg', 0.82);
  return { dataUrl, b64: dataUrl.split(',')[1] };
}
async function mirrorImage(url) {
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) throw new Error('fetch');
  return resizeToJpeg(await r.blob());
}

/* ---------- GitHub API ---------- */
function ghUrl(path, withRef) {
  const base = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  return withRef ? `${base}?ref=${encodeURIComponent(cfg.branch)}&t=${Date.now()}` : base;
}
function ghHeaders(accept = 'application/vnd.github+json') {
  return { Authorization: `Bearer ${cfg.token}`, Accept: accept };
}
async function putFile(path, b64, message) {
  let sha;
  const g = await fetch(ghUrl(path, true), { headers: ghHeaders() });
  if (g.ok) sha = (await g.json()).sha;
  else if (g.status !== 404) throw new Error(await ghError(g));
  const body = { message, content: b64, branch: cfg.branch };
  if (sha) body.sha = sha;
  const p = await fetch(ghUrl(path), { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) });
  if (!p.ok) throw new Error(await ghError(p));
}
async function ghError(r) {
  let m = '';
  try { m = (await r.json()).message; } catch {}
  if (r.status === 401) return 'Token sai hoặc đã hết hạn.';
  if (r.status === 403 || r.status === 404) return `Không có quyền ghi vào repo (${m || r.status}). Kiểm tra token có quyền Contents: Read and write.`;
  return m || `Lỗi ${r.status}`;
}
const serialize = () => JSON.stringify({
  videos: state.videos.map(v => Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('_')))),
}, null, 2) + '\n';
async function saveCatalog(message) {
  await putFile(cfg.path, toB64(serialize()), message);
}

/* ---------- load ---------- */
async function loadVideos() {
  let data = null;
  if (isAdmin()) { // quản trị: đọc bản mới nhất thẳng từ GitHub (không chờ Pages build)
    try {
      const r = await fetch(ghUrl(cfg.path, true), { headers: ghHeaders('application/vnd.github.raw+json') });
      if (r.ok) data = JSON.parse(await r.text());
    } catch {}
  }
  if (!data) {
    try { data = await getJson('videos.json?t=' + Date.now()); } catch { data = { videos: [] }; }
  }
  state.videos = Array.isArray(data) ? data : data.videos || [];
}

/* ---------- render ---------- */
function allTags() {
  const m = new Map();
  state.videos.forEach(v => (v.tags || []).forEach(t => m.set(t, (m.get(t) || 0) + 1)));
  return m;
}
function visible() {
  const q = norm(state.q);
  return state.videos
    .filter(v => [...state.active].every(t => (v.tags || []).includes(t)))
    .filter(v => !q || norm([v.title, v.description, ...(v.tags || [])].join(' ')).includes(q))
    .sort((a, b) => (b.added || '').localeCompare(a.added || ''));
}
function renderFilters() {
  const box = $('#filters');
  box.replaceChildren();
  const tags = allTags();
  for (const t of [...state.active]) if (!tags.has(t)) state.active.delete(t);
  box.append(el('button', {
    class: 'chip' + (state.active.size ? '' : ' on'), type: 'button',
    text: 'Tất cả', onclick: () => { state.active.clear(); render(); },
  }));
  [...tags.entries()].sort((a, b) => a[0].localeCompare(b[0], 'vi')).forEach(([t, n]) => {
    box.append(el('button', {
      class: 'chip' + (state.active.has(t) ? ' on' : ''), type: 'button',
      onclick: () => { state.active.has(t) ? state.active.delete(t) : state.active.add(t); render(); },
    }, t, el('small', { text: n })));
  });
}
function renderCard(v) {
  const p = PLATFORMS[v.platform] || PLATFORMS.other;
  const src = v._preview || v.thumbnail;
  const thumb = el('div', { class: 'thumb' }, el('div', { class: 'ph', text: '∑' }));
  if (src) {
    const img = el('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => img.remove());
    thumb.prepend(img);
  }
  thumb.append(el('span', { class: 'badge', style: `background:${p.color}`, text: p.name }));
  const card = el('article', { class: 'card' },
    el('a', { class: 'link', href: v.url, target: '_blank', rel: 'noopener noreferrer' },
      thumb,
      el('div', { class: 'info' },
        el('h3', { text: v.title || '(chưa đặt tên)' }),
        v.description ? el('p', { text: v.description }) : null,
        (v.tags || []).length ? el('div', { class: 'tags' }, v.tags.map(t => el('span', { class: 'tag', text: t }))) : null,
      )));
  if (isAdmin()) card.append(el('button', { class: 'edit-btn', type: 'button', text: '✎ Sửa', onclick: () => openEditor(v) }));
  return card;
}
function render() {
  renderFilters();
  const list = visible();
  const grid = $('#grid');
  grid.replaceChildren(...list.map(renderCard));
  $('#count').textContent = state.videos.length ? `${list.length} clip` : '';
  const empty = $('#empty');
  empty.hidden = list.length > 0;
  empty.textContent = state.videos.length
    ? 'Không có clip nào khớp bộ lọc.'
    : isAdmin() ? 'Chưa có clip nào. Bấm “+ Thêm clip” để bắt đầu.' : 'Chưa có clip nào.';
  $('#btn-add').hidden = !isAdmin();
}

/* ---------- editor ---------- */
const ed = { video: null, isNew: false, tags: [], pending: null, busy: false };

function renderEditorTags() {
  const box = $('#f-tags');
  box.replaceChildren(...ed.tags.map(t => el('button', {
    class: 'chip', type: 'button', title: 'Bấm để bỏ tag',
    onclick: () => { ed.tags = ed.tags.filter(x => x !== t); renderEditorTags(); },
  }, t, ' ✕')));
  const pool = [...new Set([...DEFAULT_TAGS, ...allTags().keys()])].filter(t => !ed.tags.includes(t));
  $('#f-tag-suggest').replaceChildren(...pool.map(t => el('button', {
    class: 'chip', type: 'button', text: '+ ' + t,
    onclick: () => addTag(t),
  })));
}
function addTag(raw) {
  const t = cleanTag(raw);
  if (!t) return;
  const dup = ed.tags.find(x => norm(x) === norm(t));
  if (!dup) {
    const existing = [...allTags().keys(), ...DEFAULT_TAGS].find(x => norm(x) === norm(t));
    ed.tags.push(existing || t);
  }
  $('#f-tag-input').value = '';
  renderEditorTags();
}
function showThumbPreview(src) {
  const img = $('#f-thumb-preview');
  if (src) { img.src = src; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
}
function openEditor(v) {
  ed.isNew = !v;
  ed.video = v || { id: newId(), url: '', platform: 'other', title: '', description: '', tags: [], thumbnail: '', added: new Date().toISOString() };
  ed.tags = [...(ed.video.tags || [])];
  ed.pending = null;
  $('#editor-title').textContent = ed.isNew ? 'Thêm clip' : 'Sửa clip';
  $('#f-url').value = ed.video.url;
  $('#f-title').value = ed.video.title;
  $('#f-desc').value = ed.video.description || '';
  $('#f-thumb-url').value = ed.video.thumbnail && !ed.video.thumbnail.startsWith(THUMB_DIR + '/') ? ed.video.thumbnail : '';
  $('#f-thumb-file').value = '';
  showThumbPreview(ed.video._preview || ed.video.thumbnail);
  $('#f-delete').hidden = ed.isNew;
  setStatus($('#f-status'), '');
  renderEditorTags();
  $('#editor').showModal();
}
async function autofill(force) {
  const url = $('#f-url').value.trim();
  if (!url) return;
  const st = $('#f-status');
  setStatus(st, 'Đang lấy thông tin…');
  const m = await fetchMeta(url);
  ed.video.platform = m.platform;
  if (m.title && (force || !$('#f-title').value.trim())) $('#f-title').value = m.title;
  if (m.thumbnail && !ed.pending && (force || !$('#f-thumb-url').value.trim())) {
    $('#f-thumb-url').value = m.thumbnail;
    showThumbPreview(m.thumbnail);
  }
  setStatus(st,
    m.title || m.thumbnail
      ? 'Đã điền thông tin tự động — kiểm tra lại trước khi lưu.'
      : 'Không tự lấy được (thường gặp với Facebook). Hãy nhập tên và chọn ảnh bìa thủ công.',
    m.title || m.thumbnail ? 'ok' : '');
}
async function onSave(e) {
  e.preventDefault();
  if (ed.busy) return;
  const v = ed.video;
  const url = $('#f-url').value.trim();
  const title = $('#f-title').value.trim();
  if (!url || !title) return;
  const pendingTag = $('#f-tag-input').value;
  if (pendingTag.trim()) addTag(pendingTag);

  ed.busy = true;
  $('#f-save').disabled = true;
  const st = $('#f-status');
  const snapshot = JSON.stringify(state.videos);
  try {
    const next = { ...v, url, title, platform: detectPlatform(url), description: $('#f-desc').value.trim(), tags: [...ed.tags] };
    let thumbUrl = $('#f-thumb-url').value.trim();

    // ảnh bìa: ảnh người dùng chọn > ảnh từ link (sao chép về repo nếu được) > giữ nguyên
    let img = ed.pending;
    if (!img && thumbUrl && next.platform !== 'youtube' && !thumbUrl.startsWith(THUMB_DIR + '/')) {
      setStatus(st, 'Đang sao chép ảnh bìa về repo…');
      try { img = await mirrorImage(thumbUrl); } catch { img = null; }
    }
    if (img) {
      setStatus(st, 'Đang tải ảnh bìa lên GitHub…');
      const path = `${THUMB_DIR}/${next.id}.jpg`;
      await putFile(path, img.b64, `Ảnh bìa: ${title}`);
      next.thumbnail = path;
      next._preview = img.dataUrl; // hiển thị ngay, vì Pages cần ~1 phút để cập nhật
    } else {
      const keepLocal = v.thumbnail && v.thumbnail.startsWith(THUMB_DIR + '/') ? v.thumbnail : '';
      next.thumbnail = thumbUrl || keepLocal;
    }

    setStatus(st, 'Đang lưu lên GitHub…');
    if (ed.isNew) state.videos.push(next);
    else state.videos = state.videos.map(x => (x.id === next.id ? next : x));
    await saveCatalog(`${ed.isNew ? 'Thêm' : 'Sửa'} clip: ${title}`);
    $('#editor').close();
    render();
    toast('Đã lưu. Trang công khai sẽ cập nhật sau khoảng 1 phút.');
  } catch (err) {
    state.videos = JSON.parse(snapshot);
    setStatus(st, 'Lỗi: ' + err.message, 'err');
  } finally {
    ed.busy = false;
    $('#f-save').disabled = false;
  }
}
async function onDelete() {
  if (ed.busy || !confirm('Xoá clip này khỏi trang?')) return;
  ed.busy = true;
  const snapshot = JSON.stringify(state.videos);
  const st = $('#f-status');
  try {
    setStatus(st, 'Đang xoá…');
    state.videos = state.videos.filter(x => x.id !== ed.video.id);
    await saveCatalog(`Xoá clip: ${ed.video.title}`);
    $('#editor').close();
    render();
    toast('Đã xoá.');
  } catch (err) {
    state.videos = JSON.parse(snapshot);
    setStatus(st, 'Lỗi: ' + err.message, 'err');
  } finally { ed.busy = false; }
}

/* ---------- settings ---------- */
function openSettings() {
  $('#s-owner').value = cfg.owner;
  $('#s-repo').value = cfg.repo;
  $('#s-branch').value = cfg.branch;
  $('#s-path').value = cfg.path;
  $('#s-token').value = cfg.token;
  $('#s-logout').hidden = !cfg.token;
  setStatus($('#s-status'), isAdmin() ? 'Đang ở chế độ quản trị.' : '');
  $('#settings').showModal();
}
async function onSettingsSubmit(e) {
  e.preventDefault();
  const next = {
    owner: $('#s-owner').value.trim(), repo: $('#s-repo').value.trim(),
    branch: $('#s-branch').value.trim() || 'main', path: $('#s-path').value.trim() || 'videos.json',
    token: $('#s-token').value.trim(),
  };
  const st = $('#s-status');
  setStatus(st, 'Đang kiểm tra…');
  try {
    const r = await fetch(`https://api.github.com/repos/${next.owner}/${next.repo}`, {
      headers: { Authorization: `Bearer ${next.token}`, Accept: 'application/vnd.github+json' },
    });
    if (!r.ok) throw new Error(r.status === 401 ? 'Token sai hoặc hết hạn.' : 'Không thấy repo (kiểm tra owner/tên repo/quyền của token).');
    const j = await r.json();
    if (j.permissions && !j.permissions.push) throw new Error('Token chỉ đọc. Cần quyền Contents: Read and write.');
    cfg = next;
    saveCfg();
    $('#settings').close();
    await loadVideos();
    render();
    toast('Đã bật chế độ quản trị.');
  } catch (err) {
    setStatus(st, err.message, 'err');
  }
}
async function onLogout() {
  cfg.token = '';
  saveCfg();
  $('#settings').close();
  await loadVideos();
  render();
  toast('Đã đăng xuất.');
}

/* ---------- init ---------- */
function bind() {
  $('#search').addEventListener('input', e => { state.q = e.target.value; render(); });
  $('#btn-add').addEventListener('click', () => openEditor(null));
  $('#btn-settings').addEventListener('click', openSettings);

  $('#editor-form').addEventListener('submit', onSave);
  $('#f-cancel').addEventListener('click', () => $('#editor').close());
  $('#f-delete').addEventListener('click', onDelete);
  $('#f-fetch').addEventListener('click', () => autofill(true));
  $('#f-url').addEventListener('change', () => autofill(false));
  $('#f-tag-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag($('#f-tag-input').value.replace(/,/g, '')); }
  });
  $('#f-thumb-url').addEventListener('input', e => { ed.pending = null; $('#f-thumb-file').value = ''; showThumbPreview(e.target.value.trim()); });
  $('#f-thumb-file').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      ed.pending = await resizeToJpeg(f);
      showThumbPreview(ed.pending.dataUrl);
      $('#f-thumb-url').value = '';
    } catch { setStatus($('#f-status'), 'Không đọc được ảnh này.', 'err'); }
  });

  $('#settings-form').addEventListener('submit', onSettingsSubmit);
  $('#s-cancel').addEventListener('click', () => $('#settings').close());
  $('#s-logout').addEventListener('click', onLogout);
}

(async function init() {
  bind();
  await loadVideos();
  render();
})();
