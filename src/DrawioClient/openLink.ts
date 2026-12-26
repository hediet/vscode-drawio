import {
	commands,
	env,
	FileSystemError,
	FileType,
	Range,
	TextDocumentShowOptions,
	Uri,
	window,
	workspace,
} from "vscode";

/**
 * Opens a link that was clicked in the diagram at the given URI: relative
 * links are files next to the diagram and open in VS Code, optionally at a
 * position (`./file.txt:line:column`, one-based). Other links open with the
 * operating system. If that fails, it shows a message and does not reject.
 */
export async function openLink(href: string, diagramUri: Uri): Promise<void> {
	try {
		await tryOpenLink(href.trim(), diagramUri);
	} catch (e) {
		const reason = e instanceof Error ? e.message : e;

		window.showErrorMessage(
			// Messages show [text](url) as a link, but names are only text
			`Could not open the link: ${reason}`.replace(/\]\(/g, "] (")
		);
	}
}

async function tryOpenLink(href: string, diagramUri: Uri): Promise<void> {
	const [, path, line, column] = href
		.replace(/[?#][^]*$/, "")
		.match(/^([^]*?)(?::(\d+))?(?::(\d+))?$/)!;

	if (await isExternalLink(href, path, diagramUri)) {
		await env.openExternal(
			// Uri.parse reads links without a scheme as file: URIs
			Uri.parse(href.startsWith("//") ? `https:${href}` : href)
		);
		return;
	}

	if (!path) {
		return;
	}

	const uri = resolvePath(path, diagramUri);
	const type = await getFileType(uri);
	if (type === undefined) {
		throw new Error(`${workspace.asRelativePath(uri)} does not exist.`);
	}
	if (!(type & FileType.File)) {
		throw new Error(
			`${workspace.asRelativePath(uri)} is ${
				type & FileType.Directory ? "a folder" : "not a file"
			}.`
		);
	}

	const options: TextDocumentShowOptions = {};
	if (line) {
		const l = Math.max(Number(line) - 1, 0);
		const c = Math.max(Number(column ?? 1) - 1, 0);
		options.selection = new Range(l, c, l, c);
	}

	await commands.executeCommand("vscode.open", uri, options);
}

/**
 * Returns true for links with a scheme and absolute paths. The path is the link
 * without the position, as `file.txt:31` reads like a link with a scheme, too.
 */
async function isExternalLink(
	href: string,
	path: string,
	diagramUri: Uri
): Promise<boolean> {
	const external = /^([a-z][a-z0-9+.-]*:|[\/\\])/i;

	if (external.test(path) || !external.test(href)) {
		return external.test(path);
	}
	if (path.includes(".")) {
		return false;
	}

	// Either a file without an extension (Makefile:31) or, eg., tel:31
	try {
		const type = await getFileType(resolvePath(path, diagramUri));

		return type === undefined || !(type & FileType.File);
	} catch {
		// No files next to the diagram, eg. as it is not saved yet
		return true;
	}
}

function resolvePath(path: string, diagramUri: Uri): Uri {
	path = path.replace(/\\/g, "/");
	try {
		path = decodeURIComponent(path);
	} catch {
		// Not percent-encoded
	}

	// The old version in a diff is a git: URI, with its own path in the query
	if (diagramUri.scheme === "git") {
		diagramUri = diagramUri.with({ scheme: "file", query: "" });
	}

	return Uri.joinPath(diagramUri, "..", path);
}

async function getFileType(uri: Uri): Promise<FileType | undefined> {
	try {
		return (await workspace.fs.stat(uri)).type;
	} catch (e) {
		if (e instanceof FileSystemError && e.code === "FileNotFound") {
			return undefined;
		}
		throw e;
	}
}
