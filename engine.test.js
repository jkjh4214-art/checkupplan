const assert = (typeof module === 'object' && module.exports) ? require('assert') : globalThis.assertLib;
const E = (typeof module === 'object' && module.exports) ? require('./engine.js') : globalThis.CheckupEngine;

let pass = 0, fail = 0;
const fails = [];
function t(name, fn) {
  try { fn(); pass++; }
  catch (e) { fail++; fails.push(name + ' :: ' + e.message); }
}
function has(list, code) { return list.some(x => x.code === code); }

// ── 기본 계산 ──────────────────────────────────────────────
t('나이 = 검진연도 - 출생연도', () => assert.strictEqual(E.ageIn(1983, 2026), 43));
t('짝홀 일치: 1983/2026 불일치', () => assert.strictEqual(E.parityMatch(1983, 2026), false));
t('짝홀 일치: 1984/2026 일치', () => assert.strictEqual(E.parityMatch(1984, 2026), true));
t('짝홀 일치: 1983/2027 일치', () => assert.strictEqual(E.parityMatch(1983, 2027), true));

// ── 일반건강검진 ───────────────────────────────────────────
const office = { id: 'a', name: '가', birthYear: 1990, sex: 'F', qual: 'office' };
t('사무직 2년 주기: 1990년생 2026년 대상', () => {
  const r = E.generalCheckup(office, 2026);
  assert.strictEqual(r.eligible, true);
  assert.strictEqual(r.kind, '일반건강검진');
});
t('사무직 2년 주기: 1990년생 2027년 비대상', () => assert.strictEqual(E.generalCheckup(office, 2027).eligible, false));
t('다음 대상 연도 계산: 1990년생 2027→2028', () => assert.strictEqual(E.nextGeneralYear(office, 2027), 2028));
t('비사무직은 매년 대상(2027)', () => assert.strictEqual(E.generalCheckup({ ...office, qual: 'nonoffice' }, 2027).eligible, true));
t('비사무직은 출생연도 무관(1961년생 2026)', () => assert.strictEqual(E.generalCheckup({ ...office, birthYear: 1961, qual: 'nonoffice' }, 2026).eligible, true));
t('지역세대주 나이 제한 없음(18세 2026 1980년생 아님)', () => assert.strictEqual(E.generalCheckup({ ...office, birthYear: 1980, qual: 'local_head' }, 2026).eligible, true));
t('지역세대원 20세 미만은 비대상', () => {
  const r = E.generalCheckup({ ...office, birthYear: 2008, qual: 'local_member' }, 2026);
  assert.strictEqual(r.eligible, false);
  assert.ok(/20세 이상/.test(r.reason));
});
t('지역세대원 20세 이상은 짝홀 적용(2006년생 2026 대상)', () => assert.strictEqual(E.generalCheckup({ ...office, birthYear: 2006, qual: 'local_member' }, 2026).eligible, true));
t('피부양자 20세 미만 비대상', () => assert.strictEqual(E.generalCheckup({ ...office, birthYear: 2010, qual: 'dependent' }, 2026).eligible, false));
t('의료급여 30세 짝홀 대상(1996년생 2026)', () => assert.strictEqual(E.generalCheckup({ ...office, birthYear: 1996, qual: 'medicaid' }, 2026).eligible, true));
t('의료급여 66세는 생애전환기검진', () => {
  const r = E.generalCheckup({ ...office, birthYear: 1960, qual: 'medicaid' }, 2026);
  assert.strictEqual(r.eligible, true);
  assert.strictEqual(r.kind, '의료급여 생애전환기검진');
});
t('출생연도 범위 오류 처리', () => assert.strictEqual(E.generalCheckup({ ...office, birthYear: 1800 }, 2026).eligible, false));

// ── 연령별 항목 ───────────────────────────────────────────
const female = (birth, extra) => ({ id: 'f', name: '여', birthYear: birth, sex: 'F', qual: 'office', ...(extra || {}) });
const male = (birth, extra) => ({ id: 'm', name: '남', birthYear: birth, sex: 'M', qual: 'office', ...(extra || {}) });

t('40세 B형간염 검사', () => assert.ok(has(E.ageItems(female(1986), 2026), 'hepb')));
t('41세 B형간염 검사 없음', () => assert.ok(!has(E.ageItems(female(1985), 2026), 'hepb')));
t('56세 C형간염 검사', () => assert.ok(has(E.ageItems(male(1970), 2026), 'hepc')));
t('55세 C형간염 검사 없음', () => assert.ok(!has(E.ageItems(male(1971), 2026), 'hepc')));
t('여성 54세 골밀도', () => assert.ok(has(E.ageItems(female(1972), 2026), 'bmd')));
t('여성 55세 골밀도 없음', () => assert.ok(!has(E.ageItems(female(1971), 2026), 'bmd')));
t('남성 60세 골밀도 없음', () => assert.ok(!has(E.ageItems(male(1966), 2026), 'bmd')));
t('56세 폐기능 검사', () => assert.ok(has(E.ageItems(male(1970), 2026), 'pft')));
t('66세 폐기능 검사', () => assert.ok(has(E.ageItems(female(1960), 2026), 'pft')));
t('65세 폐기능 검사 없음', () => assert.ok(!has(E.ageItems(male(1961), 2026), 'pft')));
t('66세 이상 인지기능 검사', () => assert.ok(has(E.ageItems(male(1950), 2026), 'cog')));
t('65세 인지기능 검사 없음', () => assert.ok(!has(E.ageItems(male(1961), 2026), 'cog')));
t('40세 생활습관평가', () => assert.ok(has(E.ageItems(male(1986), 2026), 'lifestyle')));
t('41세 생활습관평가 없음', () => assert.ok(!has(E.ageItems(male(1985), 2026), 'lifestyle')));
t('28세 정신건강검사(짝수 나이)', () => assert.ok(has(E.ageItems(female(1998), 2026), 'mind')));
t('29세 정신건강검사 없음', () => assert.ok(!has(E.ageItems(female(1997), 2026), 'mind')));
t('35세 정신건강검사 1회', () => assert.ok(has(E.ageItems(female(1991), 2026), 'mind')));
t('28세 조기정신증 검사', () => assert.ok(has(E.ageItems(female(1998), 2026), 'psychosis')));
t('66세 노인신체기능 검사', () => assert.ok(has(E.ageItems(female(1960), 2026), 'function')));
t('40세 구강검진 치면세균막', () => assert.ok(has(E.ageItems(female(1986), 2026), 'oral')));

// ── 6대 암검진 ────────────────────────────────────────────
t('위암 40세 미만 제외', () => assert.ok(!has(E.cancerScreenings(female(1987), 2026), 'stomach')));
t('위암 40세 짝홀 일치 포함', () => assert.ok(has(E.cancerScreenings(female(1986), 2026), 'stomach')));
t('위암 짝홀 불일치 제외', () => assert.ok(!has(E.cancerScreenings(female(1985), 2026), 'stomach')));
t('대장암 50세 매년 포함(짝홀 무관)', () => assert.ok(has(E.cancerScreenings(male(1975), 2026), 'colon')));
t('대장암 49세 제외', () => assert.ok(!has(E.cancerScreenings(male(1977), 2026), 'colon')));
t('유방암 여성 40세 포함', () => assert.ok(has(E.cancerScreenings(female(1986), 2026), 'breast')));
t('유방암 남성 제외', () => assert.ok(!has(E.cancerScreenings(male(1986), 2026), 'breast')));
t('자궁경부암 여성 20세 포함', () => assert.ok(has(E.cancerScreenings(female(2006), 2026), 'cervix')));
t('자궁경부암 남성 제외', () => assert.ok(!has(E.cancerScreenings(male(2006), 2026), 'cervix')));
t('간암 고위험군 40세 포함(짝홀 무관)', () => assert.ok(has(E.cancerScreenings(male(1980, { liverRisk: true }), 2026), 'liver')));
t('간암 고위험군 아니면 제외', () => assert.ok(!has(E.cancerScreenings(male(1980), 2026), 'liver')));
t('간암 39세 제외', () => assert.ok(!has(E.cancerScreenings(male(1987, { liverRisk: true }), 2026), 'liver')));
t('폐암 54세 고위험군 포함(짝홀 일치)', () => assert.ok(has(E.cancerScreenings(male(1972, { smoking30: true }), 2026), 'lung')));
t('폐암 53세 제외', () => assert.ok(!has(E.cancerScreenings(male(1973, { smoking30: true }), 2026), 'lung')));
t('폐암 75세 제외', () => assert.ok(!has(E.cancerScreenings(male(1951, { smoking30: true }), 2026), 'lung')));
t('폐암 흡연력 없으면 제외', () => assert.ok(!has(E.cancerScreenings(male(1972), 2026), 'lung')));
t('폐암 74세 포함(짝홀 일치 1952/2026)', () => assert.ok(has(E.cancerScreenings(male(1952, { smoking30: true }), 2026), 'lung')));

// ── 통합 계획·캘린더 ──────────────────────────────────────
const fam = [
  { id: 'p1', name: '아버지', birthYear: 1958, sex: 'M', qual: 'local_head', liverRisk: false, smoking30: false },
  { id: 'p2', name: '어머니', birthYear: 1962, sex: 'F', qual: 'local_head' },
  { id: 'p3', name: '나', birthYear: 1983, sex: 'M', qual: 'office' },
  { id: 'p4', name: '아이', birthYear: 2026, sex: 'F', qual: 'dependent' }
];
t('가족 5년 캘린더 길이', () => assert.strictEqual(E.calendar(fam, 2026, 5).length, 5));
t('캘린더 열 길이 = 가족 수', () => assert.strictEqual(E.calendar(fam, 2026, 5)[0].members.length, 4));
t('1958년생 2026년: 일반+암검진 있음', () => {
  const p = E.planForYear(fam[0], 2026);
  assert.strictEqual(p.hasAnything, true);
  assert.strictEqual(p.general.eligible, true);
  assert.ok(p.cancers.length >= 2); // 위암·대장암
});
t('1962년생 2026년: 유방암 포함', () => assert.ok(has(E.planForYear(fam[1], 2026).cancers, 'breast')));
t('1983년생 2026년: 일반검진 비대상(홀수생·짝수해)', () => assert.strictEqual(E.planForYear(fam[2], 2026).general.eligible, false));
t('2026년생 아이: 아무 검진 없음', () => {
  const p = E.planForYear(fam[3], 2026);
  assert.strictEqual(p.hasAnything, false);
  assert.deepStrictEqual(p.items, []);
});
t('요약: 4명 모두 반환', () => assert.strictEqual(E.summary(fam, 2026).length, 4));
t('요약: 비대상자는 다음 연도 제시', () => assert.strictEqual(E.summary(fam, 2026)[2].nextYear, 2027));
t('요약: 대상자는 nextYear = 현재 연도', () => assert.strictEqual(E.summary(fam, 2026)[0].nextYear, 2026));
t('일반검진 비대상이면 연령별 항목도 비움', () => assert.deepStrictEqual(E.planForYear(fam[2], 2026).items, []));

// ── ICS ───────────────────────────────────────────────────
const ics = E.buildIcs(fam, 2026, 2, new Date(Date.UTC(2026, 11, 15, 0, 0, 0)));
t('ICS 헤더·푸터', () => {
  assert.ok(ics.startsWith('BEGIN:VCALENDAR'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
});
t('ICS 줄바꿈은 CRLF', () => assert.ok(ics.includes('\r\n')));
t('ICS 이벤트 포함', () => assert.ok(ics.includes('BEGIN:VEVENT')));
t('ICS 한글 요약 포함', () => assert.ok(ics.includes('[건강검진] 아버지')));
t('ICS 날짜 형식', () => assert.ok(/DTSTART;VALUE=DATE:\d{8}/.test(ics)));
t('ICS 알람 포함', () => assert.ok(ics.includes('BEGIN:VALARM')));
t('ICS DTSTAMP 형식', () => assert.ok(ics.includes('DTSTAMP:20261215T000000Z')));


// ── 66세 생애전환기 라벨 ─────────────────────────────────
t('66세 사무직은 생애전환기검진으로 표시', () => {
  const r = E.generalCheckup({ id: 'x', name: '부', birthYear: 1960, sex: 'F', qual: 'office' }, 2026);
  assert.strictEqual(r.eligible, true);
  assert.strictEqual(r.kind, '생애전환기검진');
});
t('66세 비사무직도 생애전환기검진', () => {
  const r = E.generalCheckup({ id: 'x', name: '부', birthYear: 1960, sex: 'M', qual: 'nonoffice' }, 2026);
  assert.strictEqual(r.kind, '생애전환기검진');
});
t('65세는 일반건강검진 라벨', () => {
  const r = E.generalCheckup({ id: 'x', name: '부', birthYear: 1961, sex: 'M', qual: 'nonoffice' }, 2026);
  assert.strictEqual(r.kind, '일반건강검진');
});
t('20세 미만 사유 문구에 나이 기준 포함', () => {
  const r = E.generalCheckup({ id: 'x', name: '아이', birthYear: 2020, sex: 'F', qual: 'dependent' }, 2026);
  assert.ok(/20세 이상부터 대상입니다/.test(r.reason));
  assert.ok(/직장 피부양자/.test(r.reason));
});
t('1983년생 2026년 다음 연도는 2027', () => {
  assert.strictEqual(E.nextGeneralYear({ birthYear: 1983, qual: 'office' }, 2026), 2027);
});
t('비사무직 다음 연도는 늘 다음 해', () => {
  assert.strictEqual(E.nextGeneralYear({ birthYear: 1983, qual: 'nonoffice' }, 2026), 2027);
});
t('1986년생 2027년 일반검진 비대상', () => {
  assert.strictEqual(E.generalCheckup({ birthYear: 1986, qual: 'office' }, 2027).eligible, false);
});
t('폐암 74세 1952년생 2026 대상', () => {
  assert.ok(has(E.cancerScreenings({ birthYear: 1952, sex: 'M', qual: 'office', smoking30: true }, 2026), 'lung'));
});

t('의료급여 66세는 생애전환기검진', () => {
  const r = E.generalCheckup({ birthYear: 1960, qual: 'medicaid' }, 2026);
  assert.strictEqual(r.eligible, true);
  assert.strictEqual(r.kind, '의료급여 생애전환기검진');
});
t('의료급여 68세 짝홀 일치(1958년생·2026년)는 대상', () => {
  assert.strictEqual(E.generalCheckup({ birthYear: 1958, qual: 'medicaid' }, 2026).eligible, true);
});
t('의료급여 69세 짝홀 불일치(1958년생·2027년)는 비대상', () => {
  assert.strictEqual(E.generalCheckup({ birthYear: 1958, qual: 'medicaid' }, 2027).eligible, false);
});
t('의료급여 65세는 일반건강검진 라벨', () => {
  const r = E.generalCheckup({ birthYear: 1960, qual: 'medicaid' }, 2025);
  assert.strictEqual(r.kind, '일반건강검진');
});

console.log('통과 ' + pass + ' / 실패 ' + fail);
if (fail) console.log(fails.join('\n'));
if (typeof process !== 'undefined' && process.exit) process.exit(fail ? 1 : 0);
