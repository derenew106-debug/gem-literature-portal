/* 大千AI百寶袋・珠寶鑑定權威文獻資料庫（site/app.js）
 * 支援：本地備份防破圖、行內圖文對位穿插、全文檢索、鑑定快搜晶片、品種/機構/標籤篩選、
 * 專注閱讀模式、字級記憶、自動章節大綱 (TOC)、燈箱左右切換、總目錄檢索、
 * 8 大品種峰位速查、3 篇長篇 PDF 深度全譯、165 份綜合期刊索引與深淺色記憶
 */
(function () {
  let ARTICLES = [], MASTER = [], CHEATS = [], DEEP = [], JOURNALS = [], GUILD_REPORTS = [], MISLABELED = [];
  let state = { tab: 'articles', kw: '', variety: '', inst: '', tag: '', sort: 'size', showStubs: false, limit: 36, filtered: [], curIdx: -1 };
  let mState = { kw: '', variety: '', inst: '' };
  let jState = { kw: '', inst: '', view: 'cards', filtered: [], curIdx: -1 };
  let readerMode = 'articles';
  let lbList = [], lbIdx = 0;

  const $ = id => document.getElementById(id);
  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function inlineMd(s) {
    let o = esc(s);
    o = o.replace(/`([^`]+)`/g, '<code>$1</code>');
    o = o.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    o = o.replace(/(^|\s)\*([^*]+)\*(?=\s|$|[.,;:!?，。；：])/g, '$1<em>$2</em>');
    o = o.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    o = o.replace(/(^|[^"'=])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    return o;
  }

  function makeFigHtml(im) {
    const obj = typeof im === 'string' ? { local: '', orig: im, alt: '' } : (im || {});
    const src = obj.local || obj.orig;
    if (!src) return '';
    const fallback = obj.orig ? ` onerror="if(this.dataset.fb){this.parentElement.remove();}else{this.dataset.fb=1;this.src='${esc(obj.orig)}';}"` : ` onerror="this.parentElement.remove()"`;
    const cap = obj.alt ? `<figcaption>${esc(obj.alt)}</figcaption>` : '';
    return `<figure class="inline-fig"><img src="${esc(src)}" alt="${esc(obj.alt || '')}" loading="lazy"${fallback} onclick="window.__zoom(this)" />${cap}</figure>`;
  }

  function renderMdWithInlineImages(md, imgs, addHeadingIds) {
    const lines = String(md || '').split(/\r?\n/);
    const blocks = [];
    const toc = [];
    let hCount = 0;
    let bufUl = [], bufOl = [], bufTbl = [];
    function flushUl() { if (bufUl.length) { blocks.push('<ul>' + bufUl.join('') + '</ul>'); bufUl = []; } }
    function flushOl() { if (bufOl.length) { blocks.push('<ol>' + bufOl.join('') + '</ol>'); bufOl = []; } }
    function flushTbl() { if (bufTbl.length) { blocks.push('<table>' + bufTbl.join('') + '</table>'); bufTbl = []; } }
    function flushAll() { flushUl(); flushOl(); flushTbl(); }

    for (const ln of lines) {
      const s = ln.trim();
      if (!s) { flushAll(); continue; }
      if (s.startsWith('|') && s.endsWith('|')) {
        flushUl(); flushOl();
        const cells = s.slice(1, -1).split('|').map(c => c.trim());
        if (cells.every(c => /^:?[-]+:?$/.test(c))) continue;
        const tag = bufTbl.length === 0 ? 'th' : 'td';
        bufTbl.push('<tr>' + cells.map(c => `<${tag}>${inlineMd(c)}</${tag}>`).join('') + '</tr>');
        continue;
      } else { flushTbl(); }
      if (/^---+$/.test(s)) { flushAll(); blocks.push('<hr/>'); continue; }
      if (s.startsWith('### ')) {
        flushAll();
        const txt = s.slice(4);
        const hid = addHeadingIds ? `toc-h-${++hCount}` : '';
        if (addHeadingIds) toc.push({ id: hid, level: 3, text: txt });
        blocks.push(`<h3${hid ? ` id="${hid}"` : ''}>${inlineMd(txt)}</h3>`);
        continue;
      }
      if (s.startsWith('## ')) {
        flushAll();
        const txt = s.slice(3);
        const hid = addHeadingIds ? `toc-h-${++hCount}` : '';
        if (addHeadingIds) toc.push({ id: hid, level: 2, text: txt });
        blocks.push(`<h2${hid ? ` id="${hid}"` : ''}>${inlineMd(txt)}</h2>`);
        continue;
      }
      if (s.startsWith('# ')) { flushAll(); blocks.push(`<h1>${inlineMd(s.slice(2))}</h1>`); continue; }
      if (s.startsWith('> ')) { flushAll(); blocks.push(`<blockquote>${inlineMd(s.slice(2))}</blockquote>`); continue; }
      if (/^[-*+] /.test(s)) { flushOl(); bufUl.push(`<li>${inlineMd(s.slice(2))}</li>`); continue; }
      const imgM = s.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgM) {
        flushAll();
        const alt = imgM[1].trim();
        const src = imgM[2].trim();
        const cap = alt ? `<figcaption>${inlineMd(alt)}</figcaption>` : '';
        blocks.push(`<figure class="inline-fig"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" onclick="window.__zoom(this)" />${cap}</figure>`);
        continue;
      }
      if (/^\d+\. /.test(s)) { flushUl(); bufOl.push(`<li>${inlineMd(s.replace(/^\d+\. /, ''))}</li>`); continue; }
      flushAll();
      blocks.push(`<p>${inlineMd(s)}</p>`);
    }
    flushAll();

    let html = '';
    if (!imgs || !imgs.length) {
      html = blocks.join('\n');
    } else {
      let metaEnd = 0;
      for (let i = 0; i < Math.min(blocks.length, 12); i++) {
        if (blocks[i] === '<hr/>') { metaEnd = i + 1; break; }
      }
      const contentIdxs = [];
      for (let i = metaEnd; i < blocks.length; i++) {
        if (blocks[i].startsWith('<p>')) contentIdxs.push(i);
      }
      if (!contentIdxs.length) {
        html = blocks.join('\n') + '\n' + imgs.map(makeFigHtml).join('\n');
      } else {
        const insertions = new Map();
        const addAt = (idx, fig) => {
          if (!insertions.has(idx)) insertions.set(idx, []);
          insertions.get(idx).push(fig);
        };
        const remaining = [];
        imgs.forEach(im => {
          const m = (im.alt || '').match(/(?:fig(?:ure)?\.?\s*|圖\s*)(\d+)/i);
          if (m) {
            const num = m[1];
            const re = new RegExp(`(?:圖\\s*${num}\\b|Figure\\s*${num}\\b|Fig\\.?\\s*${num}\\b)`, 'i');
            const hit = contentIdxs.find(bi => re.test(blocks[bi]));
            if (hit !== undefined) { addAt(hit, makeFigHtml(im)); return; }
          }
          remaining.push(im);
        });
        if (remaining.length) {
          const step = Math.max(1, contentIdxs.length / remaining.length);
          remaining.forEach((im, k) => {
            const pos = Math.min(contentIdxs.length - 1, Math.floor(k * step));
            addAt(contentIdxs[pos], makeFigHtml(im));
          });
        }
        const out = [];
        for (let i = 0; i < blocks.length; i++) {
          out.push(blocks[i]);
          if (insertions.has(i)) out.push(...insertions.get(i));
        }
        html = out.join('\n');
      }
    }
    return addHeadingIds ? { html, toc } : html;
  }

  // 升級燈箱：支援同文章／同區域所有圖片左右切換與圖說
  function showLbAt(i) {
    if (!lbList.length) return;
    lbIdx = (i + lbList.length) % lbList.length;
    const item = lbList[lbIdx];
    $('lbImg').src = item.src;
    const countTxt = lbList.length > 1 ? `[${lbIdx + 1} / ${lbList.length}] ` : '';
    $('lbCap').textContent = countTxt + (item.cap || '');
    $('lbPrev').classList.toggle('hidden', lbList.length <= 1);
    $('lbNext').classList.toggle('hidden', lbList.length <= 1);
    $('lightbox').classList.add('open');
  }
  window.__zoom = function (el) {
    const scope = el.closest('.reader-body, .deep-img-grid') || document;
    const imgs = [...scope.querySelectorAll('img')].filter(img => img.src);
    lbList = imgs.map(img => {
      const fig = img.closest('figure');
      const capEl = fig ? fig.querySelector('figcaption') : null;
      return { src: img.currentSrc || img.src, cap: (capEl ? capEl.textContent : img.alt || '').trim() };
    });
    const idx = Math.max(0, imgs.indexOf(el));
    showLbAt(idx);
  };
  $('lbPrev').onclick = e => { e.stopPropagation(); showLbAt(lbIdx - 1); };
  $('lbNext').onclick = e => { e.stopPropagation(); showLbAt(lbIdx + 1); };
  $('lbClose').onclick = () => $('lightbox').classList.remove('open');
  $('lightbox').onclick = e => { if (e.target === $('lightbox')) $('lightbox').classList.remove('open'); };

  // 深淺色切換與記憶
  function syncThemeBtn() {
    $('btnThemeToggle').textContent = document.documentElement.dataset.theme === 'dark' ? '淺色模式' : '深色模式';
  }
  syncThemeBtn();
  $('btnThemeToggle').onclick = function () {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = cur;
    localStorage.setItem('gem_portal_theme', cur);
    syncThemeBtn();
  };

  // 字級控制與記憶
  const FONT_SIZES = { sm: 14, md: 16, lg: 18 };
  function applyFontSize(key) {
    const px = FONT_SIZES[key] || 16;
    $('rmBody').style.fontSize = px + 'px';
    localStorage.setItem('gem_portal_font', key);
    [['btnFontSm', 'sm'], ['btnFontMd', 'md'], ['btnFontLg', 'lg']].forEach(([id, k]) => {
      $(id).classList.toggle('active', k === key);
    });
  }
  applyFontSize(localStorage.getItem('gem_portal_font') || 'md');
  $('btnFontSm').onclick = () => applyFontSize('sm');
  $('btnFontMd').onclick = () => applyFontSize('md');
  $('btnFontLg').onclick = () => applyFontSize('lg');

  // 專注閱讀模式切換
  $('btnFocusMode').onclick = function () {
    const on = $('readerOverlay').classList.toggle('focus-mode');
    this.textContent = on ? '離開專注' : '專注閱讀';
  };

  // 分頁切換
  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll('#mainTabs .portal-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    ['articles', 'master', 'cheats', 'deep', 'journals', 'editions'].forEach(t => {
      $('tab-' + t).classList.toggle('hidden', t !== tab);
    });
  }
  document.querySelectorAll('#mainTabs .portal-tab').forEach(btn => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  function renderArticles() {
    const ql = state.kw.trim().toLowerCase();
    state.filtered = ARTICLES.filter(a => {
      if (!state.showStubs && a.sz < 3072) return false;
      const aVars = Array.isArray(a.varieties) && a.varieties.length ? a.varieties : [a.vs];
      if (state.variety && !aVars.includes(state.variety)) return false;
      if (state.inst && a.i !== state.inst) return false;
      if (state.tag && !a.tags.includes(state.tag)) return false;
      if (ql) {
        return a.t.toLowerCase().includes(ql) || a.i.toLowerCase().includes(ql) ||
               aVars.join(' ').toLowerCase().includes(ql) || a.fn.toLowerCase().includes(ql) ||
               a.md.toLowerCase().includes(ql);
      }
      return true;
    });

    if (state.sort === 'size') state.filtered.sort((a, b) => b.sz - a.sz);
    else if (state.sort === 'imgs') state.filtered.sort((a, b) => (b.imgs.length - a.imgs.length) || (b.sz - a.sz));
    else state.filtered.sort((a, b) => (parseInt(b.y) || 0) - (parseInt(a.y) || 0) || (b.sz - a.sz));

    const fullCount = ARTICLES.filter(a => a.sz >= 3072).length;
    $('countLabel').textContent = `顯示 ${Math.min(state.limit, state.filtered.length)} / ${state.filtered.length} 篇（去重完整正文 ${fullCount} 篇，全庫唯一共 ${ARTICLES.length} 篇）`;

    const grid = $('articleGrid');
    grid.innerHTML = '';
    state.filtered.slice(0, state.limit).forEach((a, idx) => {
      const card = document.createElement('article');
      card.className = 'art-card';
      card.onclick = () => openReader(idx);
      const aVars = Array.isArray(a.varieties) && a.varieties.length ? a.varieties : [a.vs];
      const varLabel = aVars.join('・');
      const rawFirst = a.imgs && a.imgs[0];
      const firstImg = typeof rawFirst === 'string' ? { local: '', orig: rawFirst, alt: '' } : rawFirst;
      const thumbHtml = firstImg && (firstImg.local || firstImg.orig)
        ? `<img class="art-thumb" src="${esc(firstImg.local || firstImg.orig)}" alt="" loading="lazy" onerror="if(this.dataset.fb){this.style.display='none';}else{this.dataset.fb=1;this.src='${esc(firstImg.orig || '')}';}" />`
        : `<div class="art-thumb-empty">${esc(a.i)} ・ ${esc(varLabel)}</div>`;
      const sizeBadge = a.sz >= 8192 ? '<span class="chip chip-strong">完整長文</span>' : (a.sz >= 3072 ? '<span class="chip">完整中篇</span>' : '<span class="chip">摘要／短卡</span>');
      const imgChip = a.imgs.length ? `<span class="chip">圖 ${a.imgs.length}</span>` : '';
      const tagChips = a.tags.slice(0, 3).map(t => `<span class="chip">${esc(t)}</span>`).join('');
      card.innerHTML = `${thumbHtml}
        <div class="art-card-body">
          <div class="art-meta-top">
            <span><strong>${esc(varLabel)}</strong> ・ ${esc(a.i)}${a.y ? ' ・ ' + esc(a.y) : ''}</span>
            <span class="mono">${(a.sz / 1024).toFixed(1)} KB</span>
          </div>
          <h3 class="art-title">${esc(a.t)}</h3>
          <p class="art-snippet">${esc(a.sn)}</p>
          <div class="art-tags">${sizeBadge}${imgChip}${tagChips}</div>
        </div>`;
      grid.appendChild(card);
    });
    $('btnMore').classList.toggle('hidden', state.filtered.length <= state.limit);
  }

  function openReader(idx) {
    if (idx < 0 || idx >= state.filtered.length) return;
    readerMode = 'articles';
    state.curIdx = idx;
    const a = state.filtered[idx];
    const aVars = Array.isArray(a.varieties) && a.varieties.length ? a.varieties : [a.vs];
    const pills = [
      ...aVars.map(v => `<span class="chip chip-strong">${esc(v)}</span>`),
      `<span class="chip">${esc(a.i)}</span>`,
      a.y ? `<span class="chip mono">${esc(a.y)}</span>` : '',
      `<span class="chip mono">${(a.sz / 1024).toFixed(1)} KB</span>`,
      a.imgs.length ? `<span class="chip">圖 ${a.imgs.length}</span>` : '',
    ].filter(Boolean).join('');
    $('rmMeta').innerHTML = pills;
    $('rmTitle').textContent = a.t;

    const { html, toc } = renderMdWithInlineImages(a.md, a.imgs, true);
    $('rmBody').innerHTML = html;
    $('rmBody').scrollTop = 0;

    if (toc.length >= 2) {
      $('rmTocList').innerHTML = toc.map(t => `<a href="#${t.id}" class="${t.level === 3 ? 'toc-h3' : ''}">${esc(t.text)}</a>`).join('');
      $('rmToc').classList.remove('hidden');
      $('rmTocList').querySelectorAll('a').forEach(lk => {
        lk.onclick = e => {
          e.preventDefault();
          const target = $('rmBody').querySelector(lk.getAttribute('href'));
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
      });
    } else {
      $('rmTocList').innerHTML = '';
      $('rmToc').classList.add('hidden');
    }

    const lk = $('rmOrigLink');
    if (a.u) { lk.href = a.u; lk.classList.remove('hidden'); } else { lk.classList.add('hidden'); }
    $('btnPrev').disabled = idx <= 0;
    $('btnNext').disabled = idx >= state.filtered.length - 1;
    $('btnCopyCite').onclick = () => {
      navigator.clipboard.writeText(`${a.t} — ${a.i}${a.y ? ' (' + a.y + ')' : ''}${a.u ? '\n' + a.u : ''}`);
      $('btnCopyCite').textContent = '已複製';
      setTimeout(() => $('btnCopyCite').textContent = '複製引文', 1300);
    };
    const bodyEl = $('rmBody');
    const tocEl = $('rmToc');
    $('readerOverlay').classList.add('open');
    document.body.style.overflow = 'hidden';
    bodyEl.scrollTop = 0;
    tocEl.scrollTop = 0;
    requestAnimationFrame(() => {
      bodyEl.scrollTop = 0;
      tocEl.scrollTop = 0;
    });
  }
  function closeReader() {
    $('readerOverlay').classList.remove('open');
    document.body.style.overflow = '';
  }
  $('btnCloseReader').onclick = closeReader;
  $('readerOverlay').onclick = e => { if (e.target === $('readerOverlay')) closeReader(); };
  $('btnPrev').onclick = () => readerMode === 'journals' ? openJournalReader(jState.curIdx - 1) : openReader(state.curIdx - 1);
  $('btnNext').onclick = () => readerMode === 'journals' ? openJournalReader(jState.curIdx + 1) : openReader(state.curIdx + 1);

  document.addEventListener('keydown', e => {
    const lbOpen = $('lightbox').classList.contains('open');
    const rdOpen = $('readerOverlay').classList.contains('open');
    if (e.key === 'Escape') {
      if (lbOpen) $('lightbox').classList.remove('open');
      else if (rdOpen) closeReader();
      return;
    }
    if (lbOpen) {
      if (e.key === 'ArrowLeft') showLbAt(lbIdx - 1);
      if (e.key === 'ArrowRight') showLbAt(lbIdx + 1);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      switchTab('articles');
      $('fKeyword').focus();
      $('fKeyword').select();
      return;
    }
    if (e.key === '/' && !rdOpen && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      switchTab('articles');
      $('fKeyword').focus();
    }
  });

  function renderMaster() {
    const ql = mState.kw.trim().toLowerCase();
    const list = MASTER.filter(m => {
      const mVars = Array.isArray(m.vs) && m.vs.length ? m.vs : [m.v];
      if (mState.variety && !mVars.includes(mState.variety)) return false;
      if (mState.inst && m.i !== mState.inst) return false;
      if (ql) {
        return m.t.toLowerCase().includes(ql) || m.e.toLowerCase().includes(ql) ||
               m.k.toLowerCase().includes(ql) || mVars.join(' ').toLowerCase().includes(ql) ||
               m.i.toLowerCase().includes(ql) || String(m.y).includes(ql);
      }
      return true;
    });
    $('mCount').textContent = `顯示 ${list.length} / ${MASTER.length} 筆不重複精選總目錄紀錄`;
    $('mBody').innerHTML = list.map(m => `<tr>
      <td class="mono">${esc(m.y)}</td>
      <td style="white-space:nowrap;"><strong>${esc(m.v)}</strong></td>
      <td><span class="chip">${esc(m.i)}</span></td>
      <td style="font-size:12px;color:var(--muted);">${esc(m.k)}</td>
      <td>${esc(m.t)}</td>
      <td style="white-space:nowrap;">${m.u ? `<a href="${esc(m.u)}" target="_blank" rel="noopener">${esc(m.lt || '網頁')} ↗</a>` : '—'}</td>
    </tr>`).join('');
  }

  function openJournalReader(idx) {
    if (idx < 0 || idx >= jState.filtered.length) return;
    readerMode = 'journals';
    jState.curIdx = idx;
    const j = jState.filtered[idx];
    const deepItem = j.deep_id ? DEEP.find(d => d.id === j.deep_id) : null;
    const title = deepItem ? deepItem.title : (j.title_zh || j.name);
    const md = deepItem ? deepItem.md : (j.md || j.summary || '');
    const imgs = deepItem
      ? (deepItem.imgs || []).map(im => ({ local: (im.src || '').replace(/^\.\//, ''), orig: '', alt: im.cap || '' }))
      : (j.imgs || []);
    const pdfUrl = `https://drive.google.com/file/d/${j.id}/view`;

    const pills = [
      `<span class="chip chip-strong">${esc(j.inst)}</span>`,
      j.year ? `<span class="chip mono">${esc(j.year)}</span>` : '',
      j.pages ? `<span class="chip mono">${esc(j.pages)} 頁</span>` : '',
      `<span class="chip mono">${j.mb.toFixed(2)} MB</span>`,
      deepItem ? `<span class="chip chip-strong">深度全譯</span>` : (j.translated ? `<span class="chip chip-strong">繁中譯讀</span>` : `<span class="chip">繁中導讀</span>`),
    ].filter(Boolean).join('');
    $('rmMeta').innerHTML = pills;
    $('rmTitle').textContent = title;

    const hasInlineMdImg = /!\[[^\]]*\]\([^)]+\)/.test(md);
    const { html, toc } = renderMdWithInlineImages(md, hasInlineMdImg ? [] : imgs, true);
    $('rmBody').innerHTML = html;

    if (toc.length >= 2) {
      $('rmTocList').innerHTML = toc.map(t => `<a href="#${t.id}" class="${t.level === 3 ? 'toc-h3' : ''}">${esc(t.text)}</a>`).join('');
      $('rmToc').classList.remove('hidden');
      $('rmTocList').querySelectorAll('a').forEach(lk => {
        lk.onclick = e => {
          e.preventDefault();
          const target = $('rmBody').querySelector(lk.getAttribute('href'));
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
      });
    } else {
      $('rmTocList').innerHTML = '';
      $('rmToc').classList.add('hidden');
    }

    const lk = $('rmOrigLink');
    lk.href = pdfUrl;
    lk.classList.remove('hidden');
    $('btnPrev').disabled = idx <= 0;
    $('btnNext').disabled = idx >= jState.filtered.length - 1;
    $('btnCopyCite').onclick = () => {
      navigator.clipboard.writeText(`${title} — ${j.inst}${j.year ? ' (' + j.year + ')' : ''}\n${pdfUrl}`);
      $('btnCopyCite').textContent = '已複製';
      setTimeout(() => $('btnCopyCite').textContent = '複製引文', 1300);
    };
    const bodyEl = $('rmBody');
    const tocEl = $('rmToc');
    $('readerOverlay').classList.add('open');
    document.body.style.overflow = 'hidden';
    bodyEl.scrollTop = 0;
    tocEl.scrollTop = 0;
    requestAnimationFrame(() => {
      bodyEl.scrollTop = 0;
      tocEl.scrollTop = 0;
    });
  }

  function renderJournals() {
    const ql = jState.kw.trim().toLowerCase();
    const list = JOURNALS.filter(j => {
      if (jState.inst && j.inst !== jState.inst) return false;
      if (ql) {
        return (j.title_zh || '').toLowerCase().includes(ql) ||
               j.name.toLowerCase().includes(ql) ||
               j.inst.toLowerCase().includes(ql) ||
               String(j.year).includes(ql) ||
               (j.topics || []).join(' ').toLowerCase().includes(ql) ||
               (j.summary || '').toLowerCase().includes(ql);
      }
      return true;
    });
    jState.filtered = list;
    const deepCount = JOURNALS.filter(j => j.deep_id).length;
    const trCount = JOURNALS.filter(j => j.translated || j.deep_id).length;
    $('jCount').textContent = `顯示 ${list.length} / ${JOURNALS.length} 份綜合期刊／研究 PDF（${trCount} 份繁中譯讀，含 ${deepCount} 份深度全譯）`;

    const grid = $('jGrid');
    const tblWrap = $('jTableWrap');
    const btnCards = $('jViewCards');
    const btnList = $('jViewList');
    if (btnCards && btnList) {
      btnCards.classList.toggle('active', jState.view === 'cards');
      btnList.classList.toggle('active', jState.view === 'list');
    }

    if (jState.view === 'cards') {
      grid.classList.remove('hidden');
      tblWrap.classList.add('hidden');
      grid.innerHTML = '';
      list.forEach((j, idx) => {
        const card = document.createElement('article');
        card.className = 'art-card';
        card.onclick = () => openJournalReader(idx);
        const title = j.title_zh || j.name;
        const thumbHtml = j.cover
          ? `<img class="art-thumb" src="${esc(j.cover)}" alt="" loading="lazy" onerror="this.style.display='none';" />`
          : `<div class="art-thumb-empty">${esc(j.inst)} ・ ${esc(j.year || '')}</div>`;
        const statusChip = j.deep_id
          ? '<span class="chip chip-strong">深度全譯</span>'
          : (j.translated ? '<span class="chip chip-strong">繁中譯讀</span>' : '<span class="chip">繁中導讀</span>');
        const pageChip = j.pages ? `<span class="chip mono">${esc(j.pages)}p</span>` : '';
        const topicChips = (j.topics || []).slice(0, 3).map(t => `<span class="chip">${esc(t)}</span>`).join('');
        card.innerHTML = `${thumbHtml}
          <div class="art-card-body">
            <div class="art-meta-top">
              <span><strong>${esc(j.inst)}</strong>${j.year ? ' ・ ' + esc(j.year) : ''}</span>
              <span class="mono">${j.mb.toFixed(1)} MB</span>
            </div>
            <h3 class="art-title">${esc(title)}</h3>
            <p class="art-snippet">${esc(j.sn || j.summary || '')}</p>
            <div class="art-tags">${statusChip}${pageChip}${topicChips}</div>
          </div>`;
        grid.appendChild(card);
      });
    } else {
      grid.classList.add('hidden');
      tblWrap.classList.remove('hidden');
      $('jBody').innerHTML = list.map((j, idx) => `<tr style="cursor:pointer;" onclick="window.__openJ(${idx})">
        <td class="mono">${esc(j.year || '—')}</td>
        <td><span class="chip">${esc(j.inst)}</span></td>
        <td>
          <div style="font-size:13px;font-weight:600;">${esc(j.title_zh || j.name)} ${j.deep_id ? '<span class="chip chip-strong" style="font-size:10px;padding:0 5px;">深度全譯</span>' : ''}</div>
          <div class="mono" style="word-break:break-all;font-size:11px;color:var(--muted);margin-top:2px;">${esc(j.name)}</div>
        </td>
        <td class="mono" style="white-space:nowrap;">${j.pages ? esc(j.pages) + 'p / ' : ''}${j.mb.toFixed(2)} MB</td>
        <td style="white-space:nowrap;" onclick="event.stopPropagation()"><a href="https://drive.google.com/file/d/${esc(j.id)}/view" target="_blank" rel="noopener">開啟 PDF ↗</a></td>
      </tr>`).join('');
    }
  }
  window.__openJ = openJournalReader;

  async function init() {
    const [cat, master, cheats, deep, jrn] = await Promise.all([
      fetch('./data/articles.json').then(r => r.json()),
      fetch('./data/master_index.json').then(r => r.json()),
      fetch('./data/cheats.json').then(r => r.json()),
      fetch('./data/deep.json').then(r => r.json()),
      fetch('./data/journals.json').then(r => r.json()),
    ]);
    ARTICLES = cat.articles;
    MASTER = master;
    CHEATS = cheats;
    DEEP = deep;
    JOURNALS = jrn.journals;
    GUILD_REPORTS = jrn.guild_reports;
    MISLABELED = jrn.mislabeled;

    $('headerMeta').textContent = `${ARTICLES.length} 筆繁中文獻（${cat.full_count} 篇完整正文） ・ ${MASTER.length} 筆總目錄 ・ ${cat.local_img_count} 張備份圖 ・ ${JOURNALS.length} 份期刊 PDF`;
    $('imgStatBadge').textContent = `本地防破圖備份：${cat.local_img_count} 張 (${cat.img_mb} MB)`;
    const masterTab = document.querySelector('#mainTabs .portal-tab[data-tab="master"]');
    if (masterTab) masterTab.textContent = `總目錄檢索 (${MASTER.length})`;

    // 下拉選單（文獻）
    const vars = [...new Set(ARTICLES.flatMap(a => Array.isArray(a.varieties) ? a.varieties : [a.vs]))].sort();
    vars.forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = v; $('fVariety').appendChild(o); });
    const insts = [...new Set(ARTICLES.map(a => a.i))].sort();
    insts.forEach(i => { const o = document.createElement('option'); o.value = i; o.textContent = i; $('fInst').appendChild(o); });

    // 高頻鑑定快搜晶片
    document.querySelectorAll('#quickBar .quick-chip').forEach(btn => {
      btn.onclick = () => {
        const q = btn.dataset.q;
        const already = state.kw === q;
        state.kw = already ? '' : q;
        state.showStubs = !already; // 快搜時一併納入新增摘要卡（如綠松石）
        $('chkShowStubs').checked = state.showStubs;
        $('fKeyword').value = state.kw;
        state.limit = 36;
        document.querySelectorAll('#quickBar .quick-chip').forEach(x => x.classList.toggle('active', x.dataset.q === state.kw));
        renderArticles();
      };
    });

    const tagCounts = {};
    ARTICLES.forEach(a => a.tags.forEach(t => tagCounts[t] = (tagCounts[t] || 0) + 1));
    Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).forEach(([t, c]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tag-btn';
      b.dataset.tag = t;
      b.textContent = `#${t} (${c})`;
      b.onclick = () => {
        state.tag = state.tag === t ? '' : t;
        state.limit = 36;
        document.querySelectorAll('#tagBar .tag-btn').forEach(x => x.classList.toggle('active', x.dataset.tag === state.tag));
        renderArticles();
      };
      $('tagBar').appendChild(b);
    });

    $('fKeyword').oninput = e => {
      state.kw = e.target.value;
      state.limit = 36;
      document.querySelectorAll('#quickBar .quick-chip').forEach(x => x.classList.toggle('active', x.dataset.q === state.kw));
      renderArticles();
    };
    $('fVariety').onchange = e => { state.variety = e.target.value; state.limit = 36; renderArticles(); };
    $('fInst').onchange = e => { state.inst = e.target.value; state.limit = 36; renderArticles(); };
    $('fSort').onchange = e => { state.sort = e.target.value; renderArticles(); };
    $('chkShowStubs').onchange = e => { state.showStubs = e.target.checked; state.limit = 36; renderArticles(); };
    $('btnMore').onclick = () => { state.limit += 36; renderArticles(); };
    $('btnReset').onclick = () => {
      state = { ...state, kw: '', variety: '', inst: '', tag: '', sort: 'size', showStubs: false, limit: 36 };
      $('fKeyword').value = ''; $('fVariety').value = ''; $('fInst').value = ''; $('fSort').value = 'size'; $('chkShowStubs').checked = false;
      document.querySelectorAll('#tagBar .tag-btn, #quickBar .quick-chip').forEach(x => x.classList.remove('active'));
      renderArticles();
    };

    // 總目錄篩選
    [...new Set(MASTER.flatMap(m => Array.isArray(m.vs) ? m.vs : [m.v]))].sort().forEach(v => {
      const o = document.createElement('option'); o.value = v; o.textContent = v; $('mVariety').appendChild(o);
    });
    [...new Set(MASTER.map(m => m.i))].sort().forEach(i => {
      const o = document.createElement('option'); o.value = i; o.textContent = i; $('mInst').appendChild(o);
    });
    $('mKeyword').oninput = e => { mState.kw = e.target.value; renderMaster(); };
    $('mVariety').onchange = e => { mState.variety = e.target.value; renderMaster(); };
    $('mInst').onchange = e => { mState.inst = e.target.value; renderMaster(); };
    $('mReset').onclick = () => {
      mState = { kw: '', variety: '', inst: '' };
      $('mKeyword').value = ''; $('mVariety').value = ''; $('mInst').value = '';
      renderMaster();
    };
    renderMaster();

    // 速查表
    $('cheatContainer').innerHTML = CHEATS.map(c => `
      <div class="sec-card">
        <div class="sec-card-head">${esc(c.v)}</div>
        <div class="clean-table-wrap">
          <table class="clean-table">
            <thead><tr><th>鑑定項目</th><th>關鍵光譜峰位／數據</th><th>實務判讀重點</th></tr></thead>
            <tbody>${c.rows.map(r => `<tr><td style="font-weight:600;white-space:nowrap;">${esc(r[0])}</td><td class="mono">${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody>
          </table>
        </div>
      </div>`).join('');

    // 長篇深度全譯
    $('deepNav').innerHTML = DEEP.map((p, i) => `<a href="#dp-${esc(p.id)}" class="tag-btn" style="display:inline-flex;align-items:center;text-decoration:none;">${i + 1}. ${esc(p.title.split('（')[0])}</a>`).join('');
    $('deepContainer').innerHTML = DEEP.map(p => `
      <div class="sec-card" id="dp-${esc(p.id)}">
        <div class="sec-card-head">${esc(p.title)}<div style="font-weight:400;font-size:12px;color:var(--muted);margin-top:2px;">${esc(p.subtitle)}</div></div>
        <div class="sec-card-body">
          <div class="deep-img-grid">${p.imgs.map(im => `<figure><img src="${esc(im.src)}" alt="" onclick="window.__zoom(this)" /><figcaption>${esc(im.cap)}</figcaption></figure>`).join('')}</div>
          <div class="md-content">${renderMdWithInlineImages(p.md, [])}</div>
        </div>
      </div>`).join('');

    // 綜合期刊篩選
    [...new Set(JOURNALS.map(j => j.inst))].sort().forEach(i => {
      const o = document.createElement('option'); o.value = i; o.textContent = i; $('jInst').appendChild(o);
    });
    $('jKeyword').oninput = e => { jState.kw = e.target.value; renderJournals(); };
    $('jInst').onchange = e => { jState.inst = e.target.value; renderJournals(); };
    if ($('jViewCards')) $('jViewCards').onclick = () => { jState.view = 'cards'; renderJournals(); };
    if ($('jViewList')) $('jViewList').onclick = () => { jState.view = 'list'; renderJournals(); };
    renderJournals();

    // GUILD 年報 & 勘誤表
    $('guildBody').innerHTML = GUILD_REPORTS.map(g => `<tr>
      <td class="mono">${esc(g.year)}</td><td><span class="chip">${esc(g.cat)}</span></td>
      <td>
        <div class="mono" style="font-size:12.5px;">${esc(g.name)}</div>
        ${g.ocr_snippet ? `<div style="font-size:11.5px;color:var(--muted);margin-top:3px;line-height:1.45;"><span class="chip" style="font-size:10px;padding:0 5px;">已OCR ${Array.isArray(g.ocr_pages) ? g.ocr_pages.length : (g.ocr_pages || '')}p</span> ${esc(g.ocr_snippet)}</div>` : ''}
      </td>
      <td class="mono">${g.mb.toFixed(2)} MB</td>
      <td><a href="https://drive.google.com/file/d/${esc(g.id)}/view" target="_blank" rel="noopener">開啟 PDF ↗</a></td>
    </tr>`).join('');
    $('misBody').innerHTML = MISLABELED.map(m => `<tr>
      <td style="font-weight:600;white-space:nowrap;">${esc(m[0])}</td>
      <td class="mono" style="word-break:break-all;">${esc(m[1])}</td>
      <td>${esc(m[2])}</td>
    </tr>`).join('');

    renderArticles();

    const params = new URLSearchParams(window.location.search);
    const qpTab = params.get('tab');
    const qpV = params.get('v');
    const qpQ = params.get('q');
    if (qpV) {
      state.variety = qpV;
      if ($('fVariety')) $('fVariety').value = qpV;
      state.showStubs = true;
      if ($('chkShowStubs')) $('chkShowStubs').checked = true;
    }
    if (qpQ) {
      state.kw = qpQ;
      if ($('fKeyword')) $('fKeyword').value = qpQ;
      state.showStubs = true;
      if ($('chkShowStubs')) $('chkShowStubs').checked = true;
    }
    if (qpV || qpQ) {
      renderArticles();
    }

    const initHash = qpTab || (window.location.hash || '').replace(/^#/, '');
    if (['articles', 'master', 'cheats', 'deep', 'journals', 'editions'].includes(initHash)) {
      switchTab(initHash);
    }
  }

  init().catch(err => {
    $('headerMeta').textContent = '資料載入失敗：' + err.message;
  });
})();
