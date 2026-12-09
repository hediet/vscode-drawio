# VSDX exporter

`vsdx-export-core.js` is the VSDX (Visio) exporter of Draw.io, which Draw.io
removed after v26.0.16
([jgraph/drawio#4942](https://github.com/jgraph/drawio/issues/4942)), restored
and fixed by [draw2visio](https://github.com/KYBT-Consulting/draw2visio). Since
[#573](https://github.com/hediet/vscode-drawio/pull/573) it is the newer version
of the exporter of Draw.io, with the fixes of draw2visio written anew there
(among them the connectors that stay glued to their shapes in Visio, also to
groups and to shapes in groups). draw2visio took that version as its source and
keeps it with tests that export a diagram in the real Draw.io editor. It is
based on code Copyright (c) 2006-2017, JGraph Holdings Ltd, licensed under the
Apache License, Version 2.0, with modifications by KYBT Consulting (see the
[NOTICE](https://github.com/KYBT-Consulting/draw2visio/blob/master/NOTICE) of
draw2visio).

It defines `window.VsdxExport`, which `../vsdx-export.ts` calls. Its header
names the draw2visio commit it was built from. It keeps the two guards for
editors without a spinner or a graph handler (in `getGraphAttributes` and
`exportCurrentDiagrams`). Do not edit it here: change draw2visio's `src/`, run
`node scripts/build-plugin.js` there and copy its `dist/vsdx-export-core.js`
over this file.

The changes of [#575](https://github.com/hediet/vscode-drawio/pull/575), which
its header lists (connectors glued to groups and to shapes in groups, texts
without an empty run at the end), are not in draw2visio yet: until they are,
keep them when you copy a newer build over this file.
