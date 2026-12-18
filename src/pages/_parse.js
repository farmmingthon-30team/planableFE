// A8 → B2: needs/parse를 rule(즉시) + llm(AI 켜졌을 때만, 늦게 옴) 두 번 부름
import { api } from '../api.js';
import { get, update } from '../store.js';
import { go } from '../main.js';
import { domainLabel } from '../constants.js';

const LLM_WAIT_MS = 60000;

export async function parseAndGo({ text, picked, mode }) {
  const input = get().input;
  const body = text || `${picked.map(domainLabel).join(', ')}에 도움이 필요해요.`;
  const inputMode = mode === 'voice' ? 'voice' : text ? 'text' : 'pick';
  const { data } = await api.parseNeeds({ engine: 'rule', text: body, input, inputMode }).catch(() => ({ data: { needs: [] } }));

  update((s) => {
    s.ui.rawNeedText = text;
    s.ui.inputMode = inputMode;
    const needs = data.needs.map((n) => ({ ...n, confirmed: true }));
    picked.filter((d) => !needs.some((n) => n.domain === d)).forEach((d) => needs.push({
      id: `p_${d}`, domain: d, item: null, label: domainLabel(d), kind: 'want', evidence: null, confirmed: true,
    }));
    s.input.needs = needs;
    s.input.priority = [...new Set([...(data.priority ?? []), ...needs.map((n) => n.domain)])];
    if (data.mobility_difficulty != null) s.input.mobility_difficulty = data.mobility_difficulty;
    s.result.parse = { blocked_mentions: data.blocked_mentions ?? [], llm_status: data.llm_status, masked_fields: data.masked_fields ?? [] };
    s.result.llmDiff = null;
    s.result.options = null; s.result.selectedOptionId = null;
  });

  if (get().ui.aiAvailable) {
    const timer = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), LLM_WAIT_MS));
    Promise.race([api.parseNeeds({ engine: 'llm', text: body, input, inputMode, base: data.needs }), timer])
      .then(({ data: llm }) => {
        const added = (llm.diff ?? []).filter((d) => d.op === 'add' && d.after).map((d) => d.after);
        if (added.length) update((s) => { s.result.llmDiff = added; });
      })
      .catch(() => { /* 늦거나 실패하면 rule 결과 그대로 */ });
  }
  go('/result/analysis');
}
