const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");
const { test } = require("node:test");
const ts = require("typescript");
const mobx = require("mobx");

const root = path.resolve(__dirname, "../..");

function loadModule(relativePath, requireModule = require, globals = {}) {
	const filename = path.resolve(root, "src", relativePath);
	const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2020,
			experimentalDecorators: true,
		},
	}).outputText;
	const exports = {};
	vm.runInNewContext(
		source,
		{ exports, require: requireModule, Buffer, console, ...globals },
		{ filename }
	);
	return exports;
}

const parser = loadModule("inline-editor/diagramParser.ts");
const requireXml = (name) =>
	name === "../../inline-editor/diagramParser" ? parser : require(name);
const xml = loadModule("features/xmlView/diagramXml.ts", requireXml);
const sync = require(path.join(root, "media/xml-view/textSync.js"));

// Values made in the module's context have other prototypes
const plain = (value) => JSON.parse(JSON.stringify(value));

const model =
	'<mxGraphModel dx="800" dy="600"><root><mxCell id="0"/><mxCell id="1" parent="0"/>' +
	'<mxCell id="2" value="Hello &amp; welcome" vertex="1" parent="1">' +
	'<mxGeometry x="10" y="20" width="120" height="60" as="geometry"/></mxCell></root></mxGraphModel>';

/** Compresses a page as draw.io does: raw DEFLATE of the URL-encoded XML, in base64. */
function compress(xmlText) {
	return zlib
		.deflateRawSync(Buffer.from(encodeURIComponent(xmlText), "utf8"))
		.toString("base64");
}

const multiLineFile = [
	'<mxfile host="65bd71144e">',
	'    <diagram id="p1" name="Page-1">',
	'        <mxGraphModel dx="800" dy="600">',
	"            <root>",
	'                <mxCell id="0"/>',
	"            </root>",
	"        </mxGraphModel>",
	"    </diagram>",
	"</mxfile>",
].join("\r\n");

// ── File kinds ──

test("the view edits .drawio and .dio files and shows images read-only", () => {
	assert.equal(xml.getXmlViewFileKind("/w/a.drawio"), "drawio");
	assert.equal(xml.getXmlViewFileKind("/w/a.dio"), "drawio");
	assert.equal(xml.getXmlViewFileKind("/w/a.drawio.svg"), "svg");
	assert.equal(xml.getXmlViewFileKind("/w/a.dio.SVG"), "svg");
	assert.equal(xml.getXmlViewFileKind("/w/a.drawio.png"), "png");
});

// ── The XML shown ──

test("an uncompressed file on several lines is shown as it is, with \\n line breaks", () => {
	const shown = plain(xml.toDisplayXml("drawio", multiLineFile));
	assert.equal(shown.text, multiLineFile.replace(/\r\n/g, "\n"));
	assert.equal(shown.decompressed, false);
	assert.equal(shown.formatted, false);
});

test("compressed pages are shown decompressed and indented", () => {
	const file = `<mxfile host="Electron"><diagram id="p1" name="Page-1">${compress(
		model
	)}</diagram></mxfile>`;
	assert.equal(xml.hasCompressedDiagrams(file), true);

	const shown = plain(xml.toDisplayXml("drawio", file));
	assert.equal(shown.decompressed, true);
	assert.equal(xml.hasCompressedDiagrams(shown.text), false);
	assert.match(shown.text, /\n {8}<mxGraphModel dx="800" dy="600">\n/);
	assert.match(shown.text, /value="Hello &amp; welcome"/);
	assert.doesNotMatch(shown.text, /\r/);
});

test("XML on a single line is shown indented, XML that is not well-formed as it is", () => {
	const file = `<mxfile><diagram id="p1" name="Page-1">${model}</diagram></mxfile>`;
	const shown = plain(xml.toDisplayXml("drawio", file));
	assert.equal(shown.formatted, true);
	assert.ok(shown.text.split("\n").length > 5);

	const broken = '<mxfile><diagram id="p1">';
	assert.equal(xml.toDisplayXml("drawio", broken).text, broken);
	assert.equal(xml.toDisplayXml("drawio", "").text, "");
});

test("the XML of a .drawio.svg comes from its content attribute, decompressed", () => {
	const file = `<mxfile><diagram id="p1" name="Page-1">${compress(
		model
	)}</diagram></mxfile>`;
	const content = file
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
	const svg = `<svg host="65bd71144e" xmlns="http://www.w3.org/2000/svg" content="${content}"><g/></svg>`;

	const shown = plain(xml.toDisplayXml("svg", svg));
	assert.equal(shown.error, undefined);
	assert.match(shown.text, /^<mxfile>\n/);
	assert.match(shown.text, /<mxCell id="2" value="Hello &amp; welcome"/);

	const plainSvg = plain(
		xml.toDisplayXml("svg", '<svg xmlns="http://www.w3.org/2000/svg"/>')
	);
	assert.equal(plainSvg.text, "");
	assert.match(plainSvg.error, /no Draw.io diagram/);
});

test("edits get the line breaks of the document", () => {
	assert.equal(xml.toDocumentText("a\nb\n", "\r\n"), "a\r\nb\r\n");
	assert.equal(xml.toDocumentText("a\r\nb\n", "\n"), "a\nb\n");
});

// ── The webview's text sync ──

test("an update replaces only what changed", () => {
	const before = '<a>\n  <b x="1"/>\n  <c/>\n</a>';
	const after = '<a>\n  <b x="22"/>\n  <c/>\n</a>';
	const edit = sync.minimalEdit(before, after);
	assert.deepEqual(edit, { start: 12, end: 13, text: "22" });
	assert.equal(
		before.slice(0, edit.start) + edit.text + before.slice(edit.end),
		after
	);
	assert.equal(sync.minimalEdit(before, before), null);

	// Repeated characters: the result still rebuilds the new text.
	for (const [a, b] of [
		["aaa", "aaaa"],
		["abcabc", "abc"],
		["", "x"],
		["x", ""],
		["<a/>", "<a></a>"],
	]) {
		const e = sync.minimalEdit(a, b);
		assert.equal(a.slice(0, e.start) + e.text + a.slice(e.end), b);
	}
});

test("the cursor stays before a change and moves with the text after it", () => {
	const edit = { start: 10, end: 12, text: "abcd" };
	assert.equal(sync.mapOffset(5, edit), 5);
	assert.equal(sync.mapOffset(10, edit), 10);
	assert.equal(sync.mapOffset(11, edit), 10);
	assert.equal(sync.mapOffset(12, edit), 14);
	assert.equal(sync.mapOffset(30, edit), 32);
	assert.equal(sync.mapOffset(30, null), 30);
});

test("an edit and a change of the document in other places are both kept", () => {
	const base = '<mxfile host="a">\n  <mxCell value="Hello"/>\n</mxfile>';
	const local = base.replace('"Hello"', '"Hello World"');
	const remote = base.replace('host="a"', 'host="a" modified="1"');
	assert.equal(
		sync.mergeEdits(base, local, remote),
		'<mxfile host="a" modified="1">\n  <mxCell value="Hello World"/>\n</mxfile>'
	);
	// The other way round: the document changed after the edit.
	const remoteAfter = base.replace("</mxfile>", "<x/></mxfile>");
	assert.equal(
		sync.mergeEdits(base, local, remoteAfter),
		'<mxfile host="a">\n  <mxCell value="Hello World"/>\n<x/></mxfile>'
	);
	assert.equal(sync.mergeEdits(base, base, remote), remote);
	assert.equal(sync.mergeEdits(base, local, base), local);
	assert.equal(sync.mergeEdits(base, local, local), local);
	// Changes of the same text overlap.
	assert.equal(
		sync.mergeEdits(base, local, base.replace('"Hello"', '"Hi"')),
		null
	);
	assert.equal(sync.mergeEdits("ab", "aXb", "aYb"), null);
});

test("changes of the diagram wait while the user types and never replace unapplied edits", () => {
	const idle = {
		hasFocus: true,
		msSinceInput: 5000,
		pendingEdit: false,
		composing: false,
		localText: "x",
		confirmedText: "x",
	};
	assert.equal(sync.decideUpdate(idle, 1500), "apply");
	assert.equal(
		sync.decideUpdate({ ...idle, msSinceInput: 200 }, 1500),
		"defer"
	);
	assert.equal(
		sync.decideUpdate(
			{ ...idle, hasFocus: false, msSinceInput: 200 },
			1500
		),
		"apply"
	);
	assert.equal(
		sync.decideUpdate(
			{ ...idle, pendingEdit: true, hasFocus: false },
			1500
		),
		"defer"
	);
	assert.equal(
		sync.decideUpdate({ ...idle, composing: true }, 1500),
		"defer"
	);
	assert.equal(
		sync.decideUpdate({ ...idle, localText: "x<" }, 1500),
		"conflict"
	);
});

test("only well-formed XML with an mxfile or mxGraphModel root is applied", () => {
	const parse = (text) =>
		text.includes("<broken") ? "error on line 1 at column 8" : null;
	assert.equal(
		sync.getApplyError("<mxfile><diagram/></mxfile>", parse),
		null
	);
	assert.equal(
		sync.getApplyError(
			'<?xml version="1.0"?>\n<!-- c -->\n<mxGraphModel/>',
			parse
		),
		null
	);
	assert.match(sync.getApplyError("  \n", parse), /empty/);
	assert.match(
		sync.getApplyError("<broken", parse),
		/not well-formed: error on line 1/
	);
	assert.match(sync.getApplyError("<svg/>", parse), /root element/);
});

// ── The view and the document ──

function createHost() {
	const changeListeners = [];
	const posted = [];
	const appliedEdits = [];
	let messageHandler;
	let provider;

	class Range {
		constructor(...args) {
			this.args = args;
		}
	}
	class WorkspaceEdit {
		constructor() {
			this.replacements = [];
		}
		replace(uri, range, text) {
			this.replacements.push({ uri, text });
		}
	}

	class Uri {
		static joinPath(base, ...parts) {
			return { path: [base.path, ...parts].join("/") };
		}
	}
	class TabInputCustom {
		constructor(uri, viewType) {
			this.uri = uri;
			this.viewType = viewType;
		}
	}

	const commandHandlers = new Map();
	const executed = [];
	const configUpdates = [];
	const tabGroups = [];

	const documents = new Map();
	const vscode = {
		Range,
		WorkspaceEdit,
		Uri,
		TabInputCustom,
		EndOfLine: { LF: 1, CRLF: 2 },
		ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
		window: {
			registerWebviewViewProvider: (id, p) => {
				provider = p;
				return { dispose() {} };
			},
			tabGroups: { all: tabGroups },
		},
		commands: {
			registerCommand: (id, handler) => {
				commandHandlers.set(id, handler);
				return { dispose() {} };
			},
			executeCommand: async (...args) => {
				executed.push(args);
			},
		},
		workspace: {
			onDidChangeTextDocument: (listener) => {
				changeListeners.push(listener);
				return { dispose() {} };
			},
			applyEdit: async (edit) => {
				appliedEdits.push(edit);
				for (const r of edit.replacements) {
					setText(documents.get(r.uri.toString()), r.text);
				}
				return true;
			},
			getConfiguration: () => ({
				inspect: () => undefined,
				update: async (key, value, target) => {
					configUpdates.push([key, value, target]);
				},
			}),
			fs: {
				readFile: async (uri) => {
					const content = files.get(uri.toString());
					if (!content) {
						throw new Error("not found");
					}
					return content;
				},
			},
		},
	};
	const files = new Map();

	function setText(doc, text) {
		doc.text = text;
		for (const l of changeListeners) {
			l({ document: doc, contentChanges: [{ text }] });
		}
	}

	const { DiagramXmlView } = loadModule(
		"features/xmlView/DiagramXmlView.ts",
		(name) =>
			name === "vscode"
				? vscode
				: name === "./diagramXml"
				? xml
				: require(name),
		{ setTimeout, clearTimeout }
	);

	// Not deep, as for the DrawioEditor instances of DrawioEditorService
	const active = mobx.observable.box(undefined, { deep: false });
	const last = mobx.observable.box(undefined, { deep: false });
	const openedEditors = mobx.observable.set([], { deep: false });
	const editorService = {
		openedEditors,
		get activeDrawioEditor() {
			return active.get();
		},
		get lastActiveDrawioEditor() {
			return last.get();
		},
	};

	// The Draw.io Inline Editors (drawio-inline-editor.drawioEditor): custom
	// text editors of .drawio files outside of DrawioEditorService.
	const inlineEditors = new Set();
	const inlineListeners = [];
	const inlineDrawioEditors = {
		get all() {
			return [...inlineEditors];
		},
		onDidChange: (listener) => {
			inlineListeners.push(listener);
			return { dispose() {} };
		},
	};
	const fireInlineChange = () => {
		for (const l of inlineListeners) {
			l();
		}
	};

	function addDocument(fileName, text) {
		const uri = Object.assign(Object.create(Uri.prototype), {
			path: "/w/" + fileName,
			scheme: "file",
			toString: () => "file:///w/" + fileName,
		});
		const doc = {
			uri,
			text,
			eol: 2,
			lineCount: 1,
			getText: () => doc.text,
		};
		documents.set(uri.toString(), doc);
		return { uri, doc };
	}

	function addInlineEditor(fileName, text) {
		const { doc } = addDocument(fileName, text);
		const inline = { document: doc, isActive: false };
		inlineEditors.add(inline);
		fireInlineChange();
		return {
			doc,
			setActive: (value) => {
				inline.isActive = value;
				fireInlineChange();
			},
			close: () => {
				inlineEditors.delete(inline);
				fireInlineChange();
			},
		};
	}

	function addEditor(fileName, text) {
		const { uri, doc } = addDocument(fileName, text);
		const editor = {
			uri,
			document: { kind: "text", document: doc },
			drawioClient: { onChange: { sub: () => ({ dispose() {} }) } },
		};
		mobx.runInAction(() => openedEditors.add(editor));
		return { editor, doc };
	}

	/**
	 * A .drawio.png in the binary editor whose Draw.io editor has not
	 * loaded yet: it does not answer getXml.
	 */
	function addPngEditor(fileName, png) {
		const uri = {
			path: "/w/" + fileName,
			scheme: "file",
			toString: () => "file:///w/" + fileName,
		};
		files.set(uri.toString(), png);
		const changeHandlers = [];
		const binaryDocument = { uri, isDirty: false };
		const editor = {
			uri,
			document: { kind: "drawio", document: binaryDocument },
			getXmlCalls: 0,
			drawioClient: {
				onChange: {
					sub: (handler) => {
						changeHandlers.push(handler);
						return {
							dispose: () =>
								changeHandlers.splice(
									changeHandlers.indexOf(handler),
									1
								),
						};
					},
				},
				getXml: () => {
					editor.getXmlCalls++;
					return new Promise(() => {});
				},
			},
		};
		mobx.runInAction(() => openedEditors.add(editor));
		// As draw.io reports an edit of the diagram
		const change = (newXml) => {
			binaryDocument.isDirty = true;
			for (const h of [...changeHandlers]) {
				h({ oldXml: "", newXml });
			}
		};
		return { editor, change };
	}

	function activate(editor) {
		mobx.runInAction(() => {
			active.set(editor);
			if (editor) {
				last.set(editor);
			}
		});
	}

	const view = new DiagramXmlView(
		editorService,
		{ path: "/ext" },
		inlineDrawioEditors
	);
	const visibilityListeners = [];
	const webviewView = {
		visible: false,
		onDidChangeVisibility: (listener) => {
			visibilityListeners.push(listener);
			return { dispose() {} };
		},
		description: undefined,
		webview: {
			cspSource: "vscode-resource:",
			asWebviewUri: (u) => ({ toString: () => "res:" + u.path }),
			onDidReceiveMessage: (handler) => {
				messageHandler = handler;
			},
			postMessage: (msg) => {
				posted.push(msg);
			},
		},
		onDidDispose: () => {},
	};
	provider.resolveWebviewView(webviewView);

	return {
		view,
		posted,
		appliedEdits,
		addEditor,
		addPngEditor,
		addInlineEditor,
		activate,
		setText,
		close: (editor) => mobx.runInAction(() => openedEditors.delete(editor)),
		send: (msg) => messageHandler(msg),
		executed,
		configUpdates,
		runCommand: (id, ...args) => commandHandlers.get(id)(...args),
		setVisible(visible) {
			webviewView.visible = visible;
			for (const l of visibilityListeners) {
				l();
			}
		},
		/** A tab group of the window with tabs of [uri, viewType, isActive]. */
		addTabGroup(viewColumn, isActive, tabs) {
			tabGroups.push({
				viewColumn,
				isActive,
				tabs: tabs.map(([uri, viewType, active]) => ({
					input: new TabInputCustom(uri, viewType),
					isActive: active,
				})),
			});
		},
	};
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("the view shows the active diagram and applies an edit once, without an echo", async () => {
	const host = createHost();
	const { editor, doc } = host.addEditor("a.drawio", multiLineFile);
	host.activate(editor);
	await host.send({ type: "ready" });

	const shown = host.posted.filter((m) => m.type === "show");
	assert.equal(shown.length, 1);
	assert.equal(shown[0].text, multiLineFile.replace(/\r\n/g, "\n"));
	assert.equal(shown[0].readOnly, false);
	assert.deepEqual(plain(shown[0].notes), []);

	host.posted.length = 0;
	const edited = shown[0].text.replace('name="Page-1"', 'name="Renamed"');
	await host.send({
		type: "edit",
		uri: editor.uri.toString(),
		text: edited,
		seq: 1,
	});
	await sleep(250);

	assert.equal(host.appliedEdits.length, 1);
	assert.equal(doc.text, edited.replace(/\n/g, "\r\n"));
	// The document's change event does not send the text back to the view.
	assert.deepEqual(plain(host.posted), [{ type: "applied", seq: 1 }]);

	// Sending the same text again does not edit the document again.
	await host.send({
		type: "edit",
		uri: editor.uri.toString(),
		text: edited,
		seq: 2,
	});
	assert.equal(host.appliedEdits.length, 1);

	// Text that the view would show indented, such as XML pasted on a single
	// line, stays as the user wrote it.
	host.posted.length = 0;
	const singleLine = `<mxfile><diagram id="p1">${model}</diagram></mxfile>`;
	await host.send({
		type: "edit",
		uri: editor.uri.toString(),
		text: singleLine,
		seq: 3,
	});
	await sleep(250);
	assert.equal(doc.text, singleLine);
	assert.deepEqual(plain(host.posted), [{ type: "applied", seq: 3 }]);
});

test("changes of the diagram reach the view, also back to the text of an edit", async () => {
	const host = createHost();
	const { editor, doc } = host.addEditor("a.drawio", multiLineFile);
	host.activate(editor);
	await host.send({ type: "ready" });
	const original = multiLineFile.replace(/\r\n/g, "\n");
	const edited = original.replace('name="Page-1"', 'name="Renamed"');
	await host.send({
		type: "edit",
		uri: editor.uri.toString(),
		text: edited,
		seq: 1,
	});
	await sleep(250);
	host.posted.length = 0;

	// Draw.io writes the diagram after a change in the editor.
	host.setText(doc, multiLineFile.replace('id="0"', 'id="0" new="1"'));
	await sleep(250);
	assert.deepEqual(
		host.posted.map((m) => m.type),
		["show"]
	);
	assert.match(host.posted[0].text, /new="1"/);

	// Undo in Draw.io returns to the text of the view's edit.
	host.setText(doc, edited.replace(/\n/g, "\r\n"));
	await sleep(250);
	assert.equal(host.posted.length, 2);
	assert.equal(host.posted[1].text, edited);
});

test("the view keeps the last diagram while the view has the focus, until it closes", async () => {
	const host = createHost();
	const { editor } = host.addEditor("a.drawio", multiLineFile);
	host.activate(editor);
	await host.send({ type: "ready" });
	host.posted.length = 0;

	host.activate(undefined);
	await sleep(50);
	assert.deepEqual(plain(host.posted), []);

	host.close(editor);
	await sleep(50);
	assert.deepEqual(
		host.posted.map((m) => m.type),
		["empty"]
	);
});

test("the view follows a Draw.io Inline Editor, also one that was active before the view", async () => {
	const host = createHost();
	// sample.drawio is open in the Draw.io Inline Editor before the view shows.
	const inline = host.addInlineEditor("sample.drawio", multiLineFile);
	inline.setActive(true);
	await host.send({ type: "ready" });

	const shown = host.posted.filter((m) => m.type === "show");
	assert.deepEqual(
		host.posted.map((m) => m.type),
		["show"]
	);
	assert.equal(shown[0].name, "sample.drawio");
	assert.equal(shown[0].text, multiLineFile.replace(/\r\n/g, "\n"));
	assert.equal(shown[0].readOnly, false);

	// An edit in the view goes to the document, which the inline editor loads.
	host.posted.length = 0;
	const edited = shown[0].text.replace('name="Page-1"', 'name="Renamed"');
	await host.send({
		type: "edit",
		uri: inline.doc.uri.toString(),
		text: edited,
		seq: 1,
	});
	await sleep(250);
	assert.equal(inline.doc.text, edited.replace(/\n/g, "\r\n"));
	assert.deepEqual(plain(host.posted), [{ type: "applied", seq: 1 }]);

	// The inline editor writes a change of the diagram to the document.
	host.posted.length = 0;
	host.setText(inline.doc, multiLineFile.replace('id="0"', 'id="0" new="1"'));
	await sleep(250);
	assert.deepEqual(
		host.posted.map((m) => m.type),
		["show"]
	);
	assert.match(host.posted[0].text, /new="1"/);

	// Focusing the view leaves no editor active: the view keeps the diagram.
	host.posted.length = 0;
	inline.setActive(false);
	await sleep(50);
	assert.deepEqual(plain(host.posted), []);

	// Another Draw.io editor becomes active, then the inline editor again.
	const { editor } = host.addEditor(
		"other.drawio",
		multiLineFile.replace("Page-1", "Page-B")
	);
	host.activate(editor);
	await sleep(50);
	assert.equal(host.posted.at(-1).name, "other.drawio");
	host.activate(undefined);
	inline.setActive(true);
	await sleep(50);
	assert.equal(host.posted.at(-1).name, "sample.drawio");

	// While the view has the focus, the last editor stays, until it closes.
	inline.setActive(false);
	await sleep(50);
	assert.equal(host.posted.at(-1).name, "sample.drawio");
	inline.close();
	await sleep(50);
	assert.equal(host.posted.at(-1).type, "empty");
});

test("the XML of a .drawio.svg is read-only and edits of it are refused", async () => {
	const host = createHost();
	const content = `<mxfile><diagram id="p1">${model}</diagram></mxfile>`
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
	const { editor, doc } = host.addEditor(
		"b.drawio.svg",
		`<svg xmlns="http://www.w3.org/2000/svg" content="${content}"/>`
	);
	host.activate(editor);
	await host.send({ type: "ready" });

	const shown = host.posted.find((m) => m.type === "show");
	assert.equal(shown.readOnly, true);
	assert.match(shown.notes[0], /Read-only/);

	const before = doc.text;
	await host.send({
		type: "edit",
		uri: editor.uri.toString(),
		text: "<mxfile/>",
		seq: 1,
	});
	assert.equal(host.appliedEdits.length, 0);
	assert.equal(doc.text, before);
	assert.equal(host.posted.at(-1).type, "applyFailed");
});

/** A PNG with the diagram in a tEXt chunk "mxfile", as draw.io writes it (CRCs not checked). */
function pngWithDiagram(xmlText) {
	const chunk = (type, data) => {
		const length = Buffer.alloc(4);
		length.writeUInt32BE(data.length);
		return Buffer.concat([
			length,
			Buffer.from(type, "latin1"),
			data,
			Buffer.alloc(4),
		]);
	};
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk(
			"tEXt",
			Buffer.from("mxfile\0" + encodeURIComponent(xmlText), "latin1")
		),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

test("the XML of a .drawio.png comes from the file, then from the changes in draw.io, read-only", async () => {
	const host = createHost();
	const { editor, change } = host.addPngEditor(
		"c.drawio.png",
		pngWithDiagram(
			`<mxfile><diagram id="p1">${compress(model)}</diagram></mxfile>`
		)
	);
	host.activate(editor);
	await host.send({ type: "ready" });
	await sleep(20);

	let shown = host.posted.filter((m) => m.type === "show").at(-1);
	assert.ok(shown, "shows the XML without waiting for the Draw.io editor");
	assert.match(shown.text, /value="Hello &amp; welcome"/);
	assert.equal(shown.readOnly, true);
	assert.match(shown.notes[0], /Read-only: the XML of a \.drawio\.png file/);

	change(
		`<mxfile><diagram id="p1">${model.replace(
			"Hello &amp; welcome",
			"Changed"
		)}</diagram></mxfile>`
	);
	await sleep(150);
	shown = host.posted.filter((m) => m.type === "show").at(-1);
	assert.match(shown.text, /value="Changed"/);
	// Asking draw.io for its XML before it loaded the file would cache an
	// empty diagram in the client.
	assert.equal(editor.getXmlCalls, 0);
});

test("the view is off by default and comes with commands to show and hide it", () => {
	const pkg = JSON.parse(
		fs.readFileSync(path.join(root, "package.json"), "utf8")
	);
	const settings = Object.assign(
		{},
		...pkg.contributes.configuration.map((c) => c.properties)
	);
	assert.equal(settings["hediet.vscode-drawio.xmlView"].default, false);

	const container = pkg.contributes.viewsContainers.panel.find(
		(c) => c.id === "hediet-vscode-drawio-xml"
	);
	assert.ok(container);
	const [view] = pkg.contributes.views["hediet-vscode-drawio-xml"];
	assert.equal(view.id, "hediet.vscode-drawio.xmlView");
	assert.equal(view.type, "webview");
	assert.equal(view.when, "config.hediet.vscode-drawio.xmlView");

	const commands = pkg.contributes.commands.map((c) => c.command);
	assert.ok(commands.includes("hediet.vscode-drawio.showXmlView"));
	assert.ok(commands.includes("hediet.vscode-drawio.hideXmlView"));
	assert.ok(pkg.files.includes("media/**/*"));
});

/** The regular expression of `key =~ /…/` in a when clause of package.json. */
function whenRegExp(when, key) {
	const m = new RegExp(key.replace(/\./g, "\\.") + " =~ /(.*?)/(\\w*)").exec(
		when
	);
	assert.ok(m, `${key} in ${when}`);
	return new RegExp(m[1], m[2]);
}

test("the title bar of a Draw.io editor has the button to show or to hide the view", () => {
	const host = createHost();
	const context = () =>
		host.executed
			.filter(
				(c) =>
					c[0] === "setContext" &&
					c[1] === "hediet.vscode-drawio.xmlViewVisible"
			)
			.map((c) => c[2]);
	assert.deepEqual(context(), [false]);
	host.setVisible(true);
	host.setVisible(false);
	assert.deepEqual(context(), [false, true, false]);

	const { menus, customEditors } = require("../../package.json").contributes;
	const [show, hide] = menus["editor/title"];
	assert.equal(show.command, "hediet.vscode-drawio.showXmlView");
	assert.match(show.when, /^!hediet\.vscode-drawio\.xmlViewVisible && /);
	assert.equal(hide.command, "hediet.vscode-drawio.hideXmlView");
	assert.match(hide.when, /^hediet\.vscode-drawio\.xmlViewVisible && /);
	for (const item of [show, hide]) {
		const editors = whenRegExp(item.when, "activeCustomEditorId");
		for (const { viewType } of customEditors) {
			assert.equal(
				editors.test(viewType),
				viewType !== "drawio-inline-editor.markdownEditor",
				viewType
			);
		}
	}

	const [tabMenu] = menus["editor/title/context"];
	assert.equal(tabMenu.command, "hediet.vscode-drawio.showXmlView");
	const files = whenRegExp(tabMenu.when, "resourceFilename");
	for (const name of [
		"a.drawio",
		"a.dio",
		"a.drawio.svg",
		"a.dio.png",
		"A.DRAWIO",
	]) {
		assert.ok(files.test(name), name);
	}
	for (const name of ["a.svg", "a.png", "a.md", "drawio.txt"]) {
		assert.ok(!files.test(name), name);
	}
});

test("the button or the menu of a tab shows the view with the diagram of that tab", async () => {
	const host = createHost();
	const { editor: a } = host.addEditor("a.drawio", multiLineFile);
	const b = host.addInlineEditor("b.drawio", multiLineFile);
	host.addTabGroup(1, true, [
		[a.uri, "hediet.vscode-drawio-text", true],
		[b.doc.uri, "drawio-inline-editor.drawioEditor", false],
	]);
	host.activate(a);
	const calls = () =>
		host.executed
			.filter((c) => c[0] !== "setContext")
			.map((c) =>
				c.map((arg) => (arg instanceof Object ? arg.toString() : arg))
			);

	// The menu of the tab of b.drawio, which is not the active one
	host.executed.length = 0;
	await host.runCommand("hediet.vscode-drawio.showXmlView", b.doc.uri, {
		groupId: 1,
	});
	assert.deepEqual(calls(), [
		[
			"vscode.openWith",
			"file:///w/b.drawio",
			"drawio-inline-editor.drawioEditor",
			1,
		],
		["hediet.vscode-drawio.xmlView.focus"],
	]);
	// Without the setting switched on by hand
	assert.deepEqual(host.configUpdates, [
		["hediet.vscode-drawio.xmlView", true, 1],
	]);

	// The button of the active editor, and the command without a file
	host.executed.length = 0;
	await host.runCommand("hediet.vscode-drawio.showXmlView", a.uri);
	await host.runCommand("hediet.vscode-drawio.showXmlView");
	assert.deepEqual(calls(), [
		["hediet.vscode-drawio.xmlView.focus"],
		["hediet.vscode-drawio.xmlView.focus"],
	]);

	await host.runCommand("hediet.vscode-drawio.hideXmlView");
	assert.deepEqual(host.configUpdates.at(-1), [
		"hediet.vscode-drawio.xmlView",
		false,
		1,
	]);
});
