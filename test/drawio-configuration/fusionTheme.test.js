const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

/**
 * Loads src/fusionTheme.ts with a vscode stub. showInformationMessage
 * records its message and items and answers with the given choice;
 * executeCommand records its calls.
 */
function load({ choice } = {}) {
	const messages = [];
	const commands = [];
	const vscode = {
		window: {
			showInformationMessage: async (message, ...items) => {
				messages.push({ message, items });
				return choice;
			},
		},
		commands: {
			executeCommand: async (...args) => {
				commands.push(args);
			},
		},
	};
	const filename = path.resolve(__dirname, "../../src/fusionTheme.ts");
	const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
	}).outputText;
	const exports = {};
	vm.runInNewContext(source, { exports, require: (name) => (name === "vscode") ? vscode : require(name) },
		{ filename });

	return { ...exports, messages, commands };
}

function memento(values = {}) {
	return {
		values,
		get: (key) => values[key],
		update: async (key, value) => {
			values[key] = value;
		},
	};
}

/** An extension folder whose bundled Draw.io ships Fusion or not. */
function extensionFolder(shipsFusion) {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), "fusion-theme-"));
	const js = path.join(folder, "drawio", "src", "main", "webapp", "js");
	fs.mkdirSync(js, { recursive: true });
	fs.writeFileSync(path.join(js, "app.min.js"), "");
	if (shipsFusion) {
		fs.writeFileSync(path.join(js, "fusion.min.js"), "");
	}

	return folder;
}

test("the bundled Draw.io without js/fusion.min.js has no Fusion", () => {
	const { FusionThemeSupport } = load();

	assert.equal(new FusionThemeSupport(memento(), extensionFolder(false)).bundledDrawioShipsFusion, false);
	assert.equal(new FusionThemeSupport(memento(), extensionFolder(true)).bundledDrawioShipsFusion, true);
});

test("fusion is unavailable only in offline mode with a bundled Draw.io without Fusion", () => {
	const { FusionThemeSupport } = load();
	const without = new FusionThemeSupport(memento(), extensionFolder(false));
	const withFusion = new FusionThemeSupport(memento(), extensionFolder(true));

	assert.equal(without.isUnavailable("fusion", true), true);
	assert.equal(without.isUnavailable("Fusion", true), true);
	assert.equal(without.isUnavailable("fusion", false), false);
	assert.equal(withFusion.isUnavailable("fusion", true), false);
	["auto", "kennedy", "min", "simple", "sketch"].forEach((theme) =>
		assert.equal(without.isUnavailable(theme, true), false));
});

test("the notice says that fusion opens simple offline, once per session", async () => {
	const { FusionThemeSupport, messages } = load();
	const support = new FusionThemeSupport(memento(), extensionFolder(false));

	await support.showNotice();
	await support.showNotice();
	// Also for the editors of another instance, such as the inline editors
	await new FusionThemeSupport(memento(), extensionFolder(false)).showNotice();

	assert.equal(messages.length, 1);
	assert.match(messages[0].message, /only with the online version/);
	assert.match(messages[0].message, /opens Simple/);
	assert.deepEqual(messages[0].items, ["Open Setting", "Don't Show Again"]);
});

test("Open Setting of the notice opens the offline setting", async () => {
	const { FusionThemeSupport, commands } = load({ choice: "Open Setting" });

	await new FusionThemeSupport(memento(), extensionFolder(false)).showNotice();

	assert.deepEqual(commands, [["workbench.action.openSettings", "hediet.vscode-drawio.offline"]]);
});

test("Don't Show Again hides the notice but not the answer to choosing fusion", async () => {
	const first = load({ choice: "Don't Show Again" });
	const state = memento();
	await new first.FusionThemeSupport(state, extensionFolder(false)).showNotice();

	// The next session
	const next = load();
	const support = new next.FusionThemeSupport(state, extensionFolder(false));
	await support.showNotice();
	assert.equal(next.messages.length, 0);

	// Choosing fusion in Change Theme always explains why it is not applied
	await support.showNotice(true);
	await support.showNotice(true);
	assert.equal(next.messages.length, 2);
	assert.deepEqual(next.messages[0].items, ["Open Setting"]);
});
