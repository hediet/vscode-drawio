const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

const packageJson = require("../../package.json");

/**
 * Loads ResolvedDrawioTheme of src/Config.ts. Its imports are stubs: the
 * decorators of mobx do nothing, and nothing else of them runs at load.
 */
function loadResolvedDrawioTheme() {
	const filename = path.resolve(__dirname, "../../src/Config.ts");
	const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2020,
			experimentalDecorators: true,
		},
	}).outputText;
	const decorator = () => undefined;
	const modules = {
		mobx: { autorun: () => undefined, computed: decorator, observable: { ref: decorator } },
		vscode: { ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 } },
		"../package.json": packageJson,
	};
	const exports = {};
	vm.runInNewContext(source, { exports, require: (name) => modules[name] || {} }, { filename });

	return exports.ResolvedDrawioTheme;
}

const themeSetting =
	packageJson.contributes.configuration
		.map((c) => c.properties["hediet.vscode-drawio.theme"])
		.find((s) => s != null);

test("the theme setting offers fusion", () => {
	assert.ok(themeSetting.enum.includes("fusion"));
});

test("the theme setting keeps kennedy as its default", () => {
	assert.equal(themeSetting.default, "kennedy");
	assert.ok(themeSetting.enum.includes(themeSetting.default));
});

test("each theme of the setting has a description", () => {
	assert.equal(themeSetting.enumDescriptions.length, themeSetting.enum.length);
	themeSetting.enumDescriptions.forEach((d) => assert.ok(d.length > 0));
});

test("the Change Theme command offers the themes of the setting", () => {
	const ResolvedDrawioTheme = loadResolvedDrawioTheme();

	assert.deepEqual(
		[...ResolvedDrawioTheme.getThemeNames()].sort(),
		[...themeSetting.enum].sort()
	);
});
