// Pure helpers of the XML view's webview (media/xml-view/xmlView.js), kept
// apart from the DOM code so that test/xml-view/xmlView.test.js can test them.
(function (root) {
	"use strict";

	/**
	 * The smallest single replacement that turns oldText into newText:
	 * the common prefix and suffix stay, the rest is replaced.
	 * Returns null if the texts are equal.
	 */
	function minimalEdit(oldText, newText) {
		if (oldText === newText) {
			return null;
		}
		const minLength = Math.min(oldText.length, newText.length);
		let start = 0;
		while (
			start < minLength &&
			oldText.charCodeAt(start) === newText.charCodeAt(start)
		) {
			start++;
		}
		let oldEnd = oldText.length;
		let newEnd = newText.length;
		while (
			oldEnd > start &&
			newEnd > start &&
			oldText.charCodeAt(oldEnd - 1) === newText.charCodeAt(newEnd - 1)
		) {
			oldEnd--;
			newEnd--;
		}
		return { start, end: oldEnd, text: newText.slice(start, newEnd) };
	}

	/**
	 * Where an offset (a cursor) ends up after an edit from minimalEdit, as
	 * textarea.setRangeText(..., "preserve") moves the selection: before the
	 * edit it stays, after it moves with the text, inside it goes to its start.
	 */
	function mapOffset(offset, edit) {
		if (!edit || offset <= edit.start) {
			return offset;
		}
		if (offset >= edit.end) {
			return offset + edit.text.length - (edit.end - edit.start);
		}
		return edit.start;
	}

	/**
	 * Combines the user's edit (base → local) with a change of the document
	 * (base → remote) when they touch different parts of the text.
	 * Returns null when they overlap.
	 */
	function mergeEdits(base, local, remote) {
		const mine = minimalEdit(base, local);
		const theirs = minimalEdit(base, remote);
		if (!mine) {
			return remote;
		}
		if (!theirs || local === remote) {
			return local;
		}
		const apply = (first, second) =>
			base.slice(0, first.start) +
			first.text +
			base.slice(first.end, second.start) +
			second.text +
			base.slice(second.end);
		// Changes that touch each other overlap, as for git.
		if (mine.end < theirs.start) {
			return apply(mine, theirs);
		}
		if (theirs.end < mine.start) {
			return apply(theirs, mine);
		}
		return null;
	}

	/**
	 * Whether the view may replace its text with a newer one from the document:
	 * - "defer" while the user types or an edit of theirs waits to be sent,
	 * - "conflict" when the text has edits that were not applied (such as XML
	 *   that is not well-formed), which replacing it would throw away,
	 * - "apply" otherwise.
	 */
	function decideUpdate(state, idleMs) {
		if (state.pendingEdit || state.composing) {
			return "defer";
		}
		if (state.hasFocus && state.msSinceInput < idleMs) {
			return "defer";
		}
		if (state.localText !== state.confirmedText) {
			return "conflict";
		}
		return "apply";
	}

	/**
	 * Why the text cannot be applied to the diagram, or null if it can.
	 * parseXml(text) returns the parse error of the text or null.
	 */
	function getApplyError(text, parseXml) {
		if (!text.trim()) {
			return "The XML is empty.";
		}
		const error = parseXml(text);
		if (error) {
			return "The XML is not well-formed: " + error;
		}
		const rootMatch =
			/^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<([A-Za-z_][\w.-]*)/.exec(
				text
			);
		const rootName = rootMatch ? rootMatch[1] : "";
		if (rootName !== "mxfile" && rootName !== "mxGraphModel") {
			return "The root element must be <mxfile> or <mxGraphModel>.";
		}
		return null;
	}

	const api = {
		minimalEdit,
		mapOffset,
		mergeEdits,
		decideUpdate,
		getApplyError,
	};
	root.XmlViewTextSync = api;
	if (typeof module === "object" && module.exports) {
		module.exports = api;
	}
})(typeof self !== "undefined" ? self : this);
