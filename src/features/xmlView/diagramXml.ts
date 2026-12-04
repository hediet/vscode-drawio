import formatter = require("xml-formatter");
import {
	extractDiagramXmlFromPng,
	extractDiagramXmlFromSvg,
	inflateDiagramXml,
} from "../../inline-editor/diagramParser";

/**
 * How the XML view treats a diagram file:
 * - `drawio` (.drawio, .dio): the file is the XML, which the view can edit.
 * - `svg` (.drawio.svg, .dio.svg): the XML is embedded in the SVG; read-only.
 * - `png` (.drawio.png, .dio.png): the XML is embedded in the PNG; read-only.
 */
export type XmlViewFileKind = "drawio" | "svg" | "png";

export function getXmlViewFileKind(path: string): XmlViewFileKind {
	const lower = path.toLowerCase();
	if (lower.endsWith(".svg")) {
		return "svg";
	}
	if (lower.endsWith(".png")) {
		return "png";
	}
	return "drawio";
}

const diagramRegExp =
	/<diagram\b(?:[^>"']|"[^"]*"|'[^']*')*>([\s\S]*?)<\/diagram>/gi;

/** Whether a page (`<diagram>`) stores its model compressed instead of as XML. */
export function hasCompressedDiagrams(xml: string): boolean {
	const regExp = new RegExp(diagramRegExp.source, "gi");
	let match: RegExpExecArray | null;
	while ((match = regExp.exec(xml))) {
		const body = match[1].trim();
		if (body && body.charAt(0) !== "<") {
			return true;
		}
	}
	return false;
}

/** The diagram XML embedded in a .drawio.png, or undefined if it has none. */
export function getDiagramXmlFromPng(png: Uint8Array): string | undefined {
	const buffer = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
	return extractDiagramXmlFromPng(buffer) ?? undefined;
}

export interface DisplayXml {
	/** The XML to show, with `\n` line breaks. */
	text: string;
	/** Whether pages were decompressed to show them. */
	decompressed: boolean;
	/** Whether the XML was re-indented to show it. */
	formatted: boolean;
	/** Set when there is no diagram XML to show. */
	error?: string;
}

/**
 * Turns the content of a diagram file into the XML the view shows.
 *
 * For `drawio`, `source` is the text of the file. It is shown as it is when it
 * is uncompressed and already spans lines, so that what the user edits maps
 * one to one to the file. Compressed pages are decompressed and the result is
 * indented, as is XML on a single line.
 *
 * For `svg`, `source` is the SVG text; for `png`, it is the diagram XML from
 * the file or the Draw.io editor. Both are always decompressed and indented.
 */
export function toDisplayXml(
	kind: XmlViewFileKind,
	source: string
): DisplayXml {
	let xml: string;
	let decompressed = false;
	if (kind === "svg") {
		const embedded = extractDiagramXmlFromSvg(source);
		if (embedded === null) {
			return {
				text: "",
				decompressed: false,
				formatted: false,
				error: "This SVG file contains no Draw.io diagram.",
			};
		}
		xml = embedded;
	} else {
		xml = source;
		if (hasCompressedDiagrams(xml)) {
			const inflated = inflateDiagramXml(xml);
			decompressed = inflated !== xml;
			xml = inflated;
		}
	}

	xml = normalizeLineBreaks(xml);
	const isSingleLine = xml.trim().indexOf("\n") === -1;
	if (kind === "drawio" && !decompressed && !isSingleLine) {
		return { text: xml, decompressed, formatted: false };
	}
	if (!xml.trim()) {
		return { text: xml, decompressed, formatted: false };
	}
	const pretty = prettyPrintXml(xml);
	return {
		text: pretty ?? xml,
		decompressed,
		formatted: pretty !== undefined && pretty !== xml,
	};
}

/**
 * Indents XML as the Draw.io editor writes it. Returns undefined when that
 * would change more than the whitespace between tags: xml-formatter closes
 * open tags of XML that is not well-formed instead of failing.
 */
export function prettyPrintXml(xml: string): string | undefined {
	let pretty: string;
	try {
		pretty = formatter(xml, { lineSeparator: "\n" });
	} catch {
		return undefined;
	}
	const withoutIndentation = (text: string) =>
		text.replace(/>\s+</g, "><").trim();
	return withoutIndentation(pretty) === withoutIndentation(xml)
		? pretty
		: undefined;
}

export function normalizeLineBreaks(text: string): string {
	return text.replace(/\r\n?/g, "\n");
}

/**
 * Converts the text of the view (`\n` line breaks, as a textarea has them)
 * to the line breaks of the document it is written to.
 */
export function toDocumentText(viewText: string, eol: "\n" | "\r\n"): string {
	const text = normalizeLineBreaks(viewText);
	return eol === "\n" ? text : text.replace(/\n/g, eol);
}
