# Draw.io VS Code Integration

[![](https://img.shields.io/twitter/follow/hediet_dev.svg?style=social)](https://twitter.com/intent/follow?screen_name=hediet_dev)

This unofficial extension integrates [Draw.io](https://app.diagrams.net/) (also known as [diagrams.net](https://www.diagrams.net/)) into VS Code.  
Mentioned in the official diagrams.net [blog](https://www.diagrams.net/blog/embed-diagrams-vscode).

## Features

-   Edit `.drawio`, `.dio`, `.drawio.svg` or `.drawio.png` files in the Draw.io editor.
    -   To create a new diagram, simply create an empty `*.drawio`, `*.drawio.svg` or `*.drawio.png` file and open it.
    -   `.drawio.svg` are valid `.svg` files that can be embedded in Github readme files! No export needed.
    -   `.drawio.png` are valid `.png` files! No export needed. You should use `.svg` though whenever possible - they look much better!
    -   To convert between different formats, use the `Draw.io: Convert To...` command.
-   `.drawio` files are plain XML: they diff cleanly in git, and AI assistants can read, edit and review diagram changes like any other code.
-   Uses an offline version of Draw.io by default.
-   Multiple Draw.io themes are available.
-   Use Liveshare to collaboratively edit a diagram with others.
-   Nodes/edges can be linked with code spans.

## Demo

![](./docs/demo.gif)


## Editing .drawio.svg/.drawio.png Files

You can directly edit and save `.drawio.svg` and `.drawio.png` files.
These files are perfectly valid svg/png-images that contain an embedded Draw.io diagram.
Whenever you edit such a file, the svg/png part of that file is kept up to date.

The logo of this extension is such a `.drawio.png` file that has been created with the extension itself!

![](./docs/drawio-png.gif)

If you want readable diffs, for your reviewers and your AI tools alike, prefer `.drawio` over `.drawio.png` diagrams.

## Collaboratively Edit Or Present Diagrams

With version 1.0 of this extension, extensive support for [VS Code Liveshare](https://visualstudio.microsoft.com/de/services/live-share/) has been added. You can now edit or present your Draw.io diagrams remotely, while seeing each participant's cursor and selection! This can be used for discussing, reviewing or brainstorming diagrams.
With Draw.io's freehand drawing tool and integrated LaTeX support, this extension becomes an advanced whiteboard solution that can be used for remote code interviews!

![](./docs/liveshare-demo.gif)

_Internally, this extension synchronizes Draw.io diagrams with text documents.
These text documents are shared by Liveshare. As Liveshare has no understanding of the text, modification conflicts might occur on simultaneous modifications._

## Code Link Feature

In the status bar, you can enable or disable the code link feature.
If it is enabled and you double click on a node whose label starts with `#`,
you will perform a workspace search for a symbol matching the rest of the label.

If you have a node labeled `#MyClass` and a class of name `MyClass`, you will jump to its source if you double click the node!

**Please note that you have to open at least one file of the project that contains the symbol.**
Otherwise, VS Code will not consider this project when searching for symbols.
This file itself does not have to contain the symbol though.

Thanks to my latest github sponsors, this feature is open source and freely available now.

_TIP_: If you open the draw.io editor to the right side (i.e. the second editor column) and navigate to a symbol,
the diagram will stay visible.

![](./docs/demo-code-link.gif)

## Themes

<details>
    <summary><b>Available Draw.io Themes</b></summary>
    <!-- Please use HTML syntax here so that it works for Github and mkdocs -->
    <ul>
        <li><p>Theme "atlas"</p><img src="docs/theme-atlas.png" alt="atlas" width="800"></li>
        <li><p>Theme "Kennedy"</p><img src="docs/theme-Kennedy.png" alt="Kennedy" width="800"></li>
        <li><p>Theme "min"</p><img src="docs/theme-min.png" alt="min" width="800"</li>
        <li><p>Theme "dark"</p><img src="docs/theme-dark.png" alt="dark" width="800"></li>
        <li><p>Theme "fusion" (Beta, online Draw.io only)</p><img src="docs/theme-fusion.png" alt="fusion" width="800"></li>
    </ul>
</details>

Choose the theme with the `hediet.vscode-drawio.theme` setting or the `Draw.io: Change Theme` command: `auto`, `fusion`, `kennedy` (the default), `min`, `simple` or `sketch`. The inline Markdown editors use the same setting.

`fusion` is the new look of Draw.io's Simple theme. It works only with the online version of Draw.io at embed.diagrams.net (the default `hediet.vscode-drawio.online-url`): turn off `hediet.vscode-drawio.offline` (_Use Offline Mode_) to use it. The bundled Draw.io, like other builds of the public Draw.io repository, does not contain Fusion yet and opens `simple` instead. So the settings label it _fusion (online version only)_, `Draw.io: Change Theme` marks it with ⊘ as online only in offline mode and does not apply it there, and an editor that opens it in offline mode says once that it opens `simple`.

## Associate `.svg` Files With The Draw.io Editor

By default, this extension only handles `*.drawio.svg` files.
Add this to your VS Code `settings.json` file if you want to associate it with `.svg` files:

```json
"workbench.editorAssociations": {
    "*.svg": "hediet.vscode-drawio-text",
}
```

You won't be able to edit arbitrary SVG files though - only those that have been created with Draw.io or this extension!

## Light and Dark `.drawio.svg` Files

By default, `.drawio.svg` files are saved with light colors, whatever theme the editor uses.
Set `hediet.vscode-drawio.svgAppearance` to `auto` to make them adapt to the color scheme of the page that shows them, for example a README on GitHub in dark mode, or to `dark` to always save them with dark colors.
The setting applies the next time a diagram is saved. Add it to the workspace settings so that everyone on a team saves the same file.

## Draw.io Configuration

The `hediet.vscode-drawio.config` setting holds options of the [Draw.io configuration](https://www.drawio.com/doc/faq/configure-diagram-editor), for example to scroll with the mouse wheel instead of zooming:

```json
"hediet.vscode-drawio.config": {
    "zoomWheel": false
}
```

Options that have a setting of their own, such as `hediet.vscode-drawio.customFonts`, win over the same option in this setting if they are set in the same or a more specific scope (the workspace settings win over the user settings).
The inline Markdown editors use the setting too, except the options that they set themselves, such as their styles and scrolling: the mouse wheel over an inline diagram always scrolls the document.

In newer Draw.io versions, you can also select _Extras > Configuration_ in the editor to change the options, for example _Zoom with Mouse Wheel_.
The dialog stores them in your user settings, in this setting or in the setting of their own.
API keys of the AI options (`gptApiKey`, `geminiApiKey` and `claudeApiKey`) are stored in the secret storage of VS Code instead, and keys in the settings move there when you apply the dialog.
Options that the workspace settings set are not shown in the dialog, as they win over your user settings; change them in the workspace settings.

## Ctrl+Tab and Your Keybindings

In the offline Draw.io editor, `Ctrl+Tab` and `Ctrl+Shift+Tab` run your keybindings, as in any other editor.
In the online editor and the Draw.io editors in Markdown files, VS Code does not see the keys, so the extension runs a command for these chords: VS Code's default one, or the one you set in `hediet.vscode-drawio.ctrlTabCommands`, for example:

```json
"hediet.vscode-drawio.ctrlTabCommands": {
    "ctrl+tab": "workbench.action.nextEditor",
    "ctrl+shift+tab": "workbench.action.previousEditor"
}
```

## Inline Diagrams in VS Code's Markdown Editor (Experimental, Insiders only)

VS Code Insiders ships an experimental WYSIWYG Markdown editor (`View: Reopen Editor With... > Markdown Editor`).
In that editor, every fenced code block tagged `drawio` is replaced by a live, resizable Draw.io editor:

````markdown
```drawio
<mxfile>...</mxfile>
```
````

Edits are written straight back into the fenced block, so the Markdown file stays the single source of truth and undo/redo, dirty state and hot exit keep working.
The block attributes of the inline editor are honored: `locked` makes a block read-only and `height=N` fixes its height, e.g. ```` ```drawio locked height=300 ````.
The Markdown editor's own lock toggle also puts the diagrams into read-only mode.

Notes:

-   VS Code's contribution point for this is experimental and only exists in Insiders builds; in stable VS Code (and in the regular Markdown preview) the fence is shown as text or rendered by the preview plugin as before.
-   Dynamic providers only run in trusted workspaces.
-   Settings that are baked into the editor (theme, appearance, custom libraries, fonts, ...) apply the next time the Markdown editor is opened.
-   Draw.io plugins are not loaded into the inline editors.

## Editing the Diagram and its XML Side by Side

You can open the same `*.drawio` file with the Draw.io editor and as xml file.
They are synchronized, so you can switch between them as you like it.
This is super practical if you want to use find/replace to rename text or other features of VS Code to speed up your diagram creation/edit process.
Use the `View: Reopen Editor With...` command to toggle between the text or the Draw.io editor. You can open multiple editors for the same file.
This does not make much sense for SVG files though, as the draw.io diagram is stored in its metadata.

The same goes for AI assistants: the file is a visual diagram for you and plain text for your agent.
When an agent edits the XML, the change shows up in the open diagram right away, and in a pull request it can read the diff of a diagram (an added node, a changed connection, a new label) and act on it just like it would on code.

![](./docs/drawio-xml.gif)

### The Draw.io XML View

A text editor next to the diagram adds an entry to the navigation history each time you switch between the two, so _Go Back_ steps through them instead of returning to your code.
The view _Draw.io XML_ avoids that, as it is a view in the panel and not an editor.
Show it with the button in the title bar of a Draw.io editor, which hides it again, with _Show Diagram XML_ in the menu of the editor's tab or in the _Extras_ menu of Draw.io (not in the Draw.io Inline Editor), with `Draw.io: Show Diagram XML` or the setting `hediet.vscode-drawio.xmlView`, and drag it to a side bar if you like.

-   It shows the XML of the active Draw.io editor, also of the _Draw.io Inline Editor_, follows you to other diagrams and updates as the diagram changes.
-   The XML of `.drawio` files can be edited there. An edit is applied once you pause typing and the XML is well-formed. Changes of the diagram wait while you type, and are merged with your edit if they are in other parts of the XML.
-   Compressed pages are shown decompressed and XML on one line is indented; an edit saves the XML as the view shows it.
-   The XML of `.drawio.svg` and `.drawio.png` files is read-only there.

## Exporting Diagrams From Other Extensions

Other extensions, keybindings and automations can export a diagram file to SVG, PNG, `.drawio` or Visio (`.vsdx`) without opening it and without prompts:

```ts
const uri = await vscode.commands.executeCommand("hediet.vscode-drawio.export", {
	source: "diagrams/architecture.drawio",
	destination: "public/diagrams/architecture.svg", // optional
	format: "svg", // optional: "svg", "png", "drawio" or "vsdx"
	overwrite: true, // optional, defaults to false
});
```

-   `source` and `destination` are a `Uri`, a URI string, an absolute path or a path relative to the first workspace folder. Missing folders are created.
-   Without `destination`, the export is written next to the source (`architecture.drawio` → `architecture.svg`). Without `format`, it is taken from the extension of `destination`, else SVG.
-   The saved file is exported, with the first page for multi-page diagrams (all pages for `vsdx`). It is briefly rendered in a temporary editor tab that closes again.
-   `vsdx` needs the offline version of Draw.io (`hediet.vscode-drawio.offline`, the default).
-   The command resolves to the `Uri` of the written file and rejects with the reason if the export fails, e.g. because the destination exists and `overwrite` is not set.

Without arguments, the command is `Draw.io: Export To...`, which asks for the format and file of the diagram in the active editor.

## Building and Debugging

The extension is built with Node.js 22 and Yarn 1.x. The Draw.io editor is included as a Git submodule, so initialize it after cloning and install the locked dependencies:

```sh
git submodule update --init --recursive
yarn install --frozen-lockfile
```

Run the unit tests and a production build with:

```sh
yarn test-unit
yarn build
```

To develop the extension, start the webpack watcher and then press F5 in VS Code with the **Extension (dev)** launch configuration:

```sh
yarn dev
```

If you change the custom Draw.io plugins, also run `yarn dev-drawio-plugins` in a separate terminal.

## Contributors

-   Henning Dieterichs, [hediet](https://github.com/hediet) on Github (Main Contributor / Author)
-   Vincent Rouillé, [Speedy37](https://github.com/Speedy37) on Github

## See Also / Similar Extensions

-   [Draw.io](https://app.diagrams.net/) - This extension relies on the giant work of Draw.io. Their embedding feature enables this extension! This extension bundles a recent version of Draw.io.
-   [vscode-drawio](https://github.com/eightHundreds/vscode-drawio) by eightHundreds.
