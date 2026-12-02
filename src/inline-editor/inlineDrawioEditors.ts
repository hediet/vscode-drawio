import {
	Disposable,
	Event,
	EventEmitter,
	TextDocument,
	WebviewPanel,
} from "vscode";

/** A Draw.io Inline Editor (drawio-inline-editor.drawioEditor) of a .drawio or .dio file. */
export interface InlineDrawioEditor {
	readonly document: TextDocument;
	/** Whether it is the active editor. */
	readonly isActive: boolean;
}

/**
 * The open Draw.io Inline Editors. They are not editors of DrawioEditorService,
 * so the view "Draw.io XML" learns about them here.
 */
export class InlineDrawioEditors {
	private readonly editors = new Set<InlineDrawioEditor>();
	private readonly onDidChangeEmitter = new EventEmitter<void>();
	/** Fires when an editor opens or closes, or becomes active or inactive. */
	public readonly onDidChange: Event<void> = this.onDidChangeEmitter.event;

	public get all(): readonly InlineDrawioEditor[] {
		return [...this.editors];
	}

	public register(document: TextDocument, panel: WebviewPanel): Disposable {
		let active = panel.active;
		const editor: InlineDrawioEditor = {
			document,
			get isActive() {
				return active;
			},
		};
		this.editors.add(editor);
		const viewState = panel.onDidChangeViewState(() => {
			active = panel.active;
			this.onDidChangeEmitter.fire();
		});
		const disposable = new Disposable(() => {
			viewState.dispose();
			if (this.editors.delete(editor)) {
				this.onDidChangeEmitter.fire();
			}
		});
		panel.onDidDispose(() => disposable.dispose());
		this.onDidChangeEmitter.fire();
		return disposable;
	}
}

export const inlineDrawioEditors = new InlineDrawioEditors();
