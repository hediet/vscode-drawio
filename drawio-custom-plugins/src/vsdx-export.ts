// Defines window.VsdxExport. See vsdx/vsdx-export-core.js for its origin.
import "./vsdx/vsdx-export-core.js";
import { sendEvent } from "./vscode";

declare const VsdxExport: new (ui: DrawioUI) => {
	exportCurrentDiagrams(currentPageOnly: boolean): boolean;
};
declare const JSZip: unknown;
declare const mxscript: (
	src: string,
	onLoad: () => void,
	id: null,
	dataAppKey: null,
	noWrite: null,
	onError: () => void
) => void;

// Writing the zip waits for the images of the diagram to load first
const exportTimeoutMs = 60_000;

/**
 * Exports the diagram to Visio (VSDX) for the extension, which saves it: the
 * webview cannot download files.
 */
Draw.loadPlugin((ui) => {
	sendEvent({ event: "pluginLoaded", pluginId: "vsdx-export" });

	window.addEventListener("message", (evt) => {
		if (evt.source !== window.opener) {
			return;
		}

		let data: CustomDrawioAction;
		try {
			data = JSON.parse(evt.data);
		} catch {
			return;
		}
		if (!data || data.action !== "exportVsdx") {
			return;
		}
		const action = data;

		exportVsdx(ui).then(
			(base64Data) =>
				sendEvent({
					event: "exportVsdx",
					message: action,
					data: base64Data,
				}),
			(e) =>
				sendEvent({
					event: "exportVsdx",
					message: action,
					error: (e && e.message) || String(e),
				})
		);
	});
});

let exporting = false;

/**
 * Exports all pages and resolves to the base64 data of the VSDX file.
 */
async function exportVsdx(ui: any): Promise<string> {
	if (exporting) {
		throw new Error("A VSDX export is already running.");
	}
	exporting = true;
	try {
		await loadJsZip();
		return await new Promise<string>((resolve, reject) => {
			// The exporter hands the file to saveData, which would download it
			const saveData = ui.saveData;
			let timeout: ReturnType<typeof setTimeout> | undefined;
			const done = () => {
				clearTimeout(timeout);
				ui.saveData = saveData;
			};
			ui.saveData = function (
				filename: string,
				format: string,
				data: string
			) {
				if (format !== "vsdx") {
					return saveData.apply(this, arguments);
				}
				done();
				resolve(data);
			};
			timeout = setTimeout(() => {
				done();
				reject(new Error("The VSDX export timed out."));
			}, exportTimeoutMs);

			try {
				if (!new VsdxExport(ui).exportCurrentDiagrams(false)) {
					done();
					reject(new Error("The VSDX export failed."));
				}
			} catch (e) {
				done();
				reject(e);
			}
		});
	} finally {
		exporting = false;
	}
}

/**
 * Draw.io loads JSZip with its extensions after start-up: loads it now if the
 * export comes first.
 */
function loadJsZip(): Promise<void> {
	if (typeof JSZip !== "undefined") {
		return Promise.resolve();
	}
	return new Promise((resolve, reject) => {
		const baseUrl = ((window as any).DRAWIO_SERVER_URL || "").replace(
			/\/?$/,
			"/"
		);
		mxscript(
			baseUrl + "js/jszip/jszip.min.js",
			() => resolve(),
			null,
			null,
			null,
			() => reject(new Error("Could not load JSZip."))
		);
	});
}
