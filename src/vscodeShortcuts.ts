/**
 * Keyboard chords draw.io should hand back to VS Code instead of handling
 * itself. Used two ways that must stay in sync:
 *
 *  - Offline: injected into the local-server HTML (inline-editor/localServer.ts)
 *    and webview-content.html as a capture-phase keydown listener that posts
 *    `{type:'vscodeShortcut', command}` to the host.
 *  - Online (cross-origin iframe, where we cannot inject): passed to draw.io via
 *    the embed `configure` config as `passThroughKeys`. draw.io's own
 *    `installPassThroughKeys` intercepts the chord and posts
 *    `{event:'shortcut', command}` back to the host.
 *
 * `command` is the VS Code command to run; `null` means "suppress in draw.io but
 * don't forward" (e.g. a chord we just want to swallow).
 */
export interface PassThroughKey {
	key: string;
	ctrl: boolean;
	shift: boolean;
	alt: boolean;
	command: string | null;
}

/**
 * The chords of every Draw.io frame. Ctrl+Tab and Ctrl+Shift+Tab are not
 * among them: where VS Code gets the keys of the frame (the offline Draw.io
 * editor), they reach VS Code, which runs the user's keybindings for them.
 */
export const VSCODE_PASSTHROUGH_KEYS: PassThroughKey[] = [
	{ key: "P", ctrl: true, shift: true, alt: false, command: "workbench.action.showCommands" },
	{ key: "p", ctrl: true, shift: false, alt: false, command: "workbench.action.quickOpen" },
	{ key: "S", ctrl: false, shift: true, alt: true, command: null },
	{ key: "s", ctrl: true, shift: false, alt: false, command: "workbench.action.files.save" },
	{ key: "S", ctrl: true, shift: true, alt: false, command: "workbench.action.files.saveAs" },
	{ key: "F1", ctrl: false, shift: false, alt: false, command: "workbench.action.showCommands" },
];

/** The setting hediet.vscode-drawio.ctrlTabCommands. */
export interface CtrlTabCommands {
	"ctrl+tab"?: string;
	"ctrl+shift+tab"?: string;
}

/** VS Code's default commands of Ctrl+Tab and Ctrl+Shift+Tab. */
export const DEFAULT_CTRL_TAB_COMMANDS: Required<CtrlTabCommands> = {
	"ctrl+tab": "workbench.action.quickOpenPreviousRecentlyUsedEditorInGroup",
	"ctrl+shift+tab": "workbench.action.quickOpenLeastRecentlyUsedEditorInGroup",
};

/**
 * The chords of a frame whose keys VS Code does not see (online, and the
 * editors in Markdown): also Ctrl+Tab and Ctrl+Shift+Tab, with the commands of the
 * setting, as the extension cannot look up the user's keybindings. An empty
 * command leaves the chord to Draw.io.
 */
export function getFramePassThroughKeys(
	ctrlTabCommands?: CtrlTabCommands
): PassThroughKey[] {
	const command = (chord: keyof CtrlTabCommands): string => {
		const value = ctrlTabCommands?.[chord];
		return typeof value === "string" ? value.trim() : DEFAULT_CTRL_TAB_COMMANDS[chord];
	};
	const tabKeys: PassThroughKey[] = [
		{ key: "Tab", ctrl: true, shift: false, alt: false, command: command("ctrl+tab") },
		{ key: "Tab", ctrl: true, shift: true, alt: false, command: command("ctrl+shift+tab") },
	];
	return [...VSCODE_PASSTHROUGH_KEYS, ...tabKeys.filter((k) => k.command)];
}

/**
 * The commands of these chords: the only commands a Draw.io frame with them
 * may ask the extension to run. The frames show diagram content and, online,
 * pages from the web, so nothing else is executed.
 */
export function getPassThroughCommands(keys: PassThroughKey[]): Set<string> {
	return new Set(
		keys.map((k) => k.command).filter((c): c is string => !!c)
	);
}

/**
 * Whether a link clicked in a diagram may be opened with the operating
 * system: web and mail links only, never file or app protocol links.
 */
export function isExternalLink(href: string): boolean {
	return /^(https?:|mailto:)/i.test(href.trim());
}
