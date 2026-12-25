/* 學員分享屋：課程結束後，學員掃 QR Code 來寫心得、傳照片。吱吱在試算表打勾才會上牆。 */
import { SHARE_EVENTS, LINE_OA_ID } from './config.js?v=20261225e';
import { getShares, submitShare } from './api.js?v=20261225e';
import { $, esc, escBr } from './store.js?v=20261225e';

const MAX_PHOTOS = 3, MAX_TEXT = 300;
const evFromUrl = () => new URLSearchParams(location.search).get('ev') || '';

/** 照片縮到長邊 1280px、轉成 JPEG，回傳 base64（不含開頭） */
function shrink(file) {
  return new Promise((ok, bad) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.82).split(',')[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('img')); };
    img.src = url;
  });
}

const wallHtml = list => list.map(s => `
  <article class="sh-card">
    ${s.photos?.length ? `<div class="sh-photos n${Math.min(s.photos.length, 3)}">${s.photos.map(u => `<img src="${esc(u)}" alt="${esc(s.event || '活動')}的照片" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>` : ''}
    ${s.text ? `<p class="wk">${escBr(s.text)}</p>` : ''}
    <p class="sh-meta">${s.event ? `<span class="kind">${esc(s.event)}</span>` : ''}— ${esc(s.from || '匿名')}・${esc(String(s.date).slice(5).replace('-', '/'))}</p>
  </article>`).join('');

export const sharePanel = {
  title: '學員分享屋',
  html: () => {
    const ev = evFromUrl();
    return `
      <div class="guide"><img src="img/guide/clap.webp" alt=""><p>謝謝你來參加！把今天的收穫、心情或照片留給吱吱吧，一句話也很好。</p></div>
      <form class="bag" id="shForm" aria-labelledby="shT">
        <h3 id="shT" class="wk">寫下今天的心得</h3>
        <label>參加的活動<input type="text" id="shEv" maxlength="30" list="shEvList" value="${esc(ev)}" placeholder="例如：樂齡人際關係課"></label>
        <datalist id="shEvList">${SHARE_EVENTS.map(e => `<option value="${esc(e)}">`).join('')}</datalist>
        <label>心得或感想<textarea id="shText" maxlength="${MAX_TEXT}" rows="4" placeholder="例如：今天最有感的是⋯⋯／回家想試試看⋯⋯"></textarea></label>
        <p class="muted sh-count"><span id="shN">0</span> / ${MAX_TEXT}</p>
        <label>暱稱（可不填）<input type="text" id="shName" maxlength="10" autocomplete="off" placeholder="例如：小芳"></label>
        <label class="sh-file">上傳照片（最多 ${MAX_PHOTOS} 張，可不傳）<input type="file" id="shFile" accept="image/*" multiple></label>
        <div class="sh-prev" id="shPrev"></div>
        <input type="text" id="shWeb" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
        <label class="check"><input type="checkbox" id="shOkText"> 同意心得用暱稱放上分享牆</label>
        <label class="check" id="shOkPhotoRow" hidden><input type="checkbox" id="shOkPhoto"> 照片裡的人都同意公開，可以放上分享牆</label>
        <p class="muted">沒有勾選的話，只有吱吱看得到。照片裡有孩子的話，請先問過家長；未滿 18 歲請由家長陪同填寫。請不要留下電話、地址或真實全名。</p>
        <button class="btn" type="submit" id="shSubmit">送出給吱吱</button>
        <p class="muted" id="shMsg" aria-live="polite"></p>
      </form>
      <h3 class="wk">學員分享牆</h3>
      <div class="sh-wall" id="shWall" aria-live="polite"><p class="muted">分享牆載入中…</p></div>`;
  },
  bind() {
    const files = [];
    const prev = $('#shPrev'), msg = $('#shMsg');
    $('#shText').oninput = e => ($('#shN').textContent = e.target.value.length);
    const drawPrev = () => {
      prev.innerHTML = files.map((f, i) => `<figure><img src="${URL.createObjectURL(f)}" alt=""><button type="button" data-i="${i}" aria-label="移除這張照片">×</button></figure>`).join('');
      $('#shOkPhotoRow').hidden = !files.length;
      prev.querySelectorAll('button').forEach(b => (b.onclick = () => { files.splice(+b.dataset.i, 1); drawPrev(); }));
    };
    $('#shFile').onchange = e => {
      let skipped = 0;
      for (const f of e.target.files) { if (f.type.startsWith('image/') && files.length < MAX_PHOTOS) files.push(f); else skipped++; }
      msg.textContent = skipped ? `最多 ${MAX_PHOTOS} 張喔，多的先不放。` : '';
      e.target.value = ''; drawPrev();
    };
    const lineFallback = (ev, text) => {
      const t = `【學員分享】${ev ? `活動：${ev}\n` : ''}${text}`;
      return `<a class="btn light" href="https://line.me/R/oaMessage/${encodeURIComponent(LINE_OA_ID)}/?${encodeURIComponent(t)}" target="_blank" rel="noopener">改用 LINE 傳給吱吱（照片可以在 LINE 裡傳）</a>`;
    };
    $('#shForm').onsubmit = async e => {
      e.preventDefault();
      const ev = $('#shEv').value.trim(), text = $('#shText').value.trim(), name = $('#shName').value.trim();
      if (!text && !files.length) { msg.textContent = '寫一句心得或放一張照片再送出喔。'; return; }
      const btn = $('#shSubmit'); btn.disabled = true; btn.textContent = files.length ? '照片上傳中…' : '送出中…';
      let photos = [];
      try { photos = await Promise.all(files.map(shrink)); } catch (err) { photos = []; }
      const r = await submitShare({ event: ev, text, name, agreeText: $('#shOkText').checked, agreePhoto: $('#shOkPhoto').checked, photos, website: $('#shWeb').value });
      btn.disabled = false; btn.textContent = '送出給吱吱';
      if (r && r.ok) {
        const pub = $('#shOkText').checked || $('#shOkPhoto').checked;
        $('#shForm').innerHTML = `<div class="guide"><img src="img/guide/heart.webp" alt=""><p><b>收到了，謝謝你！</b><br>吱吱看過後，${pub ? '會挑選放上分享牆。' : '會好好收著。'}</p></div>`;
      } else {
        msg.innerHTML = `${r?.error === 'slow_down' ? '現在分享的人好多，請過幾分鐘再試一次。' : '網站這邊暫時送不出去。'}<br>${lineFallback(ev, text)}`;
      }
    };
    getShares().then(list => {
      const box = $('#shWall'); if (!box) return;
      if (!list) { box.innerHTML = '<p class="muted">分享牆準備中，先把你的心得留給吱吱吧。</p>'; return; }
      box.innerHTML = list.length ? wallHtml(list) : '<p class="muted">分享牆還在等第一則分享。</p>';
    });
  },
};
