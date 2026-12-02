import { Disposable } from "@hediet/std/disposable";
import { autorun } from "mobx";
import {
	commands,
	ConfigurationTarget,
	EndOfLine,
	Range,
	TabInputCustom,
	TextDocument,
	Uri,
	Webview,
	WebviewView,
	WebviewViewProvider,
	window,
	workspace,
	WorkspaceEdit,
} from "vscode";
import { DrawioEditor, DrawioEditorService } from "../../DrawioEditorService";
import type {
	InlineDrawioEditor,
	InlineDrawioEditors,
} from "../../inline-editor/inlineDrawioEditors";
import { basename } from "path";
import {
	getDiagramXmlFromPng,
	getXmlViewFileKind,
	normalizeLineBreaks,
	toDisplayXml,
	toDocumentText,
	XmlViewFileKind,
} from "./diagramXml";

export const xmlViewId = "hediet.vscode-drawio.xmlView";
const xmlViewSetting = "hediet.vscode-drawio.xmlView";
/** The context key of the buttons in the title bar of a Draw.io editor. */
export const xmlViewVisibleContext = "hediet.vscode-drawio.xmlViewVisible";
const readOnlySchemes = new Set(["git", "conflictResolution"]);

/** Messages to the webview of the view. */
export type XmlViewMessage =
	| {
			type: "show";
			uri: string;
			name: string;
			text: string;
			readOnly: boolean;
			notes: string[];
	  }
	| { type: "empty"; message: string }
	| { type: "applied"; seq: number }
	| { type: "applyFailed"; seq: number; message: string };

/** The text document of a Draw.io Inline Editor, which the view follows as a Draw.io editor. */
interface InlineTarget {
	readonly uri: Uri;
	readonly document: {
		readonly kind: "text";
		readonly document: TextDocument;
	};
	readonly inline: InlineDrawioEditor;
}

/** The editor whose diagram the view shows. */
type XmlViewTarget = DrawioEditor | InlineTarget;

function isInline(target: XmlViewTarget): target is InlineTarget {
	return "inline" in target;
}

/** Messages from the webview of the view. */
type XmlViewRequest =
	| { type: "ready" }
	| { type: "edit"; uri: string; text: string; seq: number };

/**
 * The view "Draw.io XML": it shows the XML of the active Draw.io editor and
 * writes edits of .drawio files to the text document of that editor, which
 * DrawioEditorProviderText merges into the diagram. It is a view and not an
 * editor, so focusing it does not add entries to the navigation history.
 */
export class DiagramXmlView implements WebviewViewProvider {
	public readonly dispose = Disposable.fn();

	private view: WebviewView | undefined;
	/** Whether the script of the webview listens for messages. */
	private isViewReady = false;
	private target: XmlViewTarget | undefined;
	/** The editor that was active last; the view keeps it while it is open. */
	private lastActive: XmlViewTarget | undefined;
	private readonly inlineTargets = new WeakMap<
		InlineDrawioEditor,
		InlineTarget
	>();
	private readonly targetDisposables: { dispose(): void }[] = [];
	/** What the webview shows of the target, with `\n` line breaks. */
	private shownText: string | undefined;
	/** The document text of the last edit this view wrote. */
	private lastWrittenText: string | undefined;
	/** The XML that the Draw.io editor of the target .drawio.png reported last. */
	private pngXml: string | undefined;
	private updateTimer: NodeJS.Timeout | undefined;
	private showVersion = 0;

	constructor(
		private readonly editorService: DrawioEditorService,
		private readonly extensionUri: Uri,
		private readonly inlineEditors: Pick<
			InlineDrawioEditors,
			"all" | "onDidChange"
		>
	) {
		this.dispose.track(
			window.registerWebviewViewProvider(xmlViewId, this, {
				// Keeps the text, the cursor and the undo history of the
				// view while another view of the panel is shown.
				webviewOptions: { retainContextWhenHidden: true },
			})
		);

		this.dispose.track({
			dispose: autorun(() => this.updateTarget(), {
				name: "Follow the Draw.io editor in the XML view",
			}),
		});
		// The Draw.io Inline Editors are not editors of DrawioEditorService.
		this.dispose.track(
			this.inlineEditors.onDidChange(() => this.updateTarget())
		);

		this.dispose.track(
			workspace.onDidChangeTextDocument((e) => {
				const target = this.target;
				if (
					target &&
					target.document.kind === "text" &&
					e.document === target.document.document &&
					e.contentChanges.length > 0
				) {
					this.scheduleUpdate();
				}
			})
		);

		this.dispose.track([
			// Also run by the button in the title bar of a Draw.io editor, the
			// menu of its tab and the Extras menu of Draw.io, with the file.
			commands.registerCommand(
				"hediet.vscode-drawio.showXmlView",
				async (uri?: unknown) => {
					if (uri instanceof Uri) {
						// The view follows the active editor
						await revealDiagramTab(uri);
					}
					await setXmlViewEnabled(true);
					await focusXmlView();
				}
			),
			commands.registerCommand("hediet.vscode-drawio.hideXmlView", () =>
				setXmlViewEnabled(false)
			),
		]);

		this.dispose.track({
			dispose: () => {
				this.clearTarget();
			},
		});
	}

	public resolveWebviewView(webviewView: WebviewView): void {
		this.view = webviewView;
		this.isViewReady = false;
		const mediaRoot = Uri.joinPath(this.extensionUri, "media", "xml-view");
		webviewView.webview.options = {
			enableScripts: true,
			localResourceRoots: [mediaRoot],
		};
		webviewView.webview.html = getHtml(webviewView.webview, mediaRoot);
		webviewView.webview.onDidReceiveMessage((msg: XmlViewRequest) =>
			this.handleRequest(msg)
		);
		setVisibleContext(webviewView.visible);
		webviewView.onDidChangeVisibility(() => {
			if (this.view === webviewView) {
				setVisibleContext(webviewView.visible);
			}
		});
		webviewView.onDidDispose(() => {
			if (this.view === webviewView) {
				this.view = undefined;
				this.isViewReady = false;
				this.shownText = undefined;
				setVisibleContext(false);
			}
		});
	}

	private updateTarget(): void {
		const activeInline = this.inlineEditors.all.find((e) => e.isActive);
		const active: XmlViewTarget | undefined =
			this.editorService.activeDrawioEditor ??
			(activeInline && this.getInlineTarget(activeInline));
		if (active) {
			this.lastActive = active;
		} else if (this.lastActive && !this.isOpen(this.lastActive)) {
			this.lastActive = undefined;
		}
		// Focusing the view or a text editor leaves no Draw.io editor active;
		// the view keeps the last one while it is open.
		this.setTarget(active ?? this.lastActive);
	}

	private getInlineTarget(inline: InlineDrawioEditor): InlineTarget {
		let target = this.inlineTargets.get(inline);
		if (!target) {
			target = {
				uri: inline.document.uri,
				document: { kind: "text", document: inline.document },
				inline,
			};
			this.inlineTargets.set(inline, target);
		}
		return target;
	}

	private isOpen(target: XmlViewTarget): boolean {
		return isInline(target)
			? this.inlineEditors.all.includes(target.inline)
			: this.editorService.openedEditors.has(target);
	}

	/** The open editor of a file, a Draw.io editor or a Draw.io Inline Editor. */
	private findOpenTarget(uri: string): XmlViewTarget | undefined {
		const editor = [...this.editorService.openedEditors].find(
			(e) => e.uri.toString() === uri
		);
		if (editor) {
			return editor;
		}
		const inline = this.inlineEditors.all.find(
			(e) => e.document.uri.toString() === uri
		);
		return inline && this.getInlineTarget(inline);
	}

	private setTarget(editor: XmlViewTarget | undefined): void {
		if (editor === this.target) {
			return;
		}
		this.clearTarget();
		this.target = editor;
		this.lastWrittenText = undefined;
		this.shownText = undefined;
		this.pngXml = undefined;

		if (editor && !isInline(editor) && editor.document.kind === "drawio") {
			// The PNG is binary: its XML comes from the file and, once the
			// diagram changed, from the Draw.io editor.
			this.targetDisposables.push(
				editor.drawioClient.onChange.sub(({ newXml }) => {
					this.pngXml = newXml;
					this.scheduleUpdate();
				})
			);
		}
		this.sendTarget();
	}

	private clearTarget(): void {
		for (const d of this.targetDisposables.splice(0)) {
			d.dispose();
		}
		if (this.updateTimer) {
			clearTimeout(this.updateTimer);
			this.updateTimer = undefined;
		}
		this.target = undefined;
	}

	private scheduleUpdate(): void {
		// Coalesces the changes of fast typing in a text editor of the file.
		if (this.updateTimer) {
			clearTimeout(this.updateTimer);
		}
		this.updateTimer = setTimeout(() => {
			this.updateTimer = undefined;
			this.sendTarget();
		}, 100);
	}

	private async sendTarget(): Promise<void> {
		const version = ++this.showVersion;
		const editor = this.target;
		const view = this.view;
		if (!view || !this.isViewReady) {
			return;
		}
		if (!editor) {
			this.shownText = undefined;
			view.description = undefined;
			this.post({
				type: "empty",
				message: "Open a Draw.io diagram to see its XML here.",
			});
			return;
		}

		const kind = getXmlViewFileKind(editor.uri.path);
		const name = basename(editor.uri.path);
		view.description = name;

		let source: string;
		if (editor.document.kind === "text") {
			source = editor.document.document.getText();
			if (this.lastWrittenText !== undefined) {
				if (
					source === this.lastWrittenText &&
					this.shownText !== undefined
				) {
					// The document has the text of the view's own edit,
					// which the view shows already as the user typed it.
					return;
				}
				this.lastWrittenText = undefined;
			}
		} else {
			// Not drawioClient.getXml(): asked before the Draw.io editor
			// loaded the file, it would keep an empty diagram as its XML.
			let xml =
				editor.document.document.isDirty && this.pngXml !== undefined
					? this.pngXml
					: undefined;
			if (xml === undefined) {
				let content: Uint8Array | undefined;
				try {
					content = await workspace.fs.readFile(editor.uri);
				} catch {
					content = undefined;
				}
				if (version !== this.showVersion) {
					return;
				}
				xml = content && getDiagramXmlFromPng(content);
			}
			if (xml === undefined) {
				this.shownText = undefined;
				this.post({
					type: "empty",
					message: `${name} contains no Draw.io diagram yet.`,
				});
				return;
			}
			source = xml;
		}

		const display = toDisplayXml(kind, source);
		if (display.text === this.shownText && this.shownText !== undefined) {
			return;
		}
		this.shownText = display.text;
		this.post({
			type: "show",
			uri: editor.uri.toString(),
			name,
			text: display.text,
			readOnly: isReadOnly(editor, kind),
			notes: getNotes(editor, kind, display),
		});
	}

	private async handleRequest(msg: XmlViewRequest): Promise<void> {
		if (msg.type === "ready") {
			this.isViewReady = true;
			this.shownText = undefined;
			await this.sendTarget();
			return;
		}
		if (msg.type !== "edit") {
			return;
		}
		const editor = this.findOpenTarget(msg.uri);
		if (
			!editor ||
			editor.document.kind !== "text" ||
			isReadOnly(editor, getXmlViewFileKind(editor.uri.path))
		) {
			this.post({
				type: "applyFailed",
				seq: msg.seq,
				message: "The diagram is closed or read-only.",
			});
			return;
		}

		const document = editor.document.document;
		const text = toDocumentText(msg.text, getEol(document));
		if (editor === this.target) {
			this.shownText = normalizeLineBreaks(msg.text);
			this.lastWrittenText = text;
		}
		if (text === document.getText()) {
			this.post({ type: "applied", seq: msg.seq });
			return;
		}

		const edit = new WorkspaceEdit();
		edit.replace(
			document.uri,
			new Range(0, 0, document.lineCount, 0),
			text
		);
		// DrawioEditorProviderText sees the change of the document and merges
		// it into the diagram, as for an edit in a text editor of the file; the
		// Draw.io Inline Editor loads the diagram again.
		const applied = await workspace.applyEdit(edit);
		if (applied) {
			this.post({ type: "applied", seq: msg.seq });
		} else {
			if (editor === this.target) {
				this.lastWrittenText = undefined;
				this.shownText = undefined;
			}
			this.post({
				type: "applyFailed",
				seq: msg.seq,
				message: "VS Code did not apply the edit to the document.",
			});
			this.scheduleUpdate();
		}
	}

	private post(msg: XmlViewMessage): void {
		this.view?.webview.postMessage(msg);
	}
}

function isReadOnly(editor: XmlViewTarget, kind: XmlViewFileKind): boolean {
	return kind !== "drawio" || readOnlySchemes.has(editor.uri.scheme);
}

function getNotes(
	editor: XmlViewTarget,
	kind: XmlViewFileKind,
	display: ReturnType<typeof toDisplayXml>
): string[] {
	const notes: string[] = [];
	if (display.error) {
		notes.push(display.error);
	}
	if (kind === "svg") {
		notes.push(
			"Read-only: the XML of a .drawio.svg file is embedded in the image. Edit the diagram in the Draw.io editor."
		);
	} else if (kind === "png") {
		notes.push(
			"Read-only: the XML of a .drawio.png file is embedded in the image. Edit the diagram in the Draw.io editor."
		);
	} else if (readOnlySchemes.has(editor.uri.scheme)) {
		notes.push("Read-only: this is an older version of the file.");
	} else if (display.decompressed) {
		notes.push(
			"The file stores its pages compressed; they are shown decompressed. An edit here saves them uncompressed, as the Draw.io editor does when it changes the diagram."
		);
	} else if (display.formatted) {
		notes.push(
			"The XML is shown indented. An edit here saves it as it is shown."
		);
	}
	return notes;
}

function getEol(document: TextDocument): "\n" | "\r\n" {
	return document.eol === EndOfLine.CRLF ? "\r\n" : "\n";
}

async function setXmlViewEnabled(value: boolean): Promise<void> {
	const config = workspace.getConfiguration();
	const inspect = config.inspect<boolean>(xmlViewSetting);
	const target =
		inspect?.workspaceFolderValue !== undefined
			? ConfigurationTarget.WorkspaceFolder
			: inspect?.workspaceValue !== undefined
			? ConfigurationTarget.Workspace
			: ConfigurationTarget.Global;
	await config.update(xmlViewSetting, value, target);
}

function setVisibleContext(visible: boolean): void {
	void commands.executeCommand("setContext", xmlViewVisibleContext, visible);
}

/** Activates the tab of a diagram, for example one whose menu was opened. */
async function revealDiagramTab(uri: Uri): Promise<void> {
	for (const group of window.tabGroups.all) {
		for (const tab of group.tabs) {
			if (
				tab.input instanceof TabInputCustom &&
				tab.input.uri.toString() === uri.toString()
			) {
				if (!(group.isActive && tab.isActive)) {
					await commands.executeCommand(
						"vscode.openWith",
						uri,
						tab.input.viewType,
						group.viewColumn
					);
				}
				return;
			}
		}
	}
}

async function focusXmlView(): Promise<void> {
	// The view appears through its `when` clause, which follows the setting
	// a moment after it changed.
	for (let attempt = 0; attempt < 10; attempt++) {
		try {
			await commands.executeCommand(`${xmlViewId}.focus`);
			return;
		} catch {
			await new Promise((r) => setTimeout(r, 100));
		}
	}
}

function getHtml(webview: Webview, mediaRoot: Uri): string {
	const nonce = getNonce();
	const script = (name: string) =>
		webview.asWebviewUri(Uri.joinPath(mediaRoot, name)).toString();
	const style = webview
		.asWebviewUri(Uri.joinPath(mediaRoot, "xmlView.css"))
		.toString();
	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${
		webview.cspSource
	}; script-src 'nonce-${nonce}';">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<link rel="stylesheet" href="${style}">
	<title>Draw.io XML</title>
</head>
<body>
	<div id="header">
		<span id="status" role="status" aria-live="polite"></span>
		<button id="discard" hidden>Show Current XML</button>
	</div>
	<div id="notes"></div>
	<div id="empty" hidden></div>
	<textarea id="xml" spellcheck="false" wrap="off" autocomplete="off" autocapitalize="off" aria-label="Diagram XML" hidden></textarea>
	<script nonce="${nonce}" src="${script("textSync.js")}"></script>
	<script nonce="${nonce}" src="${script("xmlView.js")}"></script>
</body>
</html>`;
}

function getNonce(): string {
	const chars =
		"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
	let result = "";
	for (let i = 0; i < 32; i++) {
		result += chars.charAt(Math.floor(Math.random() * chars.length));
	}
	return result;
}
