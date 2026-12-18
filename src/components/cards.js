import { esc, krw, minutes } from '../format.js';
import { badge, price, fact } from './ui.js';

const meter = (label, value, pct, tone) => `
  <div class="meter">
    <div class="meter-row"><span>${esc(label)}</span><strong class="${tone === 'brown' ? 'loss' : 'green'}">${value}</strong></div>
    <div class="track"><span class="${tone}" style="width:${Math.max(0, Math.min(100, pct))}%"></span></div>
  </div>`;

const lostOf = (o) => o.care_minutes_lost_display ?? o.care_minutes_lost;

// B3 계획 카드
export function planCard(o, i, selected, maxLost, { showLost = true } = {}) {
  const lost = lostOf(o);
  const cov = o.coverage;
  const covText = cov.covered === cov.total ? `${cov.total}개 모두 반영` : `${cov.total}개 중 ${cov.covered}개 반영`;
  const oneTime = o.one_time_items ?? [];
  const firstBig = o.months?.find((m) => m.prepay_krw > o.monthly_cost_krw);
  return `
  <article class="plan ${selected ? 'on' : ''}">
    <label class="plan-top">
      <input type="radio" name="opt" value="${esc(o.id)}" ${selected ? 'checked' : ''}>
      <span class="mark" aria-hidden="true"></span>
      <span>계획 ${i + 1}</span>
      ${o.recommended ? '<span class="badge-rec">추천</span>' : ''}
    </label>
    <div><h2>${esc(o.title)}</h2>${o.subtitle ? `<p class="desc">${esc(o.subtitle)}</p>` : ''}</div>
    <div class="plan-amount"><strong>월 ${krw(o.monthly_cost_krw)}</strong>
      <span>${oneTime.length ? oneTime.map((x) => `${x.month}월에 ${esc(x.label)} ${krw(x.amount_krw)} 추가 (1회)`).join(' · ') : '예상 지출'}</span></div>
    ${meter('요청 항목', covText, cov.total ? (cov.covered / cov.total) * 100 : 0, 'green')}
    ${showLost ? meter('줄어드는 활동지원 시간', `월 ${minutes(lost)}`, maxLost ? (lost / maxLost) * 100 : 0, 'brown') : ''}
    <div class="facts">
      ${fact('이용 서비스', o.items.map((x) => esc(x.label)).join(' · '))}
      ${o.six_month_cost_krw != null ? fact('6개월 예상 지출', krw(o.six_month_cost_krw)) : ''}
    </div>
    ${firstBig ? `<p class="hint">${firstBig.month}월에는 ${krw(firstBig.prepay_krw)}을 먼저 결제합니다. 보조기기 구입은 사전에 이용계획에 포함해야 합니다.</p>` : ''}
    ${o.why?.length ? `<details><summary>계획 수립 근거 보기</summary>
      <ul class="why">${o.why.map((w) => `<li>${esc(w.text)}</li>`).join('')}</ul></details>` : ''}
  </article>`;
}

// B5 비율 카드. hourly=false면 발달재활(금액)
export function ratioRow(r, { selected, maxLost, hourly, needMin, baseMinutes, name }) {
  const lost = r.care_minutes_lost_display ?? r.care_minutes_lost;
  const blocked = r.meets_min_care === false;
  const title = r.ratio === 0 ? '0% · 기존 급여 유지' : blocked ? `${r.ratio}% · 필수 시간 미달` : `${r.ratio}% 전환`;
  const short = blocked && needMin != null ? needMin - r.remaining_minutes : null;
  return `
  <article class="plan ${selected ? 'on' : ''} ${blocked ? 'blocked' : ''}">
    <label class="plan-top">
      <input type="radio" name="ratio" value="${r.ratio}" ${selected ? 'checked' : ''} ${blocked ? 'aria-describedby="short' + r.ratio + '"' : ''}>
      ${blocked ? '' : '<span class="mark" aria-hidden="true"></span>'}
      <h2>${esc(title)}</h2>
      ${r.recommended ? '<span class="badge-rec">추천</span>' : ''}
    </label>
    <div class="facts">${fact('월 개인예산', krw(r.budget_krw))}</div>
    ${!hourly ? `<div class="facts">${fact('유지되는 이용 금액', `월 ${krw(r.remaining_krw)}`)}</div>`
      : r.ratio === 0 ? `${(baseMinutes ?? r.remaining_minutes) == null ? '' : `<div class="facts">${fact(`유지되는 ${name} 시간`, `<span class="loss">약 ${minutes(baseMinutes ?? r.remaining_minutes)}</span>`)}</div>`}
        <p class="desc">${esc(name)} 급여를 전액 유지하고 다른 지원을 알아볼 수 있습니다.</p>`
      : `${meter(`줄어드는 ${name} 시간`, `월 ${minutes(lost)}`, maxLost ? (lost / maxLost) * 100 : 0, 'brown')}
        ${blocked ? `<p class="short" id="short${r.ratio}">약 ${minutes(r.remaining_minutes)}이 남아 ${minutes(short)}이 부족합니다.</p>`
          : r.remaining_minutes != null ? `<div class="facts">${fact(`유지되는 ${name} 시간`, `약 ${minutes(r.remaining_minutes)}`)}</div>` : ''}`}
  </article>`;
}

const srcLine = (s) => !s ? '' : `<p class="src">출처: ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}${s.checked_at ? ` · ${esc(s.checked_at)} 확인` : ''}</p>`;
const dist = (r) => (r.scope === 'same_sido' && r.distance_km != null ? `<p class="small">직선거리 ${r.distance_km} km (시·군·구 가운데 점 기준)</p>` : '');

// B4 Resource 카드: type별 (명세 5-9 표)
export function resourceCard(r) {
  const head = r.label ? `<p class="small muted">${esc(r.label)}</p>` : '';
  let body = '';
  switch (r.type) {
    case 'provider_count': {
      const g = r.quality_grade?.grade_counts;
      body = `<p><strong>이 지역 등록 제공기관 ${r.count}곳</strong></p>${g ? `<p>${Object.entries(g).map(([k, v]) => `${esc(k)}등급 ${v}곳`).join(' · ')}</p>` : ''}`;
      break;
    }
    case 'facility':
      body = `<p><strong>${esc(r.title)}</strong></p>${r.facility_kind ? `<p class="small">${esc(r.facility_kind)}${r.sports ? ` · ${esc(r.sports.join(', '))}` : ''}</p>` : ''}${r.note ? `<p>${esc(r.note)}</p>` : ''}`;
      break;
    case 'program':
      body = `<p><strong>${esc(r.title)}</strong></p>${r.schedule ? `<p>${esc(r.schedule)}</p>` : ''}${r.capacity_status ? `<p class="small">정원: ${esc(r.capacity_status)}</p>` : ''}`;
      break;
    case 'course':
      body = `<p><strong>${esc(r.title)}</strong> ${r.program_status === 'ended' ? '<span class="badge b-unk">지난 강좌</span>' : ''}</p>${r.period ? `<p>${esc(r.period)}</p>` : ''}${r.price ? `<p>수강료 ${price(r.price)}</p>` : ''}`;
      break;
    case 'online_course':
      body = `<p><strong>${esc(r.title)}</strong></p><p>${esc(r.platform ?? '')}${r.url ? ` · <a href="${esc(r.url)}" target="_blank" rel="noopener">바로 가기</a>` : ''}</p>`;
      break;
    case 'job':
      body = `<p><strong>${esc(r.role ?? r.title)}</strong></p>${r.employment_type ? `<p>${esc(r.employment_type)}</p>` : ''}`;
      break;
    case 'assistive_device':
      body = `<p><strong>${esc((r.examples ?? []).join(', '))}</strong></p><p>${price(r.price)}</p>`;
      break;
    case 'mobility_center': {
      const d = r.details ?? {};
      body = `<p><strong>${esc(r.title)}</strong></p>${d.fare ? `<p>${esc(d.fare)}</p>` : ''}
        ${d.hours || d.target ? `<p class="small">${[d.hours && `운영 ${esc(d.hours)}`, d.target && `대상 ${esc(d.target)}`].filter(Boolean).join(' · ')}</p>` : ''}
        ${d.vehicles_available != null ? `<p class="small">지금 이용 가능 차량 ${d.vehicles_available}대 (${esc(r.fetched_at)} 기준)</p>` : ''}`;
      break;
    }
    default:
      body = `<p><strong>${esc(r.title ?? '')}</strong></p>`;
  }
  return `<div class="place">${head}${body}${dist(r)}${srcLine(r.source)}</div>`;
}

// 먼저 알아볼 제도 (주황 상자)
export function programBox(p) {
  return `
  <div class="callout loss">
    <p><strong>먼저 알아볼 제도: ${esc(p.name)}</strong></p>
    <p>${esc(p.why)}</p>
    <p>대상: ${esc(p.target)} · 신청: ${esc(p.how_to_apply)}</p>
  </div>`;
}

export { badge };
