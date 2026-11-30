import * as fs from "fs";
import * as path from "path";
import { commands, Memento, window } from "vscode";

/**
 * The theme Fusion of Draw.io (ui=fusion), the new look of Simple. Only
 * builds that ship it open it, such as embed.diagrams.net, the default
 * online URL. The public Draw.io repository, which the extension bundles,
 * leaves it out (Editor.fusionThemeBuild = 'none' in FusionTheme.js), so the
 * bundled Draw.io of the offline mode opens Simple for ui=fusion.
 *
 * VS Code cannot grey out an entry of the dropdown of a setting, so the
 * setting labels fusion as online only (enumItemLabels in package.json),
 * Draw.io: Change Theme marks it as online only and does not apply it in
 * offline mode, and an editor that opens it offline says once that it opens
 * Simple.
 */
export const fusionThemeName = "fusion";

const offlineSetting = "hediet.vscode-drawio.offline";
const noticeHiddenKey = "fusionThemeUnavailableNoticeHidden";

export const fusionUnavailableMessage =
	"The theme Fusion works only with the online version of Draw.io (embed.diagrams.net). " +
	"The bundled Draw.io of Use Offline Mode does not contain Fusion yet and opens Simple instead: " +
	"turn off Use Offline Mode to use Fusion.";

/**
 * True if the Draw.io webapp folder ships Fusion: its scripts are in
 * js/fusion.min.js (SimpleUi.scriptsFile in FusionTheme.js), which builds of
 * the public repository do not have.
 */
export function drawioShipsFusion(webappPath: string): boolean {
	return fs.existsSync(path.join(webappPath, "js", "fusion.min.js"));
}

export class FusionThemeSupport {
	/** Shared by the instances of the Draw.io editors and the inline editors. */
	private static noticeShown = false;

	/**
	 * True if the bundled Draw.io (drawio/src/main/webapp, see getOfflineHtml
	 * in DrawioClientFactory.ts) ships Fusion. Then it is available offline,
	 * without a change here.
	 */
	public readonly bundledDrawioShipsFusion: boolean;

	constructor(private readonly globalState: Memento, extensionPath: string) {
		this.bundledDrawioShipsFusion = drawioShipsFusion(
			path.join(extensionPath, "drawio", "src", "main", "webapp")
		);
	}

	/** True if the theme is Fusion but the editor opens a bundled Draw.io without it. */
	public isUnavailable(theme: string, offline: boolean): boolean {
		return theme.toLowerCase() === fusionThemeName && offline &&
			!this.bundledDrawioShipsFusion;
	}

	/**
	 * Says that Fusion works only online and opens Simple here, once per
	 * session and not after Don't Show Again. always shows it in any case,
	 * as the answer to choosing Fusion in Draw.io: Change Theme.
	 */
	public async showNotice(always = false): Promise<void> {
		if (!always && (FusionThemeSupport.noticeShown ||
			this.globalState.get<boolean>(noticeHiddenKey))) {
			return;
		}
		FusionThemeSupport.noticeShown = true;

		const openSetting = "Open Setting";
		const dontShowAgain = "Don't Show Again";
		const choice = await window.showInformationMessage(
			fusionUnavailableMessage,
			...(always ? [openSetting] : [openSetting, dontShowAgain])
		);
		if (choice === openSetting) {
			await commands.executeCommand("workbench.action.openSettings", offlineSetting);
		} else if (choice === dontShowAgain) {
			await this.globalState.update(noticeHiddenKey, true);
		}
	}
}
