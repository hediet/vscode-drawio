const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

// Opens the link in a diagram at /ws/docs/a.drawio and returns the calls to VS Code
async function openLink(href) {
	const calls = [];
	const vscode = {
		Uri: {
			parse: (value) => value,
			joinPath: (uri, ...segments) => path.posix.join(uri, ...segments),
		},
		Range: class {
			constructor(...position) {
				this.position = position;
			}
		},
		env: {
			openExternal: async (uri) => {
				calls.push(["openExternal", uri]);
			},
		},
		commands: {
			executeCommand: async (command, uri, options) => {
				calls.push([
					command,
					uri,
					...(options.selection ? options.selection.position : []),
				]);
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
		{ exports, require: () => vscode },
		{ filename }
	);
	await exports.openLink(href, "/ws/docs/a.drawio");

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
	assert.deepEqual(await openLink("./run.sh:6"), [
		["vscode.open", "/ws/docs/run.sh", 5, 0, 5, 0],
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
		"//example.com/a",
		"/a.txt",
	]) {
		assert.deepEqual(await openLink(href), [["openExternal", href]]);
	}
});

// The click listener of the offline webview, called with a click on a link
function clickInWebview(defaultPrevented, link) {
	const html = fs.readFileSync(
		path.resolve(__dirname, "../../src/DrawioClient/webview-content.html"),
		"utf8"
	);
	const script = html.match(
		/document\.addEventListener\("click", [\s\S]*?\n\t{4}\}\);/
	)[0];
	let listener,
		stopped = false;
	vm.runInNewContext(script, {
		document: {
			addEventListener: (type, l) => {
				listener = l;
			},
		},
	});
	listener({
		defaultPrevented,
		target: { closest: () => link },
		stopPropagation: () => {
			stopped = true;
		},
	});

	return stopped;
}

test("VS Code does not see clicks on links that draw.io has forwarded", () => {
	assert.equal(clickInWebview(true, {}), true);
	assert.equal(clickInWebview(false, {}), false);
	assert.equal(clickInWebview(true, null), false);
});
