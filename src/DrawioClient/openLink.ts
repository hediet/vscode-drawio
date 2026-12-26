import { commands, env, Range, TextDocumentShowOptions, Uri } from "vscode";

/**
 * Opens a link that was clicked in the diagram at the given URI: relative
 * links are files next to the diagram and open in VS Code, optionally at a
 * position (`./file.txt:line:column`, one-based). Other links open with the
 * operating system.
 */
export async function openLink(href: string, diagramUri: Uri): Promise<void> {
	if (/^([a-z][a-z0-9+.-]*:|[\/\\])/i.test(href.trim())) {
		await env.openExternal(Uri.parse(href));
		return;
	}

	const [, target, line, column] = href
		.trim()
		.replace(/[?#].*$/, "")
		.match(/^(.*?)(?::(\d+))?(?::(\d+))?$/)!;

	if (!target) {
		return;
	}

	let path = target;
	try {
		path = decodeURIComponent(target);
	} catch {
		// Not percent-encoded
	}

	const options: TextDocumentShowOptions = {};
	if (line) {
		const l = Math.max(Number(line) - 1, 0);
		const c = Math.max(Number(column ?? 1) - 1, 0);
		options.selection = new Range(l, c, l, c);
	}

	await commands.executeCommand(
		"vscode.open",
		Uri.joinPath(diagramUri, "..", path),
		options
	);
}
