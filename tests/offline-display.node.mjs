// Run with node --test tests/offline-display.node.mjs; Node 24 strips TypeScript types.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalAnalysisBadge } from '../lib/analysis-display.ts';
const valid = { mode:'live', confidence:0.8, growth_stage_estimate:'veg', plant_identification:'cannabis', plant_identification_confidence:0.9, plant_identification_evidence:['visible'], health_score:86 };
test('fallback score not shown', () => assert.equal(journalAnalysisBadge(false, {...valid, mode:'safe_fallback', health_score:50}).label,'NICHT BESTIMMBAR'));
test('fixture and demo explicitly labelled', () => {assert.equal(journalAnalysisBadge(false, {...valid, mode:'fixture'}).label,'DEMO'); assert.equal(journalAnalysisBadge(true,valid).label,'DEMO');});
test('identity and confidence required', () => { for (const a of [{...valid, confidence:0.57},{...valid, plant_identification_confidence:0.79},{...valid, plant_identification_evidence:[]},{...valid,growth_stage_estimate:'unknown'}]) assert.equal(journalAnalysisBadge(false,a).label,'NICHT BESTIMMBAR'); });
test('supported live score is shown', () => assert.deepEqual(journalAnalysisBadge(false,valid),{label:'86 / 100',tone:'green'}));
