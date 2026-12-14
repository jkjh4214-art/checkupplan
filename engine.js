/*!
 * 검진플랜 엔진 — 국가건강검진·6대 암검진 대상 판정 (2026년 기준)
 * 브라우저(window.CheckupEngine)와 Node(require) 양쪽에서 동작합니다.
 *
 * 근거
 *  - 국민건강보험법 제52조, 같은 법 시행령 제25조① (일반건강검진 2년마다, 사무직 아닌 직장가입자는 해마다)
 *  - 건강검진 실시기준(보건복지부고시 제2026-6호) 제2조·제8조③ (66세 생애전환기)
 *  - 암관리법 시행령 별표 1, 암검진 실시기준(보건복지부고시 제2025-220호) 별표 1 (6대 암 대상·주기)
 *  - 보건복지부 「국가암검진사업」 안내(2026-09-23), 공공보건포털 e보건소 일반건강검진(기준연도 2026)
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CheckupEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var QUAL = {
    office:     { label: '직장가입자 · 사무직',   cycle: 2 },
    nonoffice:  { label: '직장가입자 · 비사무직', cycle: 1 },
    local_head: { label: '지역가입자 · 세대주',   cycle: 2 },
    local_member:{ label: '지역가입자 · 세대원',  cycle: 2, minAge: 20 },
    dependent:  { label: '직장 피부양자',         cycle: 2, minAge: 20 },
    medicaid:   { label: '의료급여수급권자',      cycle: 2, minAge: 20 }
  };

  function ageIn(birthYear, year) { return year - birthYear; }
  function parityMatch(birthYear, year) { return (birthYear % 2) === (year % 2); }
  function normalizeNumber(v) {
    var n = Number(v);
    return isFinite(n) ? n : NaN;
  }

  /** 일반건강검진 대상 판정 */
  function generalCheckup(member, year) {
    var birth = normalizeNumber(member.birthYear);
    var qual = QUAL[member.qual] ? member.qual : 'office';
    var age = ageIn(birth, year);
    var rule = QUAL[qual];
    if (!isFinite(birth) || birth < 1900 || birth > year) {
      return { eligible: false, reason: '출생연도를 확인해 주세요.' };
    }
    if (rule.minAge && age < rule.minAge) {
      return {
        eligible: false,
        kind: null,
        age: age,
        reason: rule.minAge + '세 이상부터 대상입니다 · ' + rule.label
      };
    }
    if (qual === 'medicaid' && age >= 66) {
      var m66 = age === 66 || parityMatch(birth, year);
      return {
        eligible: m66,
        kind: '의료급여 생애전환기검진',
        age: age,
        reason: m66
          ? '의료급여수급권자는 66세에 생애전환기검진을 받고, 그 뒤로는 2년마다 받습니다.'
          : '의료급여수급권자는 66세 이상 생애전환기검진을 2년마다 받습니다. ' + year + '년은 차례가 아니고 다음 대상은 ' + nextGeneralYear(member, year) + '년입니다.'
      };
    }
    if (rule.cycle === 1) {
      return {
        eligible: true,
        kind: age === 66 ? '생애전환기검진' : '일반건강검진',
        age: age,
        reason: '사무직이 아닌 직장가입자는 출생연도와 관계없이 해마다 받습니다.' + (age === 66 ? ' 66세는 생애전환기검진으로 인지기능·폐기능 등의 항목이 더해집니다.' : '')
      };
    }
    var hit = parityMatch(birth, year);
    var isTurn = age === 66 ? '생애전환기검진' : '일반건강검진';
    return {
      eligible: hit,
      kind: isTurn,
      age: age,
      reason: hit
        ? '2년 주기 대상이라 ' + birth + '년생은 ' + year + '년(짝·홀 일치)이 검진 연도입니다.' + (age === 66 ? ' 66세라 생애전환기검진으로 받습니다.' : '')
        : '2년 주기 대상이라 ' + birth + '년생은 ' + year + '년이 검진 연도가 아닙니다. 다음 대상은 ' + nextGeneralYear(member, year) + '년입니다.'
    };
  }

  function nextGeneralYear(member, year, limit) {
    var max = year + (limit || 12);
    for (var y = year + 1; y <= max; y++) {
      if (generalCheckup(member, y).eligible) return y;
    }
    return null;
  }

  /** 검진 연도에 함께 붙는 연령별 항목 */
  function ageItems(member, year) {
    var age = ageIn(normalizeNumber(member.birthYear), year);
    var female = member.sex === 'F';
    var out = [];
    if (!isFinite(age) || age < 0) return out;

    if (age === 40) out.push({ code: 'hepb', name: 'B형간염 항원·항체 검사', note: '40세 1회' });
    if (age === 56) out.push({ code: 'hepc', name: 'C형간염 항체 검사', note: '56세 1회' });
    if (female && (age === 54 || age === 60 || age === 66)) out.push({ code: 'bmd', name: '골밀도 검사', note: '여성 54·60·66세' });
    if (age === 56 || age === 66) out.push({ code: 'pft', name: '폐기능 검사', note: '56·66세' });
    if (age >= 66) out.push({ code: 'cog', name: '인지기능장애 검사(KDSQ-C)', note: '66세 이상 2년마다' });
    if (age === 40 || age === 50 || age === 60 || age === 70) out.push({ code: 'lifestyle', name: '생활습관평가', note: '40·50·60·70세' });
    if (age >= 20 && age <= 34 && age % 2 === 0) out.push({ code: 'mind', name: '정신건강검사(PHQ-9)', note: '20~34세 2년마다' });
    if (age === 35) out.push({ code: 'mind', name: '정신건강검사(PHQ-9)', note: '35~39세 중 1회' });
    if (age === 40 || age === 50 || age === 60 || age === 70) out.push({ code: 'mind', name: '정신건강검사(PHQ-9)', note: '40·50·60·70대 각 1회' });
    if (age >= 20 && age <= 34 && age % 2 === 0) out.push({ code: 'psychosis', name: '조기정신증 검사(CAPE-15)', note: '20~34세 2년마다' });
    if (age === 66 || age === 70 || age === 80) out.push({ code: 'function', name: '노인신체기능(낙상) 검사', note: '66·70·80세' });
    if (age === 40) out.push({ code: 'oral', name: '구강검진 · 치면세균막 검사', note: '40세' });
    return out;
  }

  /** 6대 암검진 대상 */
  function cancerScreenings(member, year) {
    var birth = normalizeNumber(member.birthYear);
    var age = ageIn(birth, year);
    var female = member.sex === 'F';
    var out = [];
    if (!isFinite(birth) || birth > year) return out;
    var hit = parityMatch(birth, year);

    if (age >= 40 && hit) out.push({ code: 'stomach', name: '위암 검진', how: '위내시경(또는 위장조영검사)', period: '연 1회 · 2년 주기', why: '40세 이상 2년마다(출생연도 짝·홀)' });
    if (age >= 50) out.push({ code: 'colon', name: '대장암 검진', how: '분변잠혈검사', period: '매년', why: '50세 이상 매년' });
    if (female && age >= 40 && hit) out.push({ code: 'breast', name: '유방암 검진', how: '유방촬영술', period: '2년 주기', why: '40세 이상 여성 2년마다' });
    if (female && age >= 20 && hit) out.push({ code: 'cervix', name: '자궁경부암 검진', how: '자궁경부세포검사', period: '2년 주기', why: '20세 이상 여성 2년마다' });
    if (age >= 40 && member.liverRisk) out.push({ code: 'liver', name: '간암 검진', how: '간초음파 + 혈청알파태아단백', period: '6개월 주기(상·하반기)', why: '40세 이상 간암 고위험군 6개월마다' });
    if (age >= 54 && age <= 74 && member.smoking30 && hit) out.push({ code: 'lung', name: '폐암 검진', how: '저선량 흉부CT', period: '2년 주기', why: '54~74세 30갑년 이상 흡연력 2년마다' });
    return out;
  }

  /** 한 사람의 한 해 계획 */
  function planForYear(member, year) {
    var gen = generalCheckup(member, year);
    var cancers = cancerScreenings(member, year);
    var items = gen.eligible ? ageItems(member, year) : [];
    return {
      year: year,
      age: ageIn(normalizeNumber(member.birthYear), year),
      general: gen,
      items: items,
      cancers: cancers,
      hasAnything: gen.eligible || cancers.length > 0
    };
  }

  /** 가족 전체 n년 계획 */
  function calendar(members, startYear, years) {
    var span = years || 5;
    var rows = [];
    for (var i = 0; i < span; i++) {
      var y = startYear + i;
      rows.push({
        year: y,
        members: members.map(function (m) {
          var p = planForYear(m, y);
          p.memberId = m.id;
          p.memberName = m.name;
          return p;
        })
      });
    }
    return rows;
  }

  /** 올해 요약: 누가 무엇을 받아야 하나 */
  function summary(members, year) {
    return members.map(function (m) {
      var p = planForYear(m, year);
      return {
        id: m.id,
        name: m.name,
        age: p.age,
        general: p.general,
        items: p.items,
        cancers: p.cancers,
        nextYear: p.general.eligible ? year : nextGeneralYear(m, year)
      };
    });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateStamp(y, m, d) { return '' + y + pad(m) + pad(d); }
  function escapeIcs(text) {
    return String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  /** 검진 일정 .ics 파일 문자열 */
  function buildIcs(members, startYear, years, stampDate) {
    var span = years || 5;
    var now = stampDate || new Date();
    var dtstamp = '' + now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + 'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CheckupPlan//Family Health Checkup//KO',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:검진플랜 — 가족 건강검진'
    ];
    var cal = calendar(members, startYear, span);
    cal.forEach(function (row) {
      row.members.forEach(function (p) {
        var m = members.filter(function (x) { return x.id === p.memberId; })[0];
        if (!m) return;
        if (p.general.eligible) {
          var names = [p.general.kind].concat(p.items.map(function (i) { return i.name; }));
          lines.push('BEGIN:VEVENT');
          lines.push('UID:' + dateStamp(row.year, 3, 1) + '-' + encodeURIComponent(String(m.id)) + '-general@checkupplan');
          lines.push('DTSTAMP:' + dtstamp);
          lines.push('DTSTART;VALUE=DATE:' + dateStamp(row.year, 3, 1));
          lines.push('DTEND;VALUE=DATE:' + dateStamp(row.year, 3, 2));
          lines.push('SUMMARY:' + escapeIcs('[건강검진] ' + m.name + ' — ' + p.general.kind));
          lines.push('DESCRIPTION:' + escapeIcs('받을 항목: ' + names.join(', ') + '\\n검진 기간: ' + row.year + '년 1월 ~ 12월\\n공단 검진대상 조회로 확정 확인'));
          lines.push('TRANSP:TRANSPARENT');
          lines.push('BEGIN:VALARM', 'TRIGGER:-P7D', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeIcs('건강검진 일정이 일주일 남았습니다'), 'END:VALARM');
          lines.push('END:VEVENT');
        }
        if (p.cancers.length) {
          var cnames = p.cancers.map(function (c) { return c.name; });
          lines.push('BEGIN:VEVENT');
          lines.push('UID:' + dateStamp(row.year, 4, 1) + '-' + encodeURIComponent(String(m.id)) + '-cancer@checkupplan');
          lines.push('DTSTAMP:' + dtstamp);
          lines.push('DTSTART;VALUE=DATE:' + dateStamp(row.year, 4, 1));
          lines.push('DTEND;VALUE=DATE:' + dateStamp(row.year, 4, 2));
          lines.push('SUMMARY:' + escapeIcs('[암검진] ' + m.name + ' — ' + cnames.join(' · ')));
          lines.push('DESCRIPTION:' + escapeIcs('받을 검진: ' + p.cancers.map(function (c) { return c.name + '(' + c.how + ')'; }).join(', ') + '\\n검진 기간: ' + row.year + '년 1월 ~ 12월\\n간암은 상·하반기 2회'));
          lines.push('TRANSP:TRANSPARENT');
          lines.push('END:VEVENT');
        }
      });
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function blankMember(id) {
    return { id: id || 'm' + Math.random().toString(36).slice(2, 8), name: '', birthYear: '', sex: 'F', qual: 'office', liverRisk: false, smoking30: false };
  }

  return {
    QUAL: QUAL,
    ageIn: ageIn,
    parityMatch: parityMatch,
    generalCheckup: generalCheckup,
    nextGeneralYear: nextGeneralYear,
    ageItems: ageItems,
    cancerScreenings: cancerScreenings,
    planForYear: planForYear,
    calendar: calendar,
    summary: summary,
    buildIcs: buildIcs,
    blankMember: blankMember
  };
});
