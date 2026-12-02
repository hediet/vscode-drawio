// The webview of the view "Draw.io XML" (src/features/xmlView/DiagramXmlView.ts).
// It shows the XML of the Draw.io editor that the extension sends and sends
// edits back once the user pauses typing and the XML is well-formed.
(function () {
	"use strict";

	const vscode = acquireVsCodeApi();
	const { minimalEdit, mergeEdits, decideUpdate, getApplyError } =
		self.XmlViewTextSync;

	/** Pause in typing after which an edit is applied. */
	const applyDelayMs = 400;
	/** Pause in typing after which the view takes changes of the diagram. */
	const idleMs = 1500;

	const textarea = document.getElementById("xml");
	const statusEl = document.getElementById("status");
	const notesEl = document.getElementById("notes");
	const emptyEl = document.getElementById("empty");
	const discardButton = document.getElementById("discard");

	/** The diagram shown: { uri, readOnly }, or null. */
	let current = null;
	/** The text that the document has, as far as the view knows. */
	let confirmed = "";
	/** A newer text of the document that waits until the user pauses. */
	let deferred = null;
	let editTimer = null;
	let retryTimer = null;
	let lastInputAt = 0;
	let composing = false;
	let seq = 0;
	/** What the user should know about the edit sent last, shown with its result. */
	let editNotice = "";

	window.addEventListener("message", (event) => {
		const msg = event.data;
		switch (msg.type) {
			case "show":
				onShow(msg);
				break;
			case "empty":
				onEmpty(msg.message);
				break;
			case "applied":
				if (msg.seq === seq && !editTimer) {
					setStatus(
						editNotice ? "Applied. " + editNotice : "Applied.",
						!!editNotice
					);
				}
				break;
			case "applyFailed":
				if (msg.seq === seq) {
					setStatus("Not applied: " + msg.message, true);
				}
				break;
		}
	});

	textarea.addEventListener("input", () => {
		if (!current || current.readOnly) {
			return;
		}
		lastInputAt = Date.now();
		if (composing) {
			return;
		}
		scheduleEdit();
	});
	textarea.addEventListener("compositionstart", () => {
		composing = true;
	});
	textarea.addEventListener("compositionend", () => {
		composing = false;
		lastInputAt = Date.now();
		scheduleEdit();
	});
	textarea.addEventListener("blur", () => {
		flushEdit();
		scheduleDeferred(0);
	});
	textarea.addEventListener("keydown", (e) => {
		// Apply before VS Code saves the file.
		if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
			flushEdit();
		}
	});
	discardButton.addEventListener("click", () => {
		if (deferred) {
			clearTimeout(editTimer);
			editTimer = null;
			const msg = deferred;
			deferred = null;
			showText(msg, false);
		}
	});

	function scheduleEdit() {
		clearTimeout(editTimer);
		editTimer = setTimeout(flushEdit, applyDelayMs);
		setStatus("");
	}

	function flushEdit() {
		if (editTimer) {
			clearTimeout(editTimer);
			editTimer = null;
		}
		if (!current || current.readOnly) {
			return;
		}
		let text = textarea.value;
		if (text === confirmed) {
			return;
		}
		const error = getApplyError(text, parseXml);
		if (error) {
			setStatus("Not applied. " + error, true);
			return;
		}
		let notice = "";
		if (deferred) {
			// The document changed while the user typed.
			const merged = mergeEdits(confirmed, text, deferred.text);
			if (merged !== null && !getApplyError(merged, parseXml)) {
				replaceText(merged);
				text = merged;
			} else {
				// As an edit in a text editor, the edit replaces the document.
				notice =
					"The diagram changed while you typed here; your edit replaced that change.";
			}
			deferred = null;
			discardButton.hidden = true;
		}
		confirmed = text;
		seq++;
		editNotice = notice;
		vscode.postMessage({ type: "edit", uri: current.uri, text, seq });
		setStatus(notice ? "Applying… " + notice : "Applying…", !!notice);
	}

	function onShow(msg) {
		if (!current || current.uri !== msg.uri) {
			// Another diagram: send what was typed for the previous one first.
			flushEdit();
			clearTimeout(retryTimer);
			deferred = null;
			current = { uri: msg.uri, readOnly: msg.readOnly };
			showText(msg, true);
			return;
		}
		deferred = msg;
		scheduleDeferred(0);
	}

	function scheduleDeferred(delayMs) {
		clearTimeout(retryTimer);
		retryTimer = setTimeout(applyDeferred, delayMs);
	}

	function applyDeferred() {
		retryTimer = null;
		if (!deferred) {
			return;
		}
		const decision = decideUpdate(
			{
				hasFocus:
					document.hasFocus() && document.activeElement === textarea,
				msSinceInput: Date.now() - lastInputAt,
				pendingEdit: !!editTimer,
				composing,
				localText: textarea.value,
				confirmedText: confirmed,
			},
			idleMs
		);
		if (decision === "defer") {
			scheduleDeferred(300);
		} else if (decision === "conflict") {
			// Edits that cannot be applied yet, such as XML that is not
			// well-formed, stay and get the change of the document if they
			// touch other parts of the text.
			const merged = mergeEdits(confirmed, textarea.value, deferred.text);
			if (merged !== null) {
				const msg = deferred;
				deferred = null;
				replaceText(merged);
				confirmed = msg.text;
				renderNotes(msg.notes);
				return;
			}
			discardButton.hidden = false;
			setStatus(
				"The diagram changed. Your edit here is not applied yet.",
				true
			);
		} else {
			const msg = deferred;
			deferred = null;
			showText(msg, false);
		}
	}

	function showText(msg, isOtherDiagram) {
		current.readOnly = msg.readOnly;
		emptyEl.hidden = true;
		textarea.hidden = false;
		textarea.readOnly = msg.readOnly;
		discardButton.hidden = true;
		renderNotes(msg.notes);
		if (isOtherDiagram) {
			textarea.value = msg.text;
			textarea.setSelectionRange(0, 0);
			textarea.scrollTop = 0;
			textarea.scrollLeft = 0;
		} else {
			replaceText(msg.text);
		}
		confirmed = msg.text;
		setStatus(msg.readOnly ? "Read-only" : "");
	}

	/**
	 * Replaces only what changed, so that the cursor, the selection and the
	 * scroll position stay where they are.
	 */
	function replaceText(text) {
		const edit = minimalEdit(textarea.value, text);
		if (edit) {
			const top = textarea.scrollTop;
			const left = textarea.scrollLeft;
			textarea.setRangeText(edit.text, edit.start, edit.end, "preserve");
			textarea.scrollTop = top;
			textarea.scrollLeft = left;
		}
	}

	function onEmpty(message) {
		flushEdit();
		clearTimeout(retryTimer);
		current = null;
		deferred = null;
		confirmed = "";
		textarea.value = "";
		textarea.hidden = true;
		discardButton.hidden = true;
		emptyEl.hidden = false;
		emptyEl.textContent = message;
		renderNotes([]);
		setStatus("");
	}

	function renderNotes(notes) {
		notesEl.textContent = "";
		for (const note of notes || []) {
			const p = document.createElement("p");
			p.textContent = note;
			notesEl.appendChild(p);
		}
		notesEl.hidden = !notes || notes.length === 0;
	}

	function setStatus(text, isError) {
		statusEl.textContent = text;
		statusEl.classList.toggle("error", !!isError);
	}

	function parseXml(text) {
		const doc = new DOMParser().parseFromString(text, "application/xml");
		const error = doc.getElementsByTagName("parsererror")[0];
		if (!error) {
			return null;
		}
		const detail = /error on line \d+ at column \d+: [^\n]*/.exec(
			error.textContent || ""
		);
		return detail ? detail[0].trim() : "parse error";
	}

	vscode.postMessage({ type: "ready" });
})();
