import {CharSheetUiUtil} from "./charsheet-ui-util.js";

/**
 * The "Details" page; the character profile page of the printed character sheet.
 * Layout after the 5e character sheet by Daryl Buckle (https://github.com/DarylBuckle/dnd-character-sheets, MIT).
 */
export class CharSheetUiDetails {
	constructor ({parent}) {
		this._parent = parent;
	}

	render (wrp) {
		const getIpt = (prop, label) => ComponentUiUtil.getIptStr(this._parent, prop, {html: `<input class="ve-form-control ve-charsheet__ipt-line" aria-label="${label}">`});
		const getAttr = (label, prop) => veT`<div class="ve-charsheet__attr">${getIpt(prop, label)}<div class="ve-charsheet__attr-label">${label}</div></div>`;

		const iptName = ComponentUiUtil.getIptStr(this._parent, "name", {html: `<input class="ve-form-control ve-charsheet__ipt-name" aria-label="Character name" placeholder="Unnamed character">`});

		veT`<div class="ve-charsheet__sheet">
			<div class="ve-charsheet__header">
				<div class="ve-charsheet__header-name">
					${iptName}
					<div class="ve-charsheet__attr-label">Character Name</div>
				</div>
				<div class="ve-charsheet__header-attrs">
					${getAttr("Age", "age")}
					${getAttr("Height", "height")}
					${getAttr("Weight", "weight")}
					${getAttr("Eyes", "eyes")}
					${getAttr("Skin", "skin")}
					${getAttr("Hair", "hair")}
				</div>
			</div>
			<div class="ve-charsheet__cols ve-charsheet__cols--2">
				<div class="ve-charsheet__col">
					${this._getImageBox({label: "Appearance", prop: "appearanceUrl"})}
					${CharSheetUiUtil.getBox({label: "Backstory", body: CharSheetUiUtil.getTextarea(this._parent, "backstory", {clazz: "ve-charsheet__textarea--tall"}), clazz: "ve-charsheet__box--grow"})}
				</div>
				<div class="ve-charsheet__col">
					${this._getAlliesBox()}
					${CharSheetUiUtil.getBox({label: "Additional Features &amp; Traits", body: CharSheetUiUtil.getTextarea(this._parent, "additionalFeatures")})}
					${CharSheetUiUtil.getBox({label: "Treasure", body: CharSheetUiUtil.getTextarea(this._parent, "treasure")})}
				</div>
			</div>
		</div>`.vee.appendTo(wrp);
	}

	_getImage (prop) {
		const img = veT`<img class="ve-charsheet__image ve-hidden" alt="">`;
		const hk = () => {
			const url = (this._parent._state[prop] || "").trim();
			// Only allow web/data images, so a pasted value cannot run script
			const isValid = /^(https?:|data:image\/)/i.test(url);
			img.vee.attr("src", isValid ? url : "").vee.toggle(isValid);
		};
		this._parent._addHookBase(prop, hk);
		hk();
		return img;
	}

	_getImageBox ({label, prop}) {
		const ipt = ComponentUiUtil.getIptStr(this._parent, prop, {html: `<input class="ve-form-control ve-input-xs no-print" placeholder="Image URL">`});
		return CharSheetUiUtil.getBox({
			label,
			body: veT`<div class="ve-flex-col ve-charsheet__image-wrp">${this._getImage(prop)}${ipt}</div>`,
		});
	}

	_getAlliesBox () {
		const iptFaction = ComponentUiUtil.getIptStr(this._parent, "factionName", {html: `<input class="ve-form-control ve-charsheet__ipt-line" aria-label="Organization name">`});
		const iptSymbol = ComponentUiUtil.getIptStr(this._parent, "factionImageUrl", {html: `<input class="ve-form-control ve-input-xs no-print" placeholder="Symbol image URL">`});

		return CharSheetUiUtil.getBox({
			label: "Allies &amp; Organizations",
			body: veT`<div class="ve-flex-col">
				<div class="ve-flex">
					<div class="ve-flex-col ve-w-100">
						<div class="ve-charsheet__attr">${iptFaction}<div class="ve-charsheet__attr-label">Organization Name</div></div>
						${iptSymbol}
					</div>
					<div class="ve-charsheet__faction-symbol">${this._getImage("factionImageUrl")}</div>
				</div>
				${CharSheetUiUtil.getTextarea(this._parent, "allies")}
			</div>`,
		});
	}
}
