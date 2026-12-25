/* 慢熟成長樹＋待開發空地：把「成長型心態」放進小鎮 */
import { TIMELINE, GROWTH_FLIPS, LINE_OA_ID, STAMPS } from './config.js?v=20261225e';
import { $$, esc } from './store.js?v=20261225e';
import { growLevel } from './world.js?v=20261225e';

const md = d => d.slice(5).replace('-', '/');

export const growPanel = {
  title: '慢熟成長樹',
  html: () => {
    const { n, N, s } = growLevel();
    const stage = n === 0 ? '一顆小種子' : n < N / 2 ? '冒出新芽的小樹' : n < N ? '慢慢長高的樹' : s >= 5 ? '開花又結果的大樹' : '枝葉茂密的大樹';
    return `
      <div class="guide"><img src="img/guide/walk.webp" alt=""><p>「慢熟」其實就是<b>成長型心態</b>：相信能力和關係，都是可以一點一點長出來的。</p></div>
      <section class="bag" aria-labelledby="gT1">
        <h3 id="gT1" class="wk">你的成長樹：${esc(stage)}</h3>
        <div class="g-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${n}" aria-label="逛過的房子"><i style="width:${Math.round(n / N * 100)}%"></i></div>
        <p class="muted">逛過 ${n} / ${N} 棟房子，集了 ${s} / ${STAMPS.length} 個章。</p>
        <ul class="list">
          <li>每逛一棟房子，樹就長高一點、多一片葉子。</li>
          <li>集到 3 個章，樹會開花。</li>
          <li>集滿 5 個章，樹會結出紅色的咖啡果。</li>
        </ul>
      </section>
      <section class="bag" aria-labelledby="gT2">
        <h3 id="gT2" class="wk">「還沒」的力量：換個說法</h3>
        <p class="muted">點一下卡片，把卡住的那句話翻成會長大的說法。</p>
        <div class="g-flips">${GROWTH_FLIPS.map(([a, b], i) => `
          <button type="button" class="g-flip" aria-pressed="false" data-i="${i}">
            <span class="g-front"><small>卡住的時候</small>${esc(a)}</span>
            <span class="g-back wk"><small>換個說法</small>${esc(b)}</span>
          </button>`).join('')}</div>
      </section>
      <section class="bag" aria-labelledby="gT3">
        <h3 id="gT3" class="wk">小鎮成長日記</h3>
        <p class="muted">小鎮跟大家一樣，也是一點一點長大的。</p>
        <ol class="g-time">${TIMELINE.map(([d, t]) => `<li><b>${esc(md(d))}</b><span>${esc(t)}</span></li>`).join('')}</ol>
        <p class="muted">島上還有幾塊「待開發空地」，是留給小鎮繼續長大的地方。</p>
      </section>`;
  },
  bind() {
    $$('.g-flip').forEach(el => (el.onclick = () => {
      const on = !el.classList.contains('on');
      el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on));
    }));
  },
};

export const plotPanel = {
  title: '待開發空地',
  html: () => `
    <div class="guide"><img src="img/guide/point.webp" alt=""><p>這塊地還沒蓋房子。不是不會蓋，是<b>還沒</b>。</p></div>
    <section class="bag">
      <p>心理學家卡蘿・杜維克說，一句「還沒（yet）」，就能把「我做不到」變成「我正在學」。</p>
      <p>慢熟小鎮也是這樣：先把地留著，等想法慢慢長出來，再一棟一棟蓋。</p>
    </section>
    <form class="bag" id="plotForm" aria-labelledby="plotT">
      <h3 id="plotT" class="wk">你希望這裡蓋什麼？</h3>
      <label>寫下你的點子<textarea id="plotIdea" maxlength="120" rows="3" placeholder="例如：照顧者喘息咖啡館、親子情緒遊戲屋⋯⋯"></textarea></label>
      <a class="btn" id="plotSend" href="#" target="_blank" rel="noopener">用 LINE 告訴吱吱</a>
      <p class="muted">說不定下一棟房子，就是你的點子。</p>
    </form>`,
  bind() {
    const a = document.getElementById('plotSend'), t = document.getElementById('plotIdea');
    const upd = () => { a.href = `https://line.me/R/oaMessage/${encodeURIComponent(LINE_OA_ID)}/?${encodeURIComponent('【慢熟小鎮空地點子】我希望這裡蓋：' + (t.value.trim() || ''))}`; };
    t.oninput = upd; upd();
  },
};
