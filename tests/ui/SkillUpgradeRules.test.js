import { describe, it, expect } from 'vitest';

import {
	createSkillUpgradeOrder,
	diagnoseSkillUpgrade,
	stageSkillPlan
} from 'UI/Components/SkillList/SkillRequirements.js';

// Synthetic job 1: skill 1 (max 10), skill 2 needs skill 1 Lv 5 (max 5),
// skill 3 needs quest skill 4, skill 4 is a quest skill (max 1).
const skillTreeView = { 1: { list: 1, beforeJob: null, 1: 0, 2: 1, 3: 2, 4: 3 } };
const skillInfo = {
	1: { MaxLv: 10, _NeedSkillList: [] },
	2: { MaxLv: 5, _NeedSkillList: [[1, 5]] },
	3: { MaxLv: 3, _NeedSkillList: [[4, 1]] },
	4: { MaxLv: 1, Type: 'Quest', _NeedSkillList: [] }
};

function diagnose(skillId, ownedSkills, availablePoints, plan = new Map()) {
	return diagnoseSkillUpgrade({ plan, skillId, ownedSkills, skillInfo, skillTreeView, jobId: 1, availablePoints });
}

describe('diagnoseSkillUpgrade', () => {
	it('allows a skill whose requirements are met', () => {
		expect(diagnose(2, { 1: { level: 5 } }, 1)).toBeNull();
	});

	it('allows a skill whose missing prerequisites fit in the points left', () => {
		expect(diagnose(2, { 1: { level: 3 } }, 3)).toBeNull();
	});

	it('blocks when no skill points are left', () => {
		expect(diagnose(1, { 1: { level: 1 } }, 0)).toBe('no_points');
	});

	it('blocks a skill already at its maximum level', () => {
		expect(diagnose(1, { 1: { level: 10 } }, 5)).toBe('max');
	});

	it('counts levels already staged towards the maximum and the points', () => {
		const plan = new Map([[1, { count: 10, isQuest: false }]]);
		expect(diagnose(1, { 1: { level: 1 } }, 20, plan)).toBe('max');
		expect(diagnose(2, { 1: { level: 1 } }, 9, plan)).toBe('no_points');
	});

	it('blocks when the prerequisite chain costs more than the points left', () => {
		expect(diagnose(2, { 1: { level: 1 } }, 2)).toBe('points');
	});

	it('blocks a skill whose prerequisite is an unlearned quest skill', () => {
		expect(diagnose(3, {}, 10)).toBe('prerequisite');
	});

	it('blocks raising a quest skill with points', () => {
		expect(diagnose(4, {}, 10)).toBe('quest');
	});

	it('blocks an unknown skill', () => {
		expect(diagnose(999, {}, 10)).toBe('unknown');
	});

	it('agrees with stageSkillPlan and orders prerequisites first', () => {
		const owned = { 1: { level: 3 } };
		const staged = stageSkillPlan({
			plan: new Map(),
			skillId: 2,
			ownedSkills: owned,
			skillInfo,
			skillTreeView,
			jobId: 1,
			availablePoints: 3
		});
		expect(staged.cost).toBe(3);
		const order = createSkillUpgradeOrder({
			plan: staged.plan,
			ownedSkills: owned,
			skillInfo,
			skillTreeView,
			jobId: 1,
			availablePoints: 3
		});
		expect(order).toEqual([1, 1, 2]);
	});
});
