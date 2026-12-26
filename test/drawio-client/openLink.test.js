const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

class FileSystemError extends Error {
	constructor(code) {
		super(code);
		this.code = code;
	}
}

class Uri {
	constructor(scheme, path, query = "") {
		Object.assign(this, { scheme, path, query });
	}
	with({ scheme, path, query }) {
		return new Uri(
			scheme ?? this.scheme,
			path ?? this.path,
			query ?? this.query
		);
	}
	static joinPath(uri, ...segments) {
		return uri.with({ path: path.posix.join(uri.path, ...segments) });
	}
	static parse(value) {
		return value;
	}
}

const FileType = { Unknown: 0, File: 1, Directory: 2, SymbolicLink: 64 };
const files = {
	"/ws/my file.md": FileType.File,
	"/ws/docs/paper.txt": FileType.File,
	"/ws/docs/100%.txt": FileType.File,
	"/ws/docs/Makefile": FileType.File,
	"/ws/docs/sub": FileType.Directory,
	"/ws/docs/sub/run.sh": FileType.File | FileType.SymbolicLink,
	"/ws/docs/dangling": FileType.Unknown | FileType.SymbolicLink,
};

// Opens the link in a diagram at /ws/docs/a.drawio and returns the calls to VS Code
async function openLink(
	href,
	{ diagramUri = new Uri("file", "/ws/docs/a.drawio"), error } = {}
) {
	const calls = [];
	const vscode = {
		Uri,
		FileType,
		FileSystemError,
		Range: class {
			constructor(...position) {
				this.position = position;
			}
		},
		env: {
			openExternal: async (uri) => {
				if (error) {
					throw error;
				}
				calls.push(["openExternal", uri]);
			},
		},
		commands: {
			executeCommand: async (command, uri, options) => {
				assert.equal(uri.scheme, "file");
				assert.equal(uri.query, "");
				calls.push([
					command,
					uri.path,
					...(options.selection ? options.selection.position : []),
				]);
			},
		},
		window: {
			showErrorMessage: async (message) => {
				calls.push(["error", message]);
			},
		},
		workspace: {
			asRelativePath: (uri) => uri.path.replace("/ws/", ""),
			fs: {
				stat: async (uri) => {
					if (uri.scheme !== "file") {
						throw new FileSystemError("Unavailable");
					}
					if (!(uri.path in files)) {
						throw new FileSystemError("FileNotFound");
					}
					return { type: files[uri.path] };
				},
			},
		},
	};
	const filename = path.resolve(
		__dirname,
		"../../src/DrawioClient/openLink.ts"
	);
	const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2020,
		},
	}).outputText;
	const exports = {};
	vm.runInNewContext(
		source,
		{ exports, require: () => vscode, Error },
		{ filename }
	);
	await exports.openLink(href, diagramUri);

	return calls;
}

test("relative links open the file next to the diagram in VS Code", async () => {
	assert.deepEqual(await openLink("./paper.txt"), [
		["vscode.open", "/ws/docs/paper.txt"],
	]);
	assert.deepEqual(await openLink("sub/run.sh"), [
		["vscode.open", "/ws/docs/sub/run.sh"],
	]);
	assert.deepEqual(await openLink("../my%20file.md#intro"), [
		["vscode.open", "/ws/my file.md"],
	]);
	assert.deepEqual(await openLink("./100%.txt"), [
		["vscode.open", "/ws/docs/100%.txt"],
	]);
});

test("a line and column after a relative link are one-based", async () => {
	assert.deepEqual(await openLink("./sub/run.sh:6"), [
		["vscode.open", "/ws/docs/sub/run.sh", 5, 0, 5, 0],
	]);
	assert.deepEqual(await openLink("./paper.txt:31:384"), [
		["vscode.open", "/ws/docs/paper.txt", 30, 383, 30, 383],
	]);
});

test("other links open with the operating system", async () => {
	for (const href of [
		"https://example.com/a:1",
		"mailto:a@example.com",
		"tel:12345",
		"file:///a.txt",
		"/a.txt",
	]) {
		assert.deepEqual(await openLink(href), [["openExternal", href]]);
	}
});

test("a position does not make a file name a scheme", async () => {
	assert.deepEqual(await openLink("paper.txt:31"), [
		["vscode.open", "/ws/docs/paper.txt", 30, 0, 30, 0],
	]);
	assert.deepEqual(await openLink("paper.txt:31:384"), [
		["vscode.open", "/ws/docs/paper.txt", 30, 383, 30, 383],
	]);
	assert.deepEqual(await openLink("Makefile:2"), [
		["vscode.open", "/ws/docs/Makefile", 1, 0, 1, 0],
	]);
	// Not saved yet, so there are no files next to it
	assert.deepEqual(
		await openLink("tel:12345", {
			diagramUri: new Uri("untitled", "/a.drawio"),
		}),
		[["openExternal", "tel:12345"]]
	);
});

test("backslashes in relative links separate folders", async () => {
	assert.deepEqual(await openLink("sub\\run.sh:6"), [
		["vscode.open", "/ws/docs/sub/run.sh", 5, 0, 5, 0],
	]);
	assert.deepEqual(await openLink("..\\my%20file.md"), [
		["vscode.open", "/ws/my file.md"],
	]);
});

test("links without a protocol open in the browser", async () => {
	assert.deepEqual(await openLink("//example.com/a"), [
		["openExternal", "https://example.com/a"],
	]);
});

test("links in the old version in a diff open the current files", async () => {
	const diagramUri = new Uri(
		"git",
		"/ws/docs/a.drawio",
		JSON.stringify({ path: "/ws/docs/a.drawio", ref: "" })
	);
	assert.deepEqual(await openLink("paper.txt", { diagramUri }), [
		["vscode.open", "/ws/docs/paper.txt"],
	]);
});

test("links that cannot be opened show a message", async () => {
	for (const [href, message] of [
		["missing.txt", "docs/missing.txt does not exist."],
		["missing.txt:31", "docs/missing.txt does not exist."],
		["sub", "docs/sub is a folder."],
		["..", "/ws does not exist."],
		["dangling", "docs/dangling is not a file."],
		// No link in the message
		["[a](command:b)", "docs/[a] (command:b) does not exist."],
	]) {
		assert.deepEqual(await openLink(href), [
			["error", `Could not open the link: ${message}`],
		]);
	}
	assert.deepEqual(
		await openLink("command:a", { error: new Error("Invalid scheme") }),
		[["error", "Could not open the link: Invalid scheme"]]
	);
});

// Runs the link handling of the offline webview
function loadWebview() {
	const html = fs.readFileSync(
		path.resolve(__dirname, "../../src/DrawioClient/webview-content.html"),
		"utf8"
	);
	const script = html.match(
		/\t{4}function isForwardedLink[\s\S]*?(?=\/\/ Set the embed message source)/
	)[0];
	const Graph = function () {};
	// Like draw.io, which has the same check for the click
	Graph.prototype.labelLinkClicked = function (state, link, evt) {
		this.openLink(link.getAttribute("href"));
		evt.consumed = true;
	};
	let listener;
	vm.runInNewContext(script, {
		Graph,
		document: {
			addEventListener: (type, l) => {
				assert.equal(type, "click");
				listener = l;
			},
		},
		patchFn: (clazz, name, factory) => {
			clazz[name] = factory(clazz[name]);
		},
	});

	return { listener, Graph };
}

const createLink = (href, nodeName = "A") => ({
	nodeName,
	getAttribute: (name) => (name === "href" ? href : null),
});

// Returns whether the click is hidden from VS Code
function click(link, defaultPrevented = true) {
	let stopped = false;
	loadWebview().listener({
		defaultPrevented,
		target: { closest: () => link },
		stopPropagation: () => {
			stopped = true;
		},
	});

	return stopped;
}

test("VS Code does not see clicks on links that draw.io has forwarded", () => {
	for (const href of ["./a.txt", "a.txt:31", "https://example.com/", ""]) {
		assert.equal(click(createLink(href)), true, href);
		assert.equal(click(createLink(href), false), false, href);
	}
});

test("VS Code sees all other clicks", () => {
	for (const link of [
		null,
		createLink(null),
		createLink("#a"),
		createLink("javascript:void(0)"),
		createLink("data:page/id,a"),
		// SVG
		createLink("https://example.com/", "a"),
	]) {
		assert.equal(click(link), false);
	}
});

test("links in labels open with the click and not before, too", () => {
	const { Graph } = loadWebview();
	const graph = new Graph();
	let opened = [];
	const openLink = (graph.openLink = (href) => opened.push(href));

	for (const [link, expected] of [
		[createLink("https://example.com/"), []],
		// Draw.io does not forward the click on these
		[createLink("https://example.com/", "a"), ["https://example.com/"]],
		[createLink("#a"), ["#a"]],
	]) {
		const evt = {};
		opened = [];
		graph.labelLinkClicked(null, link, evt);
		assert.deepEqual(opened, expected);
		assert.equal(evt.consumed, true);
		assert.equal(graph.openLink, openLink);
	}
});
