(function () {
  'use strict';
  var E = window.CheckupEngine;
  var STORAGE_KEY = 'checkupplan.members.v1';
  var CURRENT_YEAR = new Date().getFullYear();
  var YEARS = 5;

  var state = { members: [] };
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var listEl = $('#member-list');
  var resultEl = $('#result');
  var toastEl = $('#toast');
  var seq = 0;

  function uid() {
    seq += 1;
    return 'm' + Date.now().toString(36) + seq;
  }

  function newMember(data) {
    var m = E.blankMember(uid());
    if (data) {
      if (data.name != null) m.name = data.name;
      if (data.birthYear != null) m.birthYear = data.birthYear;
      if (data.sex) m.sex = data.sex;
      if (data.qual) m.qual = data.qual;
      m.liverRisk = !!data.liverRisk;
      m.smoking30 = !!data.smoking30;
    }
    return m;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.members));
    } catch (e) { /* 저장 실패는 조용히 무시 */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr) || !arr.length) return false;
      state.members = arr.slice(0, 10).map(function (m) { return newMember(m); });
      return true;
    } catch (e) { return false; }
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.hidden = true; }, 2600);
  }

  /* ── 구성원 카드 렌더 ─────────────────────────────── */
  function memberCard(m, index) {
    var wrap = document.createElement('div');
    wrap.className = 'member';
    wrap.dataset.id = m.id;

    var top = document.createElement('div');
    top.className = 'member-top';
    var badge = document.createElement('span');
    badge.className = 'member-badge';
    badge.textContent = '가족 ' + (index + 1);
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.value = m.name || '';
    nameInput.maxLength = 12;
    nameInput.placeholder = '이름 또는 별명 (예: 어머니)';
    nameInput.setAttribute('aria-label', '가족 ' + (index + 1) + ' 이름 또는 별명');
    nameInput.addEventListener('input', function () { m.name = nameInput.value; save(); });
    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = '삭제';
    remove.addEventListener('click', function () {
      state.members = state.members.filter(function (x) { return x.id !== m.id; });
      if (!state.members.length) state.members.push(newMember());
      save(); renderMembers(); maybeRecalc();
    });
    top.appendChild(badge);
    top.appendChild(nameInput);
    top.appendChild(remove);

    var row = document.createElement('div');
    row.className = 'field-row';

    var byWrap = field('출생연도', m.id + '-birth');
    var byInput = document.createElement('input');
    byInput.type = 'number';
    byInput.id = m.id + '-birth';
    byInput.inputMode = 'numeric';
    byInput.min = '1900';
    byInput.max = String(CURRENT_YEAR);
    byInput.placeholder = '1983';
    byInput.value = m.birthYear === '' ? '' : m.birthYear;
    byInput.addEventListener('input', function () { m.birthYear = byInput.value; save(); });
    byWrap.appendChild(byInput);

    var sexWrap = field('성별', m.id + '-sex');
    var sexSel = document.createElement('select');
    sexSel.id = m.id + '-sex';
    [['F', '여성'], ['M', '남성']].forEach(function (o) {
      var opt = document.createElement('option');
      opt.value = o[0]; opt.textContent = o[1];
      if (m.sex === o[0]) opt.selected = true;
      sexSel.appendChild(opt);
    });
    sexSel.addEventListener('change', function () { m.sex = sexSel.value; save(); });
    sexWrap.appendChild(sexSel);

    var qualWrap = field('건강보험 자격', m.id + '-qual');
    qualWrap.classList.add('field-qual');
    var qualSel = document.createElement('select');
    qualSel.id = m.id + '-qual';
    Object.keys(E.QUAL).forEach(function (k) {
      var opt = document.createElement('option');
      opt.value = k; opt.textContent = E.QUAL[k].label;
      if (m.qual === k) opt.selected = true;
      qualSel.appendChild(opt);
    });
    qualSel.addEventListener('change', function () { m.qual = qualSel.value; save(); });
    qualWrap.appendChild(qualSel);

    row.appendChild(byWrap);
    row.appendChild(sexWrap);
    row.appendChild(qualWrap);

    var hintWrap = field('고위험 요인 (해당하면 체크)');
    hintWrap.className = 'risks';
    hintWrap.appendChild(riskBox('간질환 고위험 (간경변·B형간염 항원 양성·C형간염 항체 양성)', m.liverRisk, function (v) { m.liverRisk = v; save(); }));
    hintWrap.appendChild(riskBox('흡연 30갑년 이상 (폐암 검진)', m.smoking30, function (v) { m.smoking30 = v; save(); }));

    wrap.appendChild(top);
    wrap.appendChild(row);
    wrap.appendChild(hintWrap);
    return wrap;
  }

  function field(labelText, id) {
    var d = document.createElement('div');
    var l = document.createElement('label');
    l.className = 'fl';
    l.textContent = labelText;
    if (id) l.setAttribute('for', id);
    d.appendChild(l);
    return d;
  }

  function riskBox(text, checked, onChange) {
    var l = document.createElement('label');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!checked;
    cb.addEventListener('change', function () { onChange(cb.checked); });
    var s = document.createElement('span');
    s.textContent = text;
    l.appendChild(cb);
    l.appendChild(s);
    return l;
  }

  function renderMembers() {
    listEl.innerHTML = '';
    state.members.forEach(function (m, i) { listEl.appendChild(memberCard(m, i)); });
  }

  /* ── 계산·결과 ────────────────────────────────────── */
  function validMembers() {
    return state.members.filter(function (m) {
      var b = Number(m.birthYear);
      return isFinite(b) && b >= 1900 && b <= CURRENT_YEAR;
    });
  }

  function displayName(m, i) {
    return (m.name || '').trim() || ('가족 ' + (i + 1));
  }

  function maybeRecalc() {
    if (!resultEl.hidden) renderResult();
  }

  function renderResult() {
    var members = validMembers();
    if (!members.length) {
      resultEl.hidden = true;
      toast('출생연도를 먼저 넣어 주세요.');
      return;
    }
    var named = members.map(function (m, i) {
      return { id: m.id, name: displayName(m, i), birthYear: Number(m.birthYear), sex: m.sex, qual: m.qual, liverRisk: m.liverRisk, smoking30: m.smoking30 };
    });

    $('#result-year').textContent = String(CURRENT_YEAR);
    $('#result-note').textContent = CURRENT_YEAR + '년 기준 · ' + YEARS + '년치 · 입력한 값은 이 기기에만 저장됩니다.';

    /* 요약 카드 */
    var sum = E.summary(named, CURRENT_YEAR);
    var cards = $('#summary-cards');
    cards.innerHTML = '';
    sum.forEach(function (s) {
      var card = document.createElement('article');
      card.className = 'scard';

      var head = document.createElement('header');
      var h3 = document.createElement('h3');
      h3.textContent = s.name;
      var age = document.createElement('span');
      age.className = 'age';
      age.textContent = s.age + '세 (' + (CURRENT_YEAR - s.age) + '년생)';
      head.appendChild(h3);
      head.appendChild(age);

      var verdict = document.createElement('div');
      if (s.general.eligible) {
        verdict.className = 'verdict yes';
        verdict.textContent = '✓ 올해 ' + s.general.kind + ' 대상';
      } else {
        verdict.className = 'verdict no';
        verdict.textContent = '올해 일반검진 대상 아님' + (s.nextYear ? ' · 다음 ' + s.nextYear + '년' : '');
      }

      card.appendChild(head);
      card.appendChild(verdict);

      var tags = document.createElement('ul');
      tags.className = 'taglist';
      if (s.general.eligible) {
        s.items.forEach(function (it) {
          var li = document.createElement('li');
          li.className = 'tag ext';
          li.textContent = it.name;
          li.title = it.note;
          tags.appendChild(li);
        });
      }
      s.cancers.forEach(function (c) {
        var li = document.createElement('li');
        li.className = 'tag can';
        li.textContent = c.name;
        li.title = c.how + ' · ' + c.why;
        tags.appendChild(li);
      });
      if (!tags.children.length) {
        var li = document.createElement('li');
        li.className = 'tag';
        li.textContent = '올해 챙길 검진 없음';
        tags.appendChild(li);
      }
      card.appendChild(tags);

      var reason = document.createElement('p');
      reason.className = 'reason';
      reason.textContent = s.general.reason || '';
      card.appendChild(reason);

      if (s.age >= 0 && s.age < 6) {
        var baby = document.createElement('p');
        baby.className = 'reason';
        baby.textContent = '만 6세 미만은 일반검진 대신 영유아건강검진을 받습니다(생후 14일~71개월, 총 8회 · 별도 일정).';
        card.appendChild(baby);
      }

      cards.appendChild(card);
    });

    /* 5년 표 */
    var cal = E.calendar(named, CURRENT_YEAR, YEARS);
    var table = $('#calendar-table');
    var thead = table.querySelector('thead');
    var tbody = table.querySelector('tbody');
    thead.innerHTML = '';
    tbody.innerHTML = '';

    var trh = document.createElement('tr');
    var th0 = document.createElement('th');
    th0.scope = 'col';
    th0.textContent = '연도';
    trh.appendChild(th0);
    named.forEach(function (m) {
      var th = document.createElement('th');
      th.scope = 'col';
      th.textContent = m.name;
      trh.appendChild(th);
    });
    thead.appendChild(trh);

    cal.forEach(function (row) {
      var tr = document.createElement('tr');
      var td0 = document.createElement('td');
      td0.className = 'year';
      td0.innerHTML = row.year + '년<small>' + (row.year === CURRENT_YEAR ? '올해' : (row.year % 2 === 0 ? '짝수 해' : '홀수 해')) + '</small>';
      tr.appendChild(td0);
      row.members.forEach(function (p) {
        var td = document.createElement('td');
        var wrap = document.createElement('div');
        wrap.className = 'cellwrap';
        if (p.general.eligible) {
          var c1 = document.createElement('span');
          c1.className = 'chip';
          c1.textContent = p.general.kind === '일반건강검진' ? '일반검진' : '생애전환기';
          c1.title = p.general.reason;
          wrap.appendChild(c1);
        }
        p.items.forEach(function (it) {
          var c = document.createElement('span');
          c.className = 'chip ext';
          c.textContent = shortItem(it);
          c.title = it.name + ' (' + it.note + ')';
          wrap.appendChild(c);
        });
        p.cancers.forEach(function (c) {
          var ch = document.createElement('span');
          ch.className = 'chip can';
          ch.textContent = shortCancer(c);
          ch.title = c.name + ' · ' + c.how + ' · ' + c.why;
          wrap.appendChild(ch);
        });
        if (!wrap.children.length) {
          var none = document.createElement('span');
          none.className = 'chip none';
          none.textContent = '—';
          wrap.appendChild(none);
        }
        td.appendChild(wrap);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    resultEl.hidden = false;
    state.lastNamed = named;
  }

  function shortItem(it) {
    var map = {
      hepb: 'B형간염', hepc: 'C형간염', bmd: '골밀도', pft: '폐기능', cog: '인지기능',
      lifestyle: '생활습관', mind: '정신건강', psychosis: '조기정신증', function: '낙상검사', oral: '구강검진'
    };
    return map[it.code] || it.name;
  }

  function shortCancer(c) {
    var map = { stomach: '위암', colon: '대장암', breast: '유방암', cervix: '자궁경부암', liver: '간암', lung: '폐암' };
    return map[c.code] || c.name;
  }

  /* ── 내보내기 ─────────────────────────────────────── */
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function icsText() {
    var members = state.lastNamed || [];
    return E.buildIcs(members, CURRENT_YEAR, YEARS);
  }

  function copySummary() {
    var members = state.lastNamed || [];
    if (!members.length) { toast('먼저 검진표를 만들어 주세요.'); return; }
    var lines = ['[' + CURRENT_YEAR + '년 우리 가족 건강검진]'];
    members.forEach(function (m) {
      var p = E.planForYear({ birthYear: m.birthYear, sex: m.sex, qual: m.qual, liverRisk: m.liverRisk, smoking30: m.smoking30 }, CURRENT_YEAR);
      var parts = [];
      if (p.general.eligible) parts.push(p.general.kind);
      p.items.forEach(function (i) { parts.push(i.name); });
      p.cancers.forEach(function (c) { parts.push(c.name); });
      var tail = parts.length ? parts.join(', ') : ('올해 대상 없음' + (E.nextGeneralYear(m, CURRENT_YEAR) ? ' (다음 ' + E.nextGeneralYear(m, CURRENT_YEAR) + '년)' : ''));
      lines.push('- ' + m.name + ' (' + p.age + '세): ' + tail);
    });
    lines.push('※ 실제 대상은 국민건강보험공단 건강검진 대상 조회로 확인하세요.');
    var text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('요약을 복사했어요.'); }, function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('요약을 복사했어요.'); }
    catch (e) { toast('복사가 안 되면 인쇄로 저장해 주세요.'); }
    document.body.removeChild(ta);
  }

  /* ── 이벤트 ───────────────────────────────────────── */
  $('#add-member').addEventListener('click', function () {
    if (state.members.length >= 10) { toast('가족은 최대 10명까지 넣을 수 있어요.'); return; }
    state.members.push(newMember());
    save();
    renderMembers();
    var cards = listEl.querySelectorAll('.member');
    var last = cards[cards.length - 1];
    if (last) { last.scrollIntoView({ behavior: 'smooth', block: 'center' }); var inp = last.querySelector('input[type=text]'); if (inp) inp.focus(); }
  });

  $('#load-example').addEventListener('click', function () {
    state.members = [
      newMember({ name: '아버지', birthYear: 1958, sex: 'M', qual: 'local_head' }),
      newMember({ name: '어머니', birthYear: 1962, sex: 'F', qual: 'local_head' }),
      newMember({ name: '나', birthYear: 1983, sex: 'M', qual: 'office' }),
      newMember({ name: '배우자', birthYear: 1986, sex: 'F', qual: 'office' }),
      newMember({ name: '아이', birthYear: 2026, sex: 'F', qual: 'dependent' })
    ];
    save();
    renderMembers();
    renderResult();
    resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('#calc-btn').addEventListener('click', function () {
    if (!validMembers().length) {
      var first = listEl.querySelector('input[type=number]');
      toast('출생연도를 먼저 넣어 주세요.');
      if (first) first.focus();
      return;
    }
    renderResult();
    resultEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('#reset-btn').addEventListener('click', function () {
    if (!window.confirm('입력한 가족 정보를 모두 지울까요?')) return;
    state.members = [newMember()];
    state.lastNamed = [];
    resultEl.hidden = true;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    renderMembers();
    toast('지웠습니다.');
  });

  $('#ics-btn').addEventListener('click', function () {
    if (!state.lastNamed || !state.lastNamed.length) { toast('먼저 검진표를 만들어 주세요.'); return; }
    download('검진플랜-가족건강검진-' + CURRENT_YEAR + '.ics', icsText(), 'text/calendar;charset=utf-8');
    toast('.ics 파일을 내려받았어요. 달력 앱에서 열어 주세요.');
  });

  $('#print-btn').addEventListener('click', function () {
    if (!state.lastNamed || !state.lastNamed.length) { toast('먼저 검진표를 만들어 주세요.'); return; }
    window.print();
  });

  $('#copy-btn').addEventListener('click', copySummary);

  /* 초기화 */
  if (!load()) {
    state.members = [newMember()];
  }
  renderMembers();
  if (validMembers().length && state.members.length > 1) {
    renderResult();
  }
})();
