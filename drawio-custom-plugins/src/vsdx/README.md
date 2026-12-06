# VSDX exporter

`vsdx-export-core.js` is the VSDX (Visio) exporter of Draw.io, which Draw.io
removed after v26.0.16
([jgraph/drawio#4942](https://github.com/jgraph/drawio/issues/4942)), restored
and fixed by [draw2visio](https://github.com/KYBT-Consulting/draw2visio). This
version is built from a newer version of the exporter of Draw.io, which has
the fixes of draw2visio, written anew there (among them the connectors that
stay glued to their shapes in Visio, also to groups and to shapes in groups);
its header lists the changes. It is based on code Copyright (c) 2006-2017,
JGraph Holdings Ltd, licensed under the Apache License, Version 2.0, with
modifications by KYBT Consulting (see the NOTICE of draw2visio in its header).

It defines `window.VsdxExport`, which `../vsdx-export.ts` calls. It is
generated: `VsdxExport.js` and `mxVsdxCanvas2D.js` of the exporter in one
closure, as draw2visio's `scripts/build-plugin.js` writes it, with two guards
for editors without a spinner or a graph handler (in `getGraphAttributes` and
`exportCurrentDiagrams`). Fix the exporter in its sources and rebuild this
file rather than editing it here.
