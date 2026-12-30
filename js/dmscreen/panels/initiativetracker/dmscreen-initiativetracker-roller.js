export class InitiativeTrackerRoller {
	static _getRollName (name) {
		return `Initiative Tracker${name ? ` \u2014 ${name}` : ""}`;
	}

	async pGetRollInitiative ({mon, name, initiativeModifier, advantage = 0}) {
		name ??= mon?.name;
		initiativeModifier ??= mon ? Renderer.monster.getInitiativeBonusNumber({mon}) : 0;

		const dice = advantage > 0 ? "2d20dl1" : advantage < 0 ? "2d20dh1" : "1d20";
		return Renderer.dice.pRoll2(`${dice}${UiUtil.intToBonus(initiativeModifier)}`, {
			isUser: false,
			name: this.constructor._getRollName(name ?? mon?.name),
			label: "Initiative",
		}, {isResultUsed: true});
	}

	async pGetOrRollHp (mon, {isRollHp}) {
		if (!isRollHp && mon.hp.average && !isNaN(mon.hp.average)) return Number(mon.hp.average);

		if (isRollHp && mon.hp.formula) {
			return Renderer.dice.pRoll2(mon.hp.formula, {
				isUser: false,
				name: this.constructor._getRollName(mon?.name),
				label: "HP",
			}, {isResultUsed: true});
		}

		return null;
	}
}
