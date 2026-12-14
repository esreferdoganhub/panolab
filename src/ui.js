/* PanoLab — küçük arayüz yardımcıları */
(function (root) {
  'use strict';

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const store = {
    get(k, d) { try { const v = localStorage.getItem('panolab.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('panolab.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  /* Paylaşım kodu: JSON → deflate → base64url */
  const b64 = {
    enc(bytes) { let s = ''; bytes.forEach(b => (s += String.fromCharCode(b))); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const s = atob(str); return Uint8Array.from(s, c => c.charCodeAt(0)); }
  };
  async function pipe(bytes, stream) {
    const out = new Blob([bytes]).stream().pipeThrough(stream);
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  async function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream !== 'undefined') {
      try { return 'PL1-' + b64.enc(await pipe(bytes, new CompressionStream('deflate-raw'))); } catch (e) { /* düz kodla devam */ }
    }
    return 'PL0-' + b64.enc(bytes);
  }
  async function decode(code) {
    code = String(code || '').trim().replace(/^.*[#&]kod=/, '').replace(/\s+/g, '');
    const m = code.match(/^PL([01])-(.+)$/);
    if (!m) throw new Error('Bu bir PanoLab kodu değil. Kod “PL1-” ile başlamalı.');
    let bytes = b64.dec(m[2]);
    if (m[1] === '1') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  async function copyText(text, fallbackEl) {
    try { await navigator.clipboard.writeText(text); toast('Panoya kopyalandı'); return true; }
    catch (e) {
      if (fallbackEl) { fallbackEl.focus(); fallbackEl.select(); }
      toast('Kopyalanamadı. Metin seçildi, Ctrl+C / ⌘C ile kopyalayın.');
      return false;
    }
  }

  let toastTimer;
  function toast(msg, kind) {
    let el = document.getElementById('toast');
    if (!el) { el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
    el.textContent = msg; el.className = 'show ' + (kind || '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = ''), 3200);
  }

  /* Basit modal: içerik + butonlar. Tarayıcı confirm() yerine. */
  function modal(title, body, buttons) {
    const back = h('div', { class: 'modal-back', onclick: e => { if (e.target === back) close(); } });
    const close = () => back.remove();
    const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('h3', null, title), body,
      h('div', { class: 'modal-btns' }, (buttons || [{ label: 'Kapat' }]).map(b =>
        h('button', { class: 'btn ' + (b.primary ? 'primary' : '') + (b.danger ? ' danger' : ''), onclick: () => { if (!b.keep) close(); b.on && b.on(); } }, b.label))));
    back.append(box); document.body.append(back);
    const f = box.querySelector('input,textarea,button.primary'); f && f.focus();
    back.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    return { close, box };
  }

  function shareModal(title, obj) {
    const ta = h('textarea', { id: 'share-code', class: 'code-box', readonly: true, rows: 5 }, 'Kod hazırlanıyor…');
    const link = h('input', { id: 'share-link', class: 'code-box', readonly: true });
    const body = h('div', { class: 'stack' },
      h('p', { class: 'muted' }, 'Bu kodu öğrencilerinize gönderin. Öğrenciler PanoLab’de “Öğretmen → Kod ile aç” bölümüne yapıştırarak açar.'),
      ta,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => copyText(ta.value, ta) }, 'Kodu kopyala')),
      h('details', null, h('summary', null, 'Bağlantı olarak paylaş'),
        h('p', { class: 'muted small' }, 'PanoLab dosyasını kendi web sitenizde (ör. GitHub Pages) yayınladıysanız bu bağlantı içeriği doğrudan açar.'),
        link, h('button', { class: 'btn', onclick: () => copyText(link.value, link) }, 'Bağlantıyı kopyala')));
    modal(title, body);
    encode(obj).then(code => { ta.value = code; link.value = location.href.split('#')[0] + '#kod=' + code; });
  }

  const uid = () => Math.random().toString(36).slice(2, 9);

  /* Sürüklenebilir yüzen panel: tutamaktan tutup kap içinde taşınır, yeri hatırlanır.
     Tutamağa çift tıklayınca varsayılan yerine döner. */
  function draggable(el, handle, key) {
    const box = () => el.offsetParent || el.parentElement;
    const clamp = (x, y) => {
      const b = box(); if (!b) return [x, y];
      return [Math.max(0, Math.min(x, b.clientWidth - el.offsetWidth)), Math.max(0, Math.min(y, b.clientHeight - Math.min(el.offsetHeight, 40)))];
    };
    const place = (x, y) => { [x, y] = clamp(x, y); el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; return [x, y]; };
    const reset = () => { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; };
    const saved = key && store.get('pos.' + key, null);
    el._applyPos = () => { const s = key && store.get('pos.' + key, null); if (s && box() && box().clientWidth) place(s[0], s[1]); };
    if (saved) requestAnimationFrame(el._applyPos);
    handle.classList.add('drag-handle'); handle.title = handle.title || 'Sürükleyerek taşıyın · çift tıklayınca yerine döner';
    let d = null;
    handle.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      e.preventDefault(); handle.setPointerCapture(e.pointerId);
      d = { x: e.clientX, y: e.clientY, l: el.offsetLeft, t: el.offsetTop }; el.classList.add('dragging');
    });
    handle.addEventListener('pointermove', e => { if (d) place(d.l + e.clientX - d.x, d.t + e.clientY - d.y); });
    const end = () => { if (!d) return; d = null; el.classList.remove('dragging'); if (key) store.set('pos.' + key, [el.offsetLeft, el.offsetTop]); };
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
    handle.addEventListener('dblclick', e => { if (e.target.closest('button')) return; reset(); if (key) store.set('pos.' + key, null); });
    if (root.ResizeObserver && !el._ro) el._ro = new ResizeObserver(() => { if (el.style.left && el.offsetParent) place(el.offsetLeft, el.offsetTop); }).observe(document.body);
  }

  function fullscreen(el, onChange) {
    const native = () => (document.fullscreenElement || document.webkitFullscreenElement) === el;
    const isFull = () => native() || el.classList.contains('viewport-fs');
    const events = new AbortController();
    const options = { signal: events.signal };
    let shown = false, desired = false, pending = false;
    const sync = () => {
      const active = isFull();
      if (active === shown) return;
      desired = shown = active;
      el.classList.toggle('is-full', active);
      onChange(active);
    };
    const css = active => { el.classList.toggle('viewport-fs', active); sync(); };
    const toggle = async (active = !(isFull() || pending && desired)) => {
      if (pending && active) return;
      desired = active;
      if (!active) {
        css(false);
        if (native()) {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          try { await exit?.call(document); } catch (_) { sync(); }
        }
        return;
      }
      if (isFull() || !el.isConnected) return;
      const request = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!request) { css(true); return; }
      pending = true;
      try {
        await request.call(el);
        if (!desired && native()) await toggle(false);
        else sync();
      } catch (_) {
        if (desired && el.isConnected) css(true);
      } finally { pending = false; }
    };
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(type =>
      document.addEventListener(type, () => {
        if (native() && !desired) toggle(false);
        else sync();
      }, options));
    return { isFull, toggle, dispose() { toggle(false); events.abort(); } };
  }

  root.UI = { h, $, esc, store, encode, decode, copyText, toast, modal, shareModal, uid, draggable, fullscreen };
})(window);
