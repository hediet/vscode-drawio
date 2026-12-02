const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

// Runs the script of the webview of the Draw.io Inline Editor with a fake
// draw.io frame, a fake VS Code API and timers that only run when asked to.
function createWebview() {
	const html = fs.readFileSync(
		path.resolve(__dirname, "../../src/inline-editor/webview/editor.html"),
		"utf8"
	);
	const script = html
		.match(/<script nonce="\{\{nonce\}\}">([\s\S]*?)<\/script>/)[1]
		.replace("{{drawioConfig}}", "{}");

	const toVscode = [];
	const toDrawio = [];
	const listeners = [];
	let timers = [];
	const classList = { add() {}, remove() {} };
	const frame = {
		classList,
		getAttribute: () => "https://embed.diagrams.net/?embed=1",
		setAttribute() {},
		contentWindow: {
			postMessage: (data) => toDrawio.push(JSON.parse(data)),
		},
	};
	const window = {
		addEventListener: (type, listener) =>
			type === "message" && listeners.push(listener),
	};
	vm.runInNewContext(script, {
		window,
		document: {
			getElementById: (id) =>
				id === "editor-frame" ? frame : { classList },
		},
		acquireVsCodeApi: () => ({
			postMessage: (msg) =>
				toVscode.push(JSON.parse(JSON.stringify(msg))),
		}),
		requestAnimationFrame: (fn) => fn(),
		setTimeout: (fn) => {
			const timer = { fn };
			timers.push(timer);
			return timer;
		},
		clearTimeout: (timer) => {
			timers = timers.filter((t) => t !== timer);
		},
		JSON,
		Math,
	});

	const dispatch = (event) =>
		listeners.forEach((listener) => listener(event));
	return {
		toVscode,
		toDrawio,
		fromExtension: (msg) => dispatch({ data: msg }),
		fromDrawio: (msg) =>
			dispatch({
				source: frame.contentWindow,
				data: JSON.stringify(msg),
			}),
		runTimers() {
			const due = timers;
			timers = [];
			due.forEach((timer) => timer.fn());
		},
	};
}

function openInCustomEditor(xml) {
	const webview = createWebview();
	webview.fromExtension({ type: "loadDiagram", xml, mode: "customEditor" });
	webview.fromDrawio({ event: "init" });
	webview.fromDrawio({ event: "load" });
	return webview;
}

const xmlA =
	'<mxfile><diagram id="p" name="A"><mxGraphModel><root><mxCell id="0"/></root></mxGraphModel></diagram></mxfile>';
const xmlB = xmlA.replace('name="A"', 'name="B"');

test("a change of the document from outside reaches the loaded diagram and is not written back", () => {
	const webview = openInCustomEditor(xmlA);
	assert.deepEqual(webview.toDrawio.at(-1), {
		action: "load",
		autosave: 1,
		xml: xmlA,
		title: "",
	});

	// Typed in the view "Draw.io XML", for example
	webview.toDrawio.length = 0;
	webview.fromExtension({
		type: "loadDiagram",
		xml: xmlB,
		mode: "customEditor",
	});
	assert.deepEqual(webview.toDrawio, [{ action: "merge", xml: xmlB }]);

	// draw.io sends its own form of the merged diagram before its answer
	webview.toVscode.length = 0;
	webview.fromDrawio({
		event: "autosave",
		xml: xmlB.replace("<mxfile>", '<mxfile host="x">'),
	});
	webview.fromDrawio({
		event: "merge",
		message: { action: "merge", xml: xmlB },
	});
	webview.runTimers();
	assert.deepEqual(webview.toVscode, []);

	// Edits in the diagram are saved again
	const edited = xmlB.replace('name="B"', 'name="C"');
	webview.fromDrawio({ event: "autosave", xml: edited });
	webview.runTimers();
	assert.deepEqual(webview.toVscode, [{ type: "autosave", xml: edited }]);
});

test("a merge that draw.io does not answer does not stop the autosave", () => {
	const webview = openInCustomEditor(xmlA);
	webview.fromExtension({
		type: "loadDiagram",
		xml: "not a diagram",
		mode: "customEditor",
	});
	webview.toVscode.length = 0;
	webview.runTimers();
	webview.fromDrawio({ event: "autosave", xml: xmlB });
	webview.runTimers();
	assert.deepEqual(webview.toVscode, [{ type: "autosave", xml: xmlB }]);
});

test("the diagram is loaded once draw.io is ready, with the last content of the document", () => {
	const webview = createWebview();
	webview.fromExtension({
		type: "loadDiagram",
		xml: xmlA,
		mode: "customEditor",
	});
	webview.fromExtension({
		type: "loadDiagram",
		xml: xmlB,
		mode: "customEditor",
	});
	webview.fromDrawio({ event: "init" });
	assert.deepEqual(webview.toDrawio, [
		{ action: "load", autosave: 1, xml: xmlB, title: "" },
	]);
});
