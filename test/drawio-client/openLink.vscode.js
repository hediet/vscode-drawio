/**
 * Clicks links in diagrams in a real VS Code, which is downloaded once into
 * VSCODE_TEST_FOLDER (default: .vscode-test). Not part of test-unit, as it
 * needs a desktop, the built extension and two more packages:
 *
 *   yarn build-extension && yarn build-plugins
 *   npm install --prefix .vscode-test @vscode/test-electron@3 playwright-core@1
 *   NODE_PATH=.vscode-test/node_modules node --test test/drawio-client/openLink.vscode.js
 *
 * EXTENSION_PATH tests another build of the extension, eg. without a fix.
 */
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { before, describe, test } = require("node:test");
const zlib = require("node:zlib");
const { downloadAndUnzipVSCode } = require("@vscode/test-electron");
const { _electron } = require("playwright-core");

const root = path.resolve(__dirname, "../..");
const extension = path.resolve(process.env.EXTENSION_PATH || root);
const testFolder = path.resolve(
	process.env.VSCODE_TEST_FOLDER || path.join(root, ".vscode-test")
);

// On a domain that VS Code trusts, so that it does not ask
const web = "https://code.visualstudio.com/docs";
const command = "command:workbench.action.toggleSidebarVisibility";

// What a click on the link does: the file it opens (with the position), the
// URIs that go to the operating system or the message that VS Code shows
const links = [
	["./paper.txt", { file: "paper.txt", position: "Ln 1, Col 1" }],
	["./paper.txt:31:384", { file: "paper.txt", position: "Ln 31, Col 384" }],
	["paper.txt:31", { file: "paper.txt", position: "Ln 31, Col 1" }],
	["Makefile:2", { file: "Makefile", position: "Ln 2, Col 1" }],
	["with space ü.txt", { file: "with space ü.txt" }],
	["with%20space%20%C3%BC.txt:2", { file: "with space ü.txt" }],
	["sub\\deep.txt", { file: "deep.txt" }],
	["../up.txt#top", { file: "up.txt" }],
	["missing.txt", { message: "docs/missing.txt does not exist." }],
	["missing.txt:31", { message: "docs/missing.txt does not exist." }],
	["folder", { message: "docs/folder is a folder." }],
	[web, { external: [web] }],
	["//code.visualstudio.com/docs", { external: [web] }],
	["tel:12345", { external: ["tel:12345"] }],
	["file:///outside.txt", { external: ["file:///outside.txt"] }],
	// Draw.io removes the scheme
	["javascript:alert(1)", { message: "docs/alert(1) does not exist." }],
	// VS Code rejects it
	[command, { message: "Invalid scheme 'command'" }],
	[`[a](${command})`, { message: `docs/[a] (${command}) does not exist.` }],
	// In the label of the shape, not on the shape
	["paper.txt:3", { file: "paper.txt", position: "Ln 3, Col 1" }, true],
	[web, { external: [web] }, true],
];

const escapeXml = (text) =>
	text.replace(/[&"<>]/g, (char) => `&#${char.charCodeAt(0)};`);

// A diagram with a shape for each link
function createDiagram() {
	const cells = links.map(
		([href, , inLabel], i) =>
			`<UserObject id="link${i}" ${
				inLabel
					? `label="${escapeXml(`<a href="${href}">link${i}</a>`)}"`
					: `label="link${i}" link="${escapeXml(href)}"`
			}>
				<mxCell style="html=1;" vertex="1" parent="1">
					<mxGeometry x="${(i % 4) * 120}" y="${Math.floor(i / 4) * 80}"
						width="80" height="30" as="geometry"/>
				</mxCell>
			</UserObject>`
	);

	return `<mxfile><diagram id="a" name="Page-1"><mxGraphModel page="0"><root>
		<mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join("")}
		</root></mxGraphModel></diagram></mxfile>`;
}

function createSvg(xml) {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" content="${escapeXml(
		xml
	)}"/>`;
}

function createPng(xml) {
	const chunk = (type, data) => {
		const body = Buffer.concat([Buffer.from(type), data]);
		const length = Buffer.alloc(4);
		const crc = Buffer.alloc(4);
		length.writeUInt32BE(data.length);
		crc.writeUInt32BE(zlib.crc32(body));

		return Buffer.concat([length, body, crc]);
	};

	return Buffer.concat([
		Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
		// 1 x 1 pixel, 8 bit RGB
		chunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
		chunk("tEXt", Buffer.from(`mxfile\0${encodeURIComponent(xml)}`)),
		chunk("IDAT", zlib.deflateSync(Buffer.alloc(4))),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

function createWorkspace(folder, name, content) {
	const files = {
		"up.txt": "up",
		"docs/paper.txt": `${"x".repeat(400)}\n`.repeat(40),
		"docs/Makefile": "all:\n\ttrue\n",
		"docs/with space ü.txt": "1\n2",
		"docs/sub/deep.txt": "deep",
		"docs/folder/file.txt": "file",
		[`docs/${name}`]: content,
	};
	for (const [file, data] of Object.entries(files)) {
		fs.mkdirSync(path.dirname(path.join(folder, file)), {
			recursive: true,
		});
		fs.writeFileSync(path.join(folder, file), data);
	}
}

// Waits until the callback returns a value, also if one of its calls hangs
async function waitFor(what, callback, timeout = 60000) {
	const end = Date.now() + timeout;
	let error;
	while (Date.now() < end) {
		const result = await Promise.race([
			callback().catch((e) => {
				error = e;
			}),
			new Promise((resolve) => setTimeout(resolve, 2000)),
		]);
		if (result) {
			return result;
		}
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	throw new Error(`Timeout: ${what}`, { cause: error });
}

const getUserData = (id) => path.join(testFolder, id, "user");

function startVSCode(executablePath, id, workspace) {
	const userData = getUserData(id);
	fs.mkdirSync(path.join(userData, "User"), { recursive: true });
	fs.writeFileSync(
		path.join(userData, "User/settings.json"),
		JSON.stringify({
			"git.openRepositoryInParentFolders": "never",
			"telemetry.telemetryLevel": "off",
			"window.dialogStyle": "custom",
			// Else VS Code asks, as it has editors for images, too
			"workbench.editorAssociations": {
				"*.drawio.png": "hediet.vscode-drawio",
				"*.drawio.svg": "hediet.vscode-drawio-text",
			},
			"workbench.diffEditorAssociations": {
				"*.drawio": "hediet.vscode-drawio-text",
			},
			"workbench.secondarySideBar.defaultVisibility": "hidden",
			"workbench.startupEditor": "none",
		})
	);

	return _electron.launch({
		timeout: 60000,
		executablePath,
		args: [
			`--user-data-dir=${userData}`,
			`--extensions-dir=${path.join(testFolder, id, "extensions")}`,
			`--extensionDevelopmentPath=${extension}`,
			`--folder-uri=${pathToFileURL(workspace)}`,
			"--disable-updates",
			"--disable-workspace-trust",
			"--skip-release-notes",
			"--skip-welcome",
			"--use-mock-keychain",
		],
	});
}

async function getWindow(app, id) {
	const page = await app.firstWindow({ timeout: 60000 });
	page.setDefaultTimeout(10000);
	await page.waitForSelector(".monaco-workbench", { timeout: 60000 });

	// Else diagrams could open as text
	await waitFor("extensions", async () => {
		const logs = path.join(getUserData(id), "logs");
		const log = path.join(
			logs,
			fs.readdirSync(logs)[0],
			"window1/exthost/exthost.log"
		);

		return fs.readFileSync(log, "utf8").includes("extensions activated");
	});

	// Records what would open on the desktop
	await waitFor("main process", () =>
		app.evaluate(({ shell }) => {
			globalThis.external = [];
			shell.openExternal = async (uri) => {
				globalThis.external.push(uri);
			};
			return true;
		})
	);

	return page;
}

// Also ends VS Code if it does not quit by itself, else the test never ends
async function closeVSCode(app) {
	const vscode = app.process();
	const timer = setTimeout(() => vscode.kill("SIGKILL"), 20000);
	await app.close().catch(() => {});
	clearTimeout(timer);
}

async function openDiagram(page, name) {
	// Wait for the explorer, which then has the files of the workspace
	await page.locator(".explorer-folders-view", { hasText: "docs" }).waitFor();
	const file = page.locator(".explorer-folders-view .monaco-list-row", {
		hasText: name,
	});
	if (!(await file.count())) {
		await page
			.locator(".explorer-folders-view .monaco-list-row", {
				hasText: "docs",
			})
			.click();
	}
	await file.dblclick();
}

// The frame with the diagram, the read-only one for the old version in a diff
function findDiagram(page, readOnly) {
	return waitFor("diagram", async () => {
		for (const frame of page.frames()) {
			const found = await Promise.race([
				frame
					.evaluate(
						(readOnly) =>
							typeof editorUi !== "undefined" &&
							editorUi.editor.graph.model.getCell("link0") !=
								null &&
							editorUi.editor.graph.isEnabled() !== readOnly,
						readOnly
					)
					.catch(() => false),
				new Promise((resolve) => setTimeout(resolve, 500, false)),
			]);
			if (found) {
				return frame;
			}
		}
	});
}

// Clicks the link of the shape: in its label, in the popup below the selected
// shape or, if the diagram is read-only, the shape itself
async function clickLink(frame, index, readOnly) {
	const id = `link${index}`;
	if (readOnly || links[index][2]) {
		await frame.getByText(id, { exact: true }).click();
		return;
	}
	await frame.evaluate((id) => {
		const { graph } = editorUi.editor;
		graph.setSelectionCell(graph.model.getCell(id));
	}, id);
	await frame
		.locator(".geHint a, .geDiagramContainer > div a")
		.last()
		.click();
}

async function getResult(app, page) {
	const result = await page.evaluate(() => {
		const text = (selector) =>
			document.querySelector(selector)?.textContent || "";

		return {
			file: text(".tab.active .label-name"),
			position: text('[id="status.editor.selection"]'),
			message: text(".notification-list-item-message"),
			messageHasLink:
				document.querySelector(".notification-list-item-message a") !=
				null,
			hasSidebar: document.querySelector(".part.sidebar").clientWidth > 0,
		};
	});

	return {
		...result,
		external: await app.evaluate(() => globalThis.external),
	};
}

async function checkLink(app, page, frame, diagram, index, readOnly) {
	const [, { file, position, message, external }] = links[index];
	const check = async () => {
		const result = await getResult(app, page);
		assert.deepEqual(result, {
			file: file || diagram,
			position: position || result.position,
			message: message ? `Could not open the link: ${message}` : "",
			messageHasLink: false,
			hasSidebar: true,
			external: external || [],
		});

		return true;
	};

	await app.evaluate(() => {
		globalThis.external = [];
	});
	await clickLink(frame, index, readOnly);
	try {
		await waitFor("result", check, 10000).catch(() => {});
		// Time for what should not happen, such as a second browser tab
		await page.waitForTimeout(500);
		await check();
	} finally {
		// Back to the diagram
		if ((await getResult(app, page)).file !== diagram) {
			await page.locator(".tab.active").click({ button: "middle" });
		}
		for (const button of await page
			.locator(".notifications-toasts .codicon-notifications-clear")
			.all()) {
			await button.dispatchEvent("click");
		}
		await waitFor("diagram", async () => {
			const result = await getResult(app, page);
			return result.file === diagram && result.message === "";
		});
	}
}

// Not at the same time on macOS, which does not draw covered windows
const concurrency = process.platform !== "darwin";

describe("links in diagrams", { concurrency }, () => {
	let executablePath;

	before(async () => {
		fs.mkdirSync(testFolder, { recursive: true });
		executablePath = await downloadAndUnzipVSCode({
			cachePath: path.join(testFolder, "vscode"),
		});
	});

	for (const [id, name, create] of [
		["xml", "a.drawio", (xml) => xml],
		["svg", "a.drawio.svg", createSvg],
		["png", "a.drawio.png", createPng],
		["diff", "a.drawio", (xml) => xml],
	]) {
		test(`${id}: ${name}`, async (t) => {
			const isDiff = id === "diff";
			fs.rmSync(path.join(testFolder, id), {
				recursive: true,
				force: true,
			});
			const workspace = path.join(testFolder, id, "ws");
			const xml = createDiagram();
			createWorkspace(workspace, name, create(xml));
			if (isDiff) {
				const git = (...args) =>
					execFileSync("git", args, { cwd: workspace });
				git("init", "--quiet");
				git("add", ".");
				fs.appendFileSync(path.join(workspace, "docs", name), "\n");
			}

			const app = await startVSCode(executablePath, id, workspace);
			try {
				const page = await getWindow(app, id);
				await openDiagram(page, name);
				if (isDiff) {
					await findDiagram(page, false);
					await page
						.locator('.editor-actions [aria-label^="Open Changes"]')
						.click();
					// Keeps the tab when a link opens
					await page
						.locator(".tab.active", { hasText: "(Working Tree)" })
						.dblclick();
				}
				const frame = await findDiagram(page, isDiff);
				const { file: diagram } = await getResult(app, page);

				for (const [index, [href, , inLabel]] of links.entries()) {
					await t.test(inLabel ? `${href} in a label` : href, () =>
						checkLink(app, page, frame, diagram, index, isDiff)
					);
				}
			} catch (e) {
				await app
					.windows()[0]
					?.screenshot({ path: path.join(testFolder, `${id}.png`) })
					.catch(() => {});
				throw e;
			} finally {
				await closeVSCode(app);
			}
		});
	}
});
