# VSDX exporter

`vsdx-export-core.js` is the VSDX (Visio) exporter of Draw.io, which Draw.io
removed after v26.0.16
([jgraph/drawio#4942](https://github.com/jgraph/drawio/issues/4942)), restored
and fixed by [draw2visio](https://github.com/KYBT-Consulting/draw2visio). Its
header names the draw2visio commit it was built from. It is based on code
Copyright (c) 2006-2017, JGraph Holdings Ltd, licensed under the Apache License,
Version 2.0.

It defines `window.VsdxExport`, which `../vsdx-export.ts` calls. Do not edit it
here: change draw2visio, run `node scripts/build-plugin.js` there and copy its
`dist/vsdx-export-core.js` over this file.
