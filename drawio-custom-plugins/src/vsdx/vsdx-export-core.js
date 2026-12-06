/**
 * VSDX (Visio) exporter of draw.io, restored and fixed by draw2visio
 * (https://github.com/KYBT-Consulting/draw2visio, commit d3a92f8).
 *
 * Changed for vscode-drawio (December 2026): this file is no longer the
 * output of draw2visio's scripts/build-plugin.js. It is built the same way
 * (VsdxExport.js and mxVsdxCanvas2D.js in one closure) from a newer version
 * of the VSDX exporter of draw.io, which has the fixes of draw2visio,
 * written anew there:
 * - shapes are written in the order in which draw.io paints them (the
 *   layers and their children, also with numeric cell IDs), so that shapes
 *   sent to the back stay behind; hidden layers are left out without
 *   shifting the layer of the shapes after them, and every shape ID stays
 *   below 2^32
 * - labels and text of shapes (alignment, fonts, bold, paragraphs, text
 *   backgrounds, rotated and flipped shapes), font colors in dark mode,
 *   colors of the parts of shapes and stencils, rounding, opacity, more
 *   arrows and dashes, tables, images, unique page names, pages with
 *   negative coordinates, and glue only to exported shapes, at the shape
 *   that draw.io paints (the group of a collapsed group)
 * - connectors as 1-D shapes whose ends, bends and labels follow their
 *   shapes in Visio (bends and labels far off a tiny span keep their
 *   place), connectors in groups in the coordinates of the group, curved
 *   (curved=1) and Bezier (bezier=1) connectors as draw.io paints them,
 *   ends at fixed points glued to Connection rows of the points that edges
 *   use (BeginX/EndX PAR(PNT(...)), ToPart 100+), the other ends dynamic
 *   glue, connectors glued to the outer shape of a group, label text blocks
 *   at the anchor of draw.io in the size of the text in Visio's fonts, and
 *   shapes with direction north or south in their own frame
 * - connectors glued to shapes in groups and to groups follow them in
 *   Visio: a glued member of a group and a glued group are placeable
 *   (ObjType 1), every group above a glued member or a glued connector
 *   has ObjType 8 (9 for both), and connectors in groups keep ObjType 2
 *   (routable) of their master
 * - texts end without an empty run (a cp marker and a Character row
 *   without text), which Visio warned about on open
 * - for vscode-drawio: editors without a spinner or a graph handler export
 *   as well
 *
 * Based on the VSDX exporter of draw.io, Copyright (c) 2006-2017, JGraph Holdings Ltd,
 * licensed under the Apache License, Version 2.0.
 *
 * NOTICE of draw2visio:
 * draw2visio
 * Copyright 2026 KYBT Consulting
 *
 * This product includes the VSDX exporter of draw.io (src/VsdxExport.js,
 * src/mxVsdxCanvas2D.js), Copyright (c) 2006-2017, JGraph Holdings Ltd,
 * licensed under the Apache License, Version 2.0, with modifications by
 * KYBT Consulting.
 *
 * Defines window.VsdxExport and window.mxVsdxCanvas2D. Needs the draw.io editor
 * (mxGraph, EditorUi) and JSZip.
 */
(function() {
/**
 * Export mxFile as Vsdx file
 */
function VsdxExport(editorUi)
{
	var that = this;
	
	var vsdxCanvas = new mxVsdxCanvas2D();
	
	var idsMap = {};
	var idsCounter = 1;
	/**
	 * Fill the required files in vsdx format which are constants in our exporter
	 * @param zip JSZip of vsdx file
	 * @param pageCount The number of pages in the mxFile
	 */
	function createVsdxSkeleton(zip, pageCount)
	{
		var files = {
			"[Content_Types].xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns='http://schemas.openxmlformats.org/package/2006/content-types'><Default Extension='png' ContentType='image/png'/><Default Extension='jpg' ContentType='image/jpeg'/><Default Extension='jpeg' ContentType='image/jpeg'/><Default Extension='svg' ContentType='image/svg+xml'/><Default Extension='bmp' ContentType='image/bmp'/><Default Extension='gif' ContentType='image/gif'/><Default Extension='emf' ContentType='image/x-emf' /><Default Extension='rels' ContentType='application/vnd.openxmlformats-package.relationships+xml' /><Default Extension='xml' ContentType='application/xml' /><Override PartName='/docProps/app.xml' ContentType='application/vnd.openxmlformats-officedocument.extended-properties+xml' /><Override PartName='/docProps/core.xml' ContentType='application/vnd.openxmlformats-package.core-properties+xml' /><Override PartName='/docProps/custom.xml' ContentType='application/vnd.openxmlformats-officedocument.custom-properties+xml' /><Override PartName='/visio/document.xml' ContentType='application/vnd.ms-visio.drawing.main+xml' /><Override PartName='/visio/masters/masters.xml' ContentType='application/vnd.ms-visio.masters+xml' /><Override PartName='/visio/masters/master1.xml' ContentType='application/vnd.ms-visio.master+xml'/><Override PartName='/visio/pages/page1.xml' ContentType='application/vnd.ms-visio.page+xml' /><Override PartName='/visio/pages/pages.xml' ContentType='application/vnd.ms-visio.pages+xml' /><Override PartName='/visio/windows.xml' ContentType='application/vnd.ms-visio.windows+xml' /></Types>",
			"_rels/.rels" : "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties' Target='docProps/core.xml' /><Relationship Id='rId2' Type='http://schemas.microsoft.com/visio/2010/relationships/document' Target='visio/document.xml' /><Relationship Id='rId3' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties' Target='docProps/custom.xml' /><Relationship Id='rId4' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties' Target='docProps/app.xml' /></Relationships>",
			"docProps/app.xml" :  "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Properties xmlns='http://schemas.openxmlformats.org/officeDocument/2006/extended-properties' xmlns:vt='http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes'><Application>Microsoft Visio</Application><AppVersion>15.0000</AppVersion><Template /><Manager /><Company /><HyperlinkBase /></Properties>",
			"docProps/core.xml" : "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><cp:coreProperties xmlns:cp='http://schemas.openxmlformats.org/package/2006/metadata/core-properties' xmlns:dc='http://purl.org/dc/elements/1.1/' xmlns:dcterms='http://purl.org/dc/terms/' xmlns:dcmitype='http://purl.org/dc/dcmitype/' xmlns:xsi='http://www.w3.org/2001/XMLSchema-instance'><dc:title /><dc:subject /><dc:creator /><cp:keywords /><dc:description /><cp:category /><dc:language>en-US</dc:language></cp:coreProperties>",
			"docProps/custom.xml" : "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Properties xmlns='http://schemas.openxmlformats.org/officeDocument/2006/custom-properties' xmlns:vt='http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes' />",
			"visio/document.xml": "<?xml version='1.0' encoding='utf-8' ?><VisioDocument xmlns='http://schemas.microsoft.com/office/visio/2012/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xml:space='preserve'><DocumentSettings TopPage='0' DefaultTextStyle='3' DefaultLineStyle='3' DefaultFillStyle='3' DefaultGuideStyle='4'><GlueSettings>9</GlueSettings><SnapSettings>65847</SnapSettings><SnapExtensions>34</SnapExtensions><SnapAngles/><DynamicGridEnabled>1</DynamicGridEnabled><ProtectStyles>0</ProtectStyles><ProtectShapes>0</ProtectShapes><ProtectMasters>0</ProtectMasters><ProtectBkgnds>0</ProtectBkgnds></DocumentSettings><Colors><ColorEntry IX='24' RGB='#000000'/><ColorEntry IX='25' RGB='#FFFFFF'/><ColorEntry IX='26' RGB='#FF0000'/><ColorEntry IX='27' RGB='#00FF00'/><ColorEntry IX='28' RGB='#0000FF'/><ColorEntry IX='29' RGB='#FFFF00'/><ColorEntry IX='30' RGB='#FF00FF'/><ColorEntry IX='31' RGB='#00FFFF'/><ColorEntry IX='32' RGB='#800000'/><ColorEntry IX='33' RGB='#008000'/><ColorEntry IX='34' RGB='#000080'/><ColorEntry IX='35' RGB='#808000'/><ColorEntry IX='36' RGB='#800080'/><ColorEntry IX='37' RGB='#008080'/><ColorEntry IX='38' RGB='#C0C0C0'/><ColorEntry IX='39' RGB='#E6E6E6'/><ColorEntry IX='40' RGB='#CDCDCD'/><ColorEntry IX='41' RGB='#B3B3B3'/><ColorEntry IX='42' RGB='#9A9A9A'/><ColorEntry IX='43' RGB='#808080'/><ColorEntry IX='44' RGB='#666666'/><ColorEntry IX='45' RGB='#4D4D4D'/><ColorEntry IX='46' RGB='#333333'/><ColorEntry IX='47' RGB='#1A1A1A'/><ColorEntry IX='48' RGB='#7F7F7F'/><ColorEntry IX='49' RGB='#99004D'/><ColorEntry IX='50' RGB='#FF0080'/><ColorEntry IX='51' RGB='#CC0066'/></Colors><FaceNames><FaceName NameU='Calibri' UnicodeRanges='-536859905 -1073732485 9 0' CharSets='536871423 0' Panose='2 15 5 2 2 2 4 3 2 4' Flags='325'/></FaceNames><StyleSheets><StyleSheet ID='0' NameU='No Style' IsCustomNameU='1' Name='No Style' IsCustomName='1'><Cell N='EnableLineProps' V='1'/><Cell N='EnableFillProps' V='1'/><Cell N='EnableTextProps' V='1'/><Cell N='HideForApply' V='0'/><Cell N='LineWeight' V='0.01041666666666667'/><Cell N='LineColor' V='0'/><Cell N='LinePattern' V='1'/><Cell N='Rounding' V='0'/><Cell N='EndArrowSize' V='2'/><Cell N='BeginArrow' V='0'/><Cell N='EndArrow' V='0'/><Cell N='LineCap' V='0'/><Cell N='BeginArrowSize' V='2'/><Cell N='LineColorTrans' V='0'/><Cell N='CompoundType' V='0'/><Cell N='FillForegnd' V='1'/><Cell N='FillBkgnd' V='0'/><Cell N='FillPattern' V='1'/><Cell N='ShdwForegnd' V='0'/><Cell N='ShdwPattern' V='0'/><Cell N='FillForegndTrans' V='0'/><Cell N='FillBkgndTrans' V='0'/><Cell N='ShdwForegndTrans' V='0'/><Cell N='ShapeShdwType' V='0'/><Cell N='ShapeShdwOffsetX' V='0'/><Cell N='ShapeShdwOffsetY' V='0'/><Cell N='ShapeShdwObliqueAngle' V='0'/><Cell N='ShapeShdwScaleFactor' V='1'/><Cell N='ShapeShdwBlur' V='0'/><Cell N='ShapeShdwShow' V='0'/><Cell N='LeftMargin' V='0'/><Cell N='RightMargin' V='0'/><Cell N='TopMargin' V='0'/><Cell N='BottomMargin' V='0'/><Cell N='VerticalAlign' V='1'/><Cell N='TextBkgnd' V='0'/><Cell N='DefaultTabStop' V='0.5'/><Cell N='TextDirection' V='0'/><Cell N='TextBkgndTrans' V='0'/><Cell N='LockWidth' V='0'/><Cell N='LockHeight' V='0'/><Cell N='LockMoveX' V='0'/><Cell N='LockMoveY' V='0'/><Cell N='LockAspect' V='0'/><Cell N='LockDelete' V='0'/><Cell N='LockBegin' V='0'/><Cell N='LockEnd' V='0'/><Cell N='LockRotate' V='0'/><Cell N='LockCrop' V='0'/><Cell N='LockVtxEdit' V='0'/><Cell N='LockTextEdit' V='0'/><Cell N='LockFormat' V='0'/><Cell N='LockGroup' V='0'/><Cell N='LockCalcWH' V='0'/><Cell N='LockSelect' V='0'/><Cell N='LockCustProp' V='0'/><Cell N='LockFromGroupFormat' V='0'/><Cell N='LockThemeColors' V='0'/><Cell N='LockThemeEffects' V='0'/><Cell N='LockThemeConnectors' V='0'/><Cell N='LockThemeFonts' V='0'/><Cell N='LockThemeIndex' V='0'/><Cell N='LockReplace' V='0'/><Cell N='LockVariation' V='0'/><Cell N='NoObjHandles' V='0'/><Cell N='NonPrinting' V='0'/><Cell N='NoCtlHandles' V='0'/><Cell N='NoAlignBox' V='0'/><Cell N='UpdateAlignBox' V='0'/><Cell N='HideText' V='0'/><Cell N='DynFeedback' V='0'/><Cell N='GlueType' V='0'/><Cell N='WalkPreference' V='0'/><Cell N='BegTrigger' V='0' F='No Formula'/><Cell N='EndTrigger' V='0' F='No Formula'/><Cell N='ObjType' V='0'/><Cell N='Comment' V=''/><Cell N='IsDropSource' V='0'/><Cell N='NoLiveDynamics' V='0'/><Cell N='LocalizeMerge' V='0'/><Cell N='NoProofing' V='0'/><Cell N='Calendar' V='0'/><Cell N='LangID' V='en-US'/><Cell N='ShapeKeywords' V=''/><Cell N='DropOnPageScale' V='1'/><Cell N='TheData' V='0' F='No Formula'/><Cell N='TheText' V='0' F='No Formula'/><Cell N='EventDblClick' V='0' F='No Formula'/><Cell N='EventXFMod' V='0' F='No Formula'/><Cell N='EventDrop' V='0' F='No Formula'/><Cell N='EventMultiDrop' V='0' F='No Formula'/><Cell N='HelpTopic' V=''/><Cell N='Copyright' V=''/><Cell N='LayerMember' V=''/><Cell N='XRulerDensity' V='32'/><Cell N='YRulerDensity' V='32'/><Cell N='XRulerOrigin' V='0'/><Cell N='YRulerOrigin' V='0'/><Cell N='XGridDensity' V='8'/><Cell N='YGridDensity' V='8'/><Cell N='XGridSpacing' V='0'/><Cell N='YGridSpacing' V='0'/><Cell N='XGridOrigin' V='0'/><Cell N='YGridOrigin' V='0'/><Cell N='Gamma' V='1'/><Cell N='Contrast' V='0.5'/><Cell N='Brightness' V='0.5'/><Cell N='Sharpen' V='0'/><Cell N='Blur' V='0'/><Cell N='Denoise' V='0'/><Cell N='Transparency' V='0'/><Cell N='SelectMode' V='1'/><Cell N='DisplayMode' V='2'/><Cell N='IsDropTarget' V='0'/><Cell N='IsSnapTarget' V='1'/><Cell N='IsTextEditTarget' V='1'/><Cell N='DontMoveChildren' V='0'/><Cell N='ShapePermeableX' V='0'/><Cell N='ShapePermeableY' V='0'/><Cell N='ShapePermeablePlace' V='0'/><Cell N='Relationships' V='0'/><Cell N='ShapeFixedCode' V='0'/><Cell N='ShapePlowCode' V='0'/><Cell N='ShapeRouteStyle' V='0'/><Cell N='ShapePlaceStyle' V='0'/><Cell N='ConFixedCode' V='0'/><Cell N='ConLineJumpCode' V='0'/><Cell N='ConLineJumpStyle' V='0'/><Cell N='ConLineJumpDirX' V='0'/><Cell N='ConLineJumpDirY' V='0'/><Cell N='ShapePlaceFlip' V='0'/><Cell N='ConLineRouteExt' V='0'/><Cell N='ShapeSplit' V='0'/><Cell N='ShapeSplittable' V='0'/><Cell N='DisplayLevel' V='0'/><Cell N='ResizePage' V='0'/><Cell N='EnableGrid' V='0'/><Cell N='DynamicsOff' V='0'/><Cell N='CtrlAsInput' V='0'/><Cell N='AvoidPageBreaks' V='0'/><Cell N='PlaceStyle' V='0'/><Cell N='RouteStyle' V='0'/><Cell N='PlaceDepth' V='0'/><Cell N='PlowCode' V='0'/><Cell N='LineJumpCode' V='1'/><Cell N='LineJumpStyle' V='0'/><Cell N='PageLineJumpDirX' V='0'/><Cell N='PageLineJumpDirY' V='0'/><Cell N='LineToNodeX' V='0.125'/><Cell N='LineToNodeY' V='0.125'/><Cell N='BlockSizeX' V='0.25'/><Cell N='BlockSizeY' V='0.25'/><Cell N='AvenueSizeX' V='0.375'/><Cell N='AvenueSizeY' V='0.375'/><Cell N='LineToLineX' V='0.125'/><Cell N='LineToLineY' V='0.125'/><Cell N='LineJumpFactorX' V='0.66666666666667'/><Cell N='LineJumpFactorY' V='0.66666666666667'/><Cell N='LineAdjustFrom' V='0'/><Cell N='LineAdjustTo' V='0'/><Cell N='PlaceFlip' V='0'/><Cell N='LineRouteExt' V='0'/><Cell N='PageShapeSplit' V='0'/><Cell N='PageLeftMargin' V='0.25'/><Cell N='PageRightMargin' V='0.25'/><Cell N='PageTopMargin' V='0.25'/><Cell N='PageBottomMargin' V='0.25'/><Cell N='ScaleX' V='1'/><Cell N='ScaleY' V='1'/><Cell N='PagesX' V='1'/><Cell N='PagesY' V='1'/><Cell N='CenterX' V='0'/><Cell N='CenterY' V='0'/><Cell N='OnPage' V='0'/><Cell N='PrintGrid' V='0'/><Cell N='PrintPageOrientation' V='1'/><Cell N='PaperKind' V='1'/><Cell N='PaperSource' V='7'/><Cell N='QuickStyleLineColor' V='100'/><Cell N='QuickStyleFillColor' V='100'/><Cell N='QuickStyleShadowColor' V='100'/><Cell N='QuickStyleFontColor' V='100'/><Cell N='QuickStyleLineMatrix' V='100'/><Cell N='QuickStyleFillMatrix' V='100'/><Cell N='QuickStyleEffectsMatrix' V='100'/><Cell N='QuickStyleFontMatrix' V='100'/><Cell N='QuickStyleType' V='0'/><Cell N='QuickStyleVariation' V='0'/><Cell N='LineGradientDir' V='0'/><Cell N='LineGradientAngle' V='1.5707963267949'/><Cell N='FillGradientDir' V='0'/><Cell N='FillGradientAngle' V='1.5707963267949'/><Cell N='LineGradientEnabled' V='0'/><Cell N='FillGradientEnabled' V='0'/><Cell N='RotateGradientWithShape' V='1'/><Cell N='UseGroupGradient' V='0'/><Cell N='BevelTopType' V='0'/><Cell N='BevelTopWidth' V='0'/><Cell N='BevelTopHeight' V='0'/><Cell N='BevelBottomType' V='0'/><Cell N='BevelBottomWidth' V='0'/><Cell N='BevelBottomHeight' V='0'/><Cell N='BevelDepthColor' V='1'/><Cell N='BevelDepthSize' V='0'/><Cell N='BevelContourColor' V='0'/><Cell N='BevelContourSize' V='0'/><Cell N='BevelMaterialType' V='0'/><Cell N='BevelLightingType' V='0'/><Cell N='BevelLightingAngle' V='0'/><Cell N='RotationXAngle' V='0'/><Cell N='RotationYAngle' V='0'/><Cell N='RotationZAngle' V='0'/><Cell N='RotationType' V='0'/><Cell N='Perspective' V='0'/><Cell N='DistanceFromGround' V='0'/><Cell N='KeepTextFlat' V='0'/><Cell N='ReflectionTrans' V='0'/><Cell N='ReflectionSize' V='0'/><Cell N='ReflectionDist' V='0'/><Cell N='ReflectionBlur' V='0'/><Cell N='GlowColor' V='1'/><Cell N='GlowColorTrans' V='0'/><Cell N='GlowSize' V='0'/><Cell N='SoftEdgesSize' V='0'/><Cell N='SketchSeed' V='0'/><Cell N='SketchEnabled' V='0'/><Cell N='SketchAmount' V='5'/><Cell N='SketchLineWeight' V='0.04166666666666666' U='PT'/><Cell N='SketchLineChange' V='0.14'/><Cell N='SketchFillChange' V='0.1'/><Cell N='ColorSchemeIndex' V='0'/><Cell N='EffectSchemeIndex' V='0'/><Cell N='ConnectorSchemeIndex' V='0'/><Cell N='FontSchemeIndex' V='0'/><Cell N='ThemeIndex' V='0'/><Cell N='VariationColorIndex' V='0'/><Cell N='VariationStyleIndex' V='0'/><Cell N='EmbellishmentIndex' V='0'/><Cell N='ReplaceLockShapeData' V='0'/><Cell N='ReplaceLockText' V='0'/><Cell N='ReplaceLockFormat' V='0'/><Cell N='ReplaceCopyCells' V='0' U='BOOL' F='No Formula'/><Cell N='PageWidth' V='0' F='No Formula'/><Cell N='PageHeight' V='0' F='No Formula'/><Cell N='ShdwOffsetX' V='0' F='No Formula'/><Cell N='ShdwOffsetY' V='0' F='No Formula'/><Cell N='PageScale' V='0' U='IN_F' F='No Formula'/><Cell N='DrawingScale' V='0' U='IN_F' F='No Formula'/><Cell N='DrawingSizeType' V='0' F='No Formula'/><Cell N='DrawingScaleType' V='0' F='No Formula'/><Cell N='InhibitSnap' V='0' F='No Formula'/><Cell N='PageLockReplace' V='0' U='BOOL' F='No Formula'/><Cell N='PageLockDuplicate' V='0' U='BOOL' F='No Formula'/><Cell N='UIVisibility' V='0' F='No Formula'/><Cell N='ShdwType' V='0' F='No Formula'/><Cell N='ShdwObliqueAngle' V='0' F='No Formula'/><Cell N='ShdwScaleFactor' V='0' F='No Formula'/><Cell N='DrawingResizeType' V='0' F='No Formula'/><Section N='Character'><Row IX='0'><Cell N='Font' V='Calibri'/><Cell N='Color' V='0'/><Cell N='Style' V='0'/><Cell N='Case' V='0'/><Cell N='Pos' V='0'/><Cell N='FontScale' V='1'/><Cell N='Size' V='0.1666666666666667'/><Cell N='DblUnderline' V='0'/><Cell N='Overline' V='0'/><Cell N='Strikethru' V='0'/><Cell N='DoubleStrikethrough' V='0'/><Cell N='Letterspace' V='0'/><Cell N='ColorTrans' V='0'/><Cell N='AsianFont' V='0'/><Cell N='ComplexScriptFont' V='0'/><Cell N='ComplexScriptSize' V='-1'/><Cell N='LangID' V='en-US'/></Row></Section><Section N='Paragraph'><Row IX='0'><Cell N='IndFirst' V='0'/><Cell N='IndLeft' V='0'/><Cell N='IndRight' V='0'/><Cell N='SpLine' V='-1.2'/><Cell N='SpBefore' V='0'/><Cell N='SpAfter' V='0'/><Cell N='HorzAlign' V='1'/><Cell N='Bullet' V='0'/><Cell N='BulletStr' V=''/><Cell N='BulletFont' V='0'/><Cell N='BulletFontSize' V='-1'/><Cell N='TextPosAfterBullet' V='0'/><Cell N='Flags' V='0'/></Row></Section><Section N='Tabs'><Row IX='0'/></Section><Section N='LineGradient'><Row IX='0'><Cell N='GradientStopColor' V='1'/><Cell N='GradientStopColorTrans' V='0'/><Cell N='GradientStopPosition' V='0'/></Row></Section><Section N='FillGradient'><Row IX='0'><Cell N='GradientStopColor' V='1'/><Cell N='GradientStopColorTrans' V='0'/><Cell N='GradientStopPosition' V='0'/></Row></Section></StyleSheet><StyleSheet ID='1' NameU='Text Only' IsCustomNameU='1' Name='Text Only' IsCustomName='1' LineStyle='3' FillStyle='3' TextStyle='3'><Cell N='EnableLineProps' V='1'/><Cell N='EnableFillProps' V='1'/><Cell N='EnableTextProps' V='1'/><Cell N='HideForApply' V='0'/><Cell N='LineWeight' V='Themed' F='Inh'/><Cell N='LineColor' V='Themed' F='Inh'/><Cell N='LinePattern' V='Themed' F='Inh'/><Cell N='Rounding' V='Themed' F='Inh'/><Cell N='EndArrowSize' V='2' F='Inh'/><Cell N='BeginArrow' V='0' F='Inh'/><Cell N='EndArrow' V='0' F='Inh'/><Cell N='LineCap' V='Themed' F='Inh'/><Cell N='BeginArrowSize' V='2' F='Inh'/><Cell N='LineColorTrans' V='Themed' F='Inh'/><Cell N='CompoundType' V='Themed' F='Inh'/><Cell N='FillForegnd' V='Themed' F='Inh'/><Cell N='FillBkgnd' V='Themed' F='Inh'/><Cell N='FillPattern' V='Themed' F='Inh'/><Cell N='ShdwForegnd' V='Themed' F='Inh'/><Cell N='ShdwPattern' V='Themed' F='Inh'/><Cell N='FillForegndTrans' V='Themed' F='Inh'/><Cell N='FillBkgndTrans' V='Themed' F='Inh'/><Cell N='ShdwForegndTrans' V='Themed' F='Inh'/><Cell N='ShapeShdwType' V='Themed' F='Inh'/><Cell N='ShapeShdwOffsetX' V='Themed' F='Inh'/><Cell N='ShapeShdwOffsetY' V='Themed' F='Inh'/><Cell N='ShapeShdwObliqueAngle' V='Themed' F='Inh'/><Cell N='ShapeShdwScaleFactor' V='Themed' F='Inh'/><Cell N='ShapeShdwBlur' V='Themed' F='Inh'/><Cell N='ShapeShdwShow' V='0' F='Inh'/><Cell N='LeftMargin' V='0'/><Cell N='RightMargin' V='0'/><Cell N='TopMargin' V='0'/><Cell N='BottomMargin' V='0'/><Cell N='VerticalAlign' V='0'/><Cell N='TextBkgnd' V='0'/><Cell N='DefaultTabStop' V='0.5' F='Inh'/><Cell N='TextDirection' V='0' F='Inh'/><Cell N='TextBkgndTrans' V='0' F='Inh'/><Cell N='LineGradientDir' V='Themed' F='Inh'/><Cell N='LineGradientAngle' V='Themed' F='Inh'/><Cell N='FillGradientDir' V='Themed' F='Inh'/><Cell N='FillGradientAngle' V='Themed' F='Inh'/><Cell N='LineGradientEnabled' V='Themed' F='Inh'/><Cell N='FillGradientEnabled' V='Themed' F='Inh'/><Cell N='RotateGradientWithShape' V='Themed' F='Inh'/><Cell N='UseGroupGradient' V='Themed' F='Inh'/><Section N='Paragraph'><Row IX='0'><Cell N='IndFirst' V='0' F='Inh'/><Cell N='IndLeft' V='0' F='Inh'/><Cell N='IndRight' V='0' F='Inh'/><Cell N='SpLine' V='-1.2' F='Inh'/><Cell N='SpBefore' V='0' F='Inh'/><Cell N='SpAfter' V='0' F='Inh'/><Cell N='HorzAlign' V='0'/><Cell N='Bullet' V='0' F='Inh'/><Cell N='BulletStr' V='' F='Inh'/><Cell N='BulletFont' V='0' F='Inh'/><Cell N='BulletFontSize' V='-1' F='Inh'/><Cell N='TextPosAfterBullet' V='0' F='Inh'/><Cell N='Flags' V='0' F='Inh'/></Row></Section></StyleSheet><StyleSheet ID='2' NameU='None' IsCustomNameU='1' Name='None' IsCustomName='1' LineStyle='3' FillStyle='3' TextStyle='3'><Cell N='EnableLineProps' V='1'/><Cell N='EnableFillProps' V='1'/><Cell N='EnableTextProps' V='1'/><Cell N='HideForApply' V='0'/><Cell N='LineWeight' V='Themed' F='Inh'/><Cell N='LineColor' V='Themed' F='Inh'/><Cell N='LinePattern' V='0'/><Cell N='Rounding' V='Themed' F='Inh'/><Cell N='EndArrowSize' V='2' F='Inh'/><Cell N='BeginArrow' V='0' F='Inh'/><Cell N='EndArrow' V='0' F='Inh'/><Cell N='LineCap' V='Themed' F='Inh'/><Cell N='BeginArrowSize' V='2' F='Inh'/><Cell N='LineColorTrans' V='Themed' F='Inh'/><Cell N='CompoundType' V='Themed' F='Inh'/><Cell N='FillForegnd' V='Themed' F='Inh'/><Cell N='FillBkgnd' V='Themed' F='Inh'/><Cell N='FillPattern' V='0'/><Cell N='ShdwForegnd' V='Themed' F='Inh'/><Cell N='ShdwPattern' V='Themed' F='Inh'/><Cell N='FillForegndTrans' V='Themed' F='Inh'/><Cell N='FillBkgndTrans' V='Themed' F='Inh'/><Cell N='ShdwForegndTrans' V='Themed' F='Inh'/><Cell N='ShapeShdwType' V='Themed' F='Inh'/><Cell N='ShapeShdwOffsetX' V='Themed' F='Inh'/><Cell N='ShapeShdwOffsetY' V='Themed' F='Inh'/><Cell N='ShapeShdwObliqueAngle' V='Themed' F='Inh'/><Cell N='ShapeShdwScaleFactor' V='Themed' F='Inh'/><Cell N='ShapeShdwBlur' V='Themed' F='Inh'/><Cell N='ShapeShdwShow' V='0' F='Inh'/><Cell N='LineGradientDir' V='Themed' F='Inh'/><Cell N='LineGradientAngle' V='Themed' F='Inh'/><Cell N='FillGradientDir' V='Themed' F='Inh'/><Cell N='FillGradientAngle' V='Themed' F='Inh'/><Cell N='LineGradientEnabled' V='0'/><Cell N='FillGradientEnabled' V='0'/><Cell N='RotateGradientWithShape' V='Themed' F='Inh'/><Cell N='UseGroupGradient' V='Themed' F='Inh'/><Cell N='QuickStyleLineColor' V='100' F='Inh'/><Cell N='QuickStyleFillColor' V='100' F='Inh'/><Cell N='QuickStyleShadowColor' V='100' F='Inh'/><Cell N='QuickStyleFontColor' V='100' F='Inh'/><Cell N='QuickStyleLineMatrix' V='100' F='Inh'/><Cell N='QuickStyleFillMatrix' V='100' F='Inh'/><Cell N='QuickStyleEffectsMatrix' V='0' F='GUARD(0)'/><Cell N='QuickStyleFontMatrix' V='100' F='Inh'/><Cell N='QuickStyleType' V='0' F='Inh'/><Cell N='QuickStyleVariation' V='2'/></StyleSheet><StyleSheet ID='3' NameU='Normal' IsCustomNameU='1' Name='Normal' IsCustomName='1' LineStyle='6' FillStyle='6' TextStyle='6'><Cell N='EnableLineProps' V='1'/><Cell N='EnableFillProps' V='1'/><Cell N='EnableTextProps' V='1'/><Cell N='HideForApply' V='0'/><Cell N='LeftMargin' V='0.05555555555555555' U='PT'/><Cell N='RightMargin' V='0.05555555555555555' U='PT'/><Cell N='TopMargin' V='0.05555555555555555' U='PT'/><Cell N='BottomMargin' V='0.05555555555555555' U='PT'/><Cell N='VerticalAlign' V='1' F='Inh'/><Cell N='TextBkgnd' V='0' F='Inh'/><Cell N='DefaultTabStop' V='0.5' F='Inh'/><Cell N='TextDirection' V='0' F='Inh'/><Cell N='TextBkgndTrans' V='0' F='Inh'/></StyleSheet><StyleSheet ID='4' NameU='Guide' IsCustomNameU='1' Name='Guide' IsCustomName='1' LineStyle='3' FillStyle='3' TextStyle='3'><Cell N='EnableLineProps' V='1'/><Cell N='EnableFillProps' V='1'/><Cell N='EnableTextProps' V='1'/><Cell N='HideForApply' V='0'/><Cell N='LineWeight' V='0' U='PT'/><Cell N='LineColor' V='#7f7f7f'/><Cell N='LinePattern' V='23'/><Cell N='Rounding' V='Themed' F='Inh'/><Cell N='EndArrowSize' V='2' F='Inh'/><Cell N='BeginArrow' V='0' F='Inh'/><Cell N='EndArrow' V='0' F='Inh'/><Cell N='LineCap' V='Themed' F='Inh'/><Cell N='BeginArrowSize' V='2' F='Inh'/><Cell N='LineColorTrans' V='Themed' F='Inh'/><Cell N='CompoundType' V='Themed' F='Inh'/><Cell N='FillForegnd' V='Themed' F='Inh'/><Cell N='FillBkgnd' V='Themed' F='Inh'/><Cell N='FillPattern' V='0'/><Cell N='ShdwForegnd' V='Themed' F='Inh'/><Cell N='ShdwPattern' V='Themed' F='Inh'/><Cell N='FillForegndTrans' V='Themed' F='Inh'/><Cell N='FillBkgndTrans' V='Themed' F='Inh'/><Cell N='ShdwForegndTrans' V='Themed' F='Inh'/><Cell N='ShapeShdwType' V='Themed' F='Inh'/><Cell N='ShapeShdwOffsetX' V='Themed' F='Inh'/><Cell N='ShapeShdwOffsetY' V='Themed' F='Inh'/><Cell N='ShapeShdwObliqueAngle' V='Themed' F='Inh'/><Cell N='ShapeShdwScaleFactor' V='Themed' F='Inh'/><Cell N='ShapeShdwBlur' V='Themed' F='Inh'/><Cell N='ShapeShdwShow' V='0' F='Inh'/><Cell N='LineGradientDir' V='Themed' F='Inh'/><Cell N='LineGradientAngle' V='Themed' F='Inh'/><Cell N='FillGradientDir' V='Themed' F='Inh'/><Cell N='FillGradientAngle' V='Themed' F='Inh'/><Cell N='LineGradientEnabled' V='0'/><Cell N='FillGradientEnabled' V='0'/><Cell N='RotateGradientWithShape' V='Themed' F='Inh'/><Cell N='UseGroupGradient' V='Themed' F='Inh'/><Cell N='LeftMargin' V='0.05555555555555555' U='PT' F='Inh'/><Cell N='RightMargin' V='0.05555555555555555' U='PT' F='Inh'/><Cell N='TopMargin' V='0'/><Cell N='BottomMargin' V='0'/><Cell N='VerticalAlign' V='2'/><Cell N='TextBkgnd' V='0' F='Inh'/><Cell N='DefaultTabStop' V='0.5' F='Inh'/><Cell N='TextDirection' V='0' F='Inh'/><Cell N='TextBkgndTrans' V='0' F='Inh'/><Cell N='NoObjHandles' V='0' F='Inh'/><Cell N='NonPrinting' V='1'/><Cell N='NoCtlHandles' V='0' F='Inh'/><Cell N='NoAlignBox' V='0' F='Inh'/><Cell N='UpdateAlignBox' V='0' F='Inh'/><Cell N='HideText' V='0' F='Inh'/><Cell N='DynFeedback' V='0' F='Inh'/><Cell N='GlueType' V='0' F='Inh'/><Cell N='WalkPreference' V='0' F='Inh'/><Cell N='BegTrigger' V='0' F='No Formula'/><Cell N='EndTrigger' V='0' F='No Formula'/><Cell N='ObjType' V='0' F='Inh'/><Cell N='Comment' V='' F='Inh'/><Cell N='IsDropSource' V='0' F='Inh'/><Cell N='NoLiveDynamics' V='0' F='Inh'/><Cell N='LocalizeMerge' V='0' F='Inh'/><Cell N='NoProofing' V='0' F='Inh'/><Cell N='Calendar' V='0' F='Inh'/><Cell N='LangID' V='en-US' F='Inh'/><Cell N='ShapeKeywords' V='' F='Inh'/><Cell N='DropOnPageScale' V='1' F='Inh'/><Cell N='ShapePermeableX' V='1'/><Cell N='ShapePermeableY' V='1'/><Cell N='ShapePermeablePlace' V='1'/><Cell N='Relationships' V='0' F='Inh'/><Cell N='ShapeFixedCode' V='0' F='Inh'/><Cell N='ShapePlowCode' V='0' F='Inh'/><Cell N='ShapeRouteStyle' V='0' F='Inh'/><Cell N='ShapePlaceStyle' V='0' F='Inh'/><Cell N='ConFixedCode' V='0' F='Inh'/><Cell N='ConLineJumpCode' V='0' F='Inh'/><Cell N='ConLineJumpStyle' V='0' F='Inh'/><Cell N='ConLineJumpDirX' V='0' F='Inh'/><Cell N='ConLineJumpDirY' V='0' F='Inh'/><Cell N='ShapePlaceFlip' V='0' F='Inh'/><Cell N='ConLineRouteExt' V='0' F='Inh'/><Cell N='ShapeSplit' V='0' F='Inh'/><Cell N='ShapeSplittable' V='0' F='Inh'/><Cell N='DisplayLevel' V='0' F='Inh'/><Section N='Character'><Row IX='0'><Cell N='Font' V='Themed' F='Inh'/><Cell N='Color' V='4'/><Cell N='Style' V='Themed' F='Inh'/><Cell N='Case' V='0' F='Inh'/><Cell N='Pos' V='0' F='Inh'/><Cell N='FontScale' V='1' F='Inh'/><Cell N='Size' V='0.125'/><Cell N='DblUnderline' V='0' F='Inh'/><Cell N='Overline' V='0' F='Inh'/><Cell N='Strikethru' V='0' F='Inh'/><Cell N='DoubleStrikethrough' V='0' F='Inh'/><Cell N='Letterspace' V='0' F='Inh'/><Cell N='ColorTrans' V='0' F='Inh'/><Cell N='AsianFont' V='Themed' F='Inh'/><Cell N='ComplexScriptFont' V='Themed' F='Inh'/><Cell N='ComplexScriptSize' V='-1' F='Inh'/><Cell N='LangID' V='en-US' F='Inh'/></Row></Section></StyleSheet><StyleSheet ID='6' NameU='Theme' IsCustomNameU='1' Name='Theme' IsCustomName='1' LineStyle='0' FillStyle='0' TextStyle='0'><Cell N='EnableLineProps' V='1'/><Cell N='EnableFillProps' V='1'/><Cell N='EnableTextProps' V='1'/><Cell N='HideForApply' V='0'/><Cell N='LineWeight' V='Themed' F='THEMEVAL()'/><Cell N='LineColor' V='Themed' F='THEMEVAL()'/><Cell N='LinePattern' V='Themed' F='THEMEVAL()'/><Cell N='Rounding' V='Themed' F='THEMEVAL()'/><Cell N='EndArrowSize' V='2' F='Inh'/><Cell N='BeginArrow' V='0' F='Inh'/><Cell N='EndArrow' V='0' F='Inh'/><Cell N='LineCap' V='Themed' F='THEMEVAL()'/><Cell N='BeginArrowSize' V='2' F='Inh'/><Cell N='LineColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='CompoundType' V='Themed' F='THEMEVAL()'/><Cell N='FillForegnd' V='Themed' F='THEMEVAL()'/><Cell N='FillBkgnd' V='Themed' F='THEMEVAL()'/><Cell N='FillPattern' V='Themed' F='THEMEVAL()'/><Cell N='ShdwForegnd' V='Themed' F='THEMEVAL()'/><Cell N='ShdwPattern' V='Themed' F='THEMEVAL()'/><Cell N='FillForegndTrans' V='Themed' F='THEMEVAL()'/><Cell N='FillBkgndTrans' V='Themed' F='THEMEVAL()'/><Cell N='ShdwForegndTrans' V='Themed' F='THEMEVAL()'/><Cell N='ShapeShdwType' V='Themed' F='THEMEVAL()'/><Cell N='ShapeShdwOffsetX' V='Themed' F='THEMEVAL()'/><Cell N='ShapeShdwOffsetY' V='Themed' F='THEMEVAL()'/><Cell N='ShapeShdwObliqueAngle' V='Themed' F='THEMEVAL()'/><Cell N='ShapeShdwScaleFactor' V='Themed' F='THEMEVAL()'/><Cell N='ShapeShdwBlur' V='Themed' F='THEMEVAL()'/><Cell N='ShapeShdwShow' V='0' F='Inh'/><Cell N='LineGradientDir' V='Themed' F='THEMEVAL()'/><Cell N='LineGradientAngle' V='Themed' F='THEMEVAL()'/><Cell N='FillGradientDir' V='Themed' F='THEMEVAL()'/><Cell N='FillGradientAngle' V='Themed' F='THEMEVAL()'/><Cell N='LineGradientEnabled' V='Themed' F='THEMEVAL()'/><Cell N='FillGradientEnabled' V='Themed' F='THEMEVAL()'/><Cell N='RotateGradientWithShape' V='Themed' F='THEMEVAL()'/><Cell N='UseGroupGradient' V='Themed' F='THEMEVAL()'/><Cell N='BevelTopType' V='Themed' F='THEMEVAL()'/><Cell N='BevelTopWidth' V='Themed' F='THEMEVAL()'/><Cell N='BevelTopHeight' V='Themed' F='THEMEVAL()'/><Cell N='BevelBottomType' V='0' F='Inh'/><Cell N='BevelBottomWidth' V='0' F='Inh'/><Cell N='BevelBottomHeight' V='0' F='Inh'/><Cell N='BevelDepthColor' V='1' F='Inh'/><Cell N='BevelDepthSize' V='0' F='Inh'/><Cell N='BevelContourColor' V='Themed' F='THEMEVAL()'/><Cell N='BevelContourSize' V='Themed' F='THEMEVAL()'/><Cell N='BevelMaterialType' V='Themed' F='THEMEVAL()'/><Cell N='BevelLightingType' V='Themed' F='THEMEVAL()'/><Cell N='BevelLightingAngle' V='Themed' F='THEMEVAL()'/><Cell N='ReflectionTrans' V='Themed' F='THEMEVAL()'/><Cell N='ReflectionSize' V='Themed' F='THEMEVAL()'/><Cell N='ReflectionDist' V='Themed' F='THEMEVAL()'/><Cell N='ReflectionBlur' V='Themed' F='THEMEVAL()'/><Cell N='GlowColor' V='Themed' F='THEMEVAL()'/><Cell N='GlowColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GlowSize' V='Themed' F='THEMEVAL()'/><Cell N='SoftEdgesSize' V='Themed' F='THEMEVAL()'/><Cell N='SketchSeed' V='0' F='Inh'/><Cell N='SketchEnabled' V='Themed' F='THEMEVAL()'/><Cell N='SketchAmount' V='Themed' F='THEMEVAL()'/><Cell N='SketchLineWeight' V='Themed' F='THEMEVAL()'/><Cell N='SketchLineChange' V='Themed' F='THEMEVAL()'/><Cell N='SketchFillChange' V='Themed' F='THEMEVAL()'/><Cell N='QuickStyleLineColor' V='100'/><Cell N='QuickStyleFillColor' V='100'/><Cell N='QuickStyleShadowColor' V='100'/><Cell N='QuickStyleFontColor' V='100'/><Cell N='QuickStyleLineMatrix' V='100'/><Cell N='QuickStyleFillMatrix' V='100'/><Cell N='QuickStyleEffectsMatrix' V='100'/><Cell N='QuickStyleFontMatrix' V='100'/><Cell N='QuickStyleType' V='0' F='Inh'/><Cell N='QuickStyleVariation' V='0' F='Inh'/><Cell N='ColorSchemeIndex' V='65534'/><Cell N='EffectSchemeIndex' V='65534'/><Cell N='ConnectorSchemeIndex' V='65534'/><Cell N='FontSchemeIndex' V='65534'/><Cell N='ThemeIndex' V='65534'/><Cell N='VariationColorIndex' V='65534'/><Cell N='VariationStyleIndex' V='65534'/><Cell N='EmbellishmentIndex' V='65534'/><Section N='Character'><Row IX='0'><Cell N='Font' V='Themed' F='THEMEVAL()'/><Cell N='Color' V='Themed' F='THEMEVAL()'/><Cell N='Style' V='Themed' F='THEMEVAL()'/><Cell N='Case' V='0' F='Inh'/><Cell N='Pos' V='0' F='Inh'/><Cell N='FontScale' V='1' F='Inh'/><Cell N='Size' V='0.1666666666666667' F='Inh'/><Cell N='DblUnderline' V='0' F='Inh'/><Cell N='Overline' V='0' F='Inh'/><Cell N='Strikethru' V='0' F='Inh'/><Cell N='DoubleStrikethrough' V='0' F='Inh'/><Cell N='Letterspace' V='0' F='Inh'/><Cell N='ColorTrans' V='0' F='Inh'/><Cell N='AsianFont' V='Themed' F='THEMEVAL()'/><Cell N='ComplexScriptFont' V='Themed' F='THEMEVAL()'/><Cell N='ComplexScriptSize' V='-1' F='Inh'/><Cell N='LangID' V='en-US' F='Inh'/></Row></Section><Section N='FillGradient'><Row IX='0'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='1'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='2'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='3'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='4'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='5'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='6'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='7'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='8'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='9'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row></Section><Section N='LineGradient'><Row IX='0'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='1'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='2'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='3'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='4'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='5'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='6'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='7'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='8'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row><Row IX='9'><Cell N='GradientStopColor' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopColorTrans' V='Themed' F='THEMEVAL()'/><Cell N='GradientStopPosition' V='Themed' F='THEMEVAL()'/></Row></Section></StyleSheet><StyleSheet ID='7' NameU='Connector' IsCustomNameU='1' Name='Connector' IsCustomName='1' LineStyle='3' FillStyle='3' TextStyle='3'><Cell N='EnableLineProps' V='1'/><Cell N='EnableFillProps' V='1'/><Cell N='EnableTextProps' V='1'/><Cell N='HideForApply' V='0'/><Cell N='LeftMargin' V='0.05555555555555555' U='PT' F='Inh'/><Cell N='RightMargin' V='0.05555555555555555' U='PT' F='Inh'/><Cell N='TopMargin' V='0.05555555555555555' U='PT' F='Inh'/><Cell N='BottomMargin' V='0.05555555555555555' U='PT' F='Inh'/><Cell N='VerticalAlign' V='1' F='Inh'/><Cell N='TextBkgnd' V='#ffffff' F='THEMEGUARD(THEMEVAL(\"BackgroundColor\")+1)'/><Cell N='DefaultTabStop' V='0.5' F='Inh'/><Cell N='TextDirection' V='0' F='Inh'/><Cell N='TextBkgndTrans' V='0' F='Inh'/><Cell N='NoObjHandles' V='0' F='Inh'/><Cell N='NonPrinting' V='0' F='Inh'/><Cell N='NoCtlHandles' V='0' F='Inh'/><Cell N='NoAlignBox' V='0' F='Inh'/><Cell N='UpdateAlignBox' V='0' F='Inh'/><Cell N='HideText' V='0' F='Inh'/><Cell N='DynFeedback' V='0' F='Inh'/><Cell N='GlueType' V='0' F='Inh'/><Cell N='WalkPreference' V='0' F='Inh'/><Cell N='BegTrigger' V='0' F='No Formula'/><Cell N='EndTrigger' V='0' F='No Formula'/><Cell N='ObjType' V='0' F='Inh'/><Cell N='Comment' V='' F='Inh'/><Cell N='IsDropSource' V='0' F='Inh'/><Cell N='NoLiveDynamics' V='0' F='Inh'/><Cell N='LocalizeMerge' V='0' F='Inh'/><Cell N='NoProofing' V='0' F='Inh'/><Cell N='Calendar' V='0' F='Inh'/><Cell N='LangID' V='en-US' F='Inh'/><Cell N='ShapeKeywords' V='' F='Inh'/><Cell N='DropOnPageScale' V='1' F='Inh'/><Cell N='QuickStyleLineColor' V='100'/><Cell N='QuickStyleFillColor' V='100'/><Cell N='QuickStyleShadowColor' V='100'/><Cell N='QuickStyleFontColor' V='100'/><Cell N='QuickStyleLineMatrix' V='1'/><Cell N='QuickStyleFillMatrix' V='1'/><Cell N='QuickStyleEffectsMatrix' V='1'/><Cell N='QuickStyleFontMatrix' V='1'/><Cell N='QuickStyleType' V='0'/><Cell N='QuickStyleVariation' V='0'/><Cell N='LineWeight' V='Themed' F='Inh'/><Cell N='LineColor' V='Themed' F='Inh'/><Cell N='LinePattern' V='Themed' F='Inh'/><Cell N='Rounding' V='Themed' F='Inh'/><Cell N='EndArrowSize' V='Themed' F='THEMEVAL()'/><Cell N='BeginArrow' V='Themed' F='THEMEVAL()'/><Cell N='EndArrow' V='Themed' F='THEMEVAL()'/><Cell N='LineCap' V='Themed' F='Inh'/><Cell N='BeginArrowSize' V='Themed' F='THEMEVAL()'/><Cell N='LineColorTrans' V='Themed' F='Inh'/><Cell N='CompoundType' V='Themed' F='Inh'/><Section N='Character'><Row IX='0'><Cell N='Font' V='Themed' F='Inh'/><Cell N='Color' V='Themed' F='Inh'/><Cell N='Style' V='Themed' F='Inh'/><Cell N='Case' V='0' F='Inh'/><Cell N='Pos' V='0' F='Inh'/><Cell N='FontScale' V='1' F='Inh'/><Cell N='Size' V='0.1111111111111111'/><Cell N='DblUnderline' V='0' F='Inh'/><Cell N='Overline' V='0' F='Inh'/><Cell N='Strikethru' V='0' F='Inh'/><Cell N='DoubleStrikethrough' V='0' F='Inh'/><Cell N='Letterspace' V='0' F='Inh'/><Cell N='ColorTrans' V='0' F='Inh'/><Cell N='AsianFont' V='Themed' F='Inh'/><Cell N='ComplexScriptFont' V='Themed' F='Inh'/><Cell N='ComplexScriptSize' V='-1' F='Inh'/><Cell N='LangID' V='en-US' F='Inh'/></Row></Section></StyleSheet></StyleSheets><DocumentSheet NameU='TheDoc' IsCustomNameU='1' Name='TheDoc' IsCustomName='1' LineStyle='0' FillStyle='0' TextStyle='0'><Cell N='OutputFormat' V='0'/><Cell N='LockPreview' V='0'/><Cell N='AddMarkup' V='0'/><Cell N='ViewMarkup' V='0'/><Cell N='DocLockReplace' V='0' U='BOOL'/><Cell N='NoCoauth' V='0' U='BOOL'/><Cell N='DocLockDuplicatePage' V='0' U='BOOL'/><Cell N='PreviewQuality' V='0'/><Cell N='PreviewScope' V='0'/><Cell N='DocLangID' V='en-US'/><Section N='User'><Row N='msvNoAutoConnect'><Cell N='Value' V='1'/><Cell N='Prompt' V='' F='No Formula'/></Row></Section></DocumentSheet></VisioDocument>",
			"visio/windows.xml" : "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Windows ClientWidth='0' ClientHeight='0' xmlns='http://schemas.microsoft.com/office/visio/2012/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xml:space='preserve' />",
			"visio/_rels/document.xml.rels" : "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.microsoft.com/visio/2010/relationships/masters' Target='masters/masters.xml' /><Relationship Id='rId2' Type='http://schemas.microsoft.com/visio/2010/relationships/pages' Target='pages/pages.xml' /><Relationship Id='rId3' Type='http://schemas.microsoft.com/visio/2010/relationships/windows' Target='windows.xml' /></Relationships>",
			"visio/masters/_rels/masters.xml.rels" : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.microsoft.com/visio/2010/relationships/master" Target="master1.xml"/></Relationships>',
			"visio/masters/masters.xml" : "<?xml version='1.0' encoding='utf-8' ?><Masters xmlns='http://schemas.microsoft.com/office/visio/2012/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xml:space='preserve'><Master ID='4' NameU='Dynamic connector' IsCustomNameU='1' Name='Dynamic connector' IsCustomName='1' Prompt='This connector automatically routes between the shapes it connects.' IconSize='1' AlignName='2' MatchByName='1' IconUpdate='0' UniqueID='{002A9108-0000-0000-8E40-00608CF305B2}' BaseID='{F7290A45-E3AD-11D2-AE4F-006008C9F5A9}' PatternFlags='0' Hidden='0' MasterType='0'><PageSheet LineStyle='0' FillStyle='0' TextStyle='0'><Cell N='PageWidth' V='3'/><Cell N='PageHeight' V='3'/><Cell N='ShdwOffsetX' V='0.125'/><Cell N='ShdwOffsetY' V='-0.125'/><Cell N='PageScale' V='1' U='IN_F'/><Cell N='DrawingScale' V='1' U='IN_F'/><Cell N='DrawingSizeType' V='4'/><Cell N='DrawingScaleType' V='0'/><Cell N='InhibitSnap' V='0'/><Cell N='PageLockReplace' V='0' U='BOOL'/><Cell N='PageLockDuplicate' V='0' U='BOOL'/><Cell N='UIVisibility' V='0'/><Cell N='ShdwType' V='0'/><Cell N='ShdwObliqueAngle' V='0'/><Cell N='ShdwScaleFactor' V='1'/><Cell N='DrawingResizeType' V='0'/><Section N='Layer'><Row IX='0'><Cell N='Name' V='Connector'/><Cell N='Color' V='255'/><Cell N='Status' V='0'/><Cell N='Visible' V='1'/><Cell N='Print' V='1'/><Cell N='Active' V='0'/><Cell N='Lock' V='0'/><Cell N='Snap' V='1'/><Cell N='Glue' V='1'/><Cell N='NameUniv' V='Connector'/><Cell N='ColorTrans' V='0'/></Row></Section></PageSheet><Rel r:id='rId1'/></Master></Masters>",
			"visio/masters/master1.xml" : "<?xml version='1.0' encoding='utf-8' ?><MasterContents xmlns='http://schemas.microsoft.com/office/visio/2012/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xml:space='preserve'><Shapes><Shape ID='5' OriginalID='0' Type='Shape' LineStyle='7' FillStyle='7' TextStyle='7'><Cell N='PinX' V='1.5' F='GUARD((BeginX+EndX)/2)'/><Cell N='PinY' V='1.5' F='GUARD((BeginY+EndY)/2)'/><Cell N='Width' V='1' F='GUARD(EndX-BeginX)'/><Cell N='Height' V='-1' F='GUARD(EndY-BeginY)'/><Cell N='LocPinX' V='0.5' F='GUARD(Width*0.5)'/><Cell N='LocPinY' V='-0.5' F='GUARD(Height*0.5)'/><Cell N='Angle' V='0' F='GUARD(0DA)'/><Cell N='FlipX' V='0' F='GUARD(FALSE)'/><Cell N='FlipY' V='0' F='GUARD(FALSE)'/><Cell N='ResizeMode' V='0'/><Cell N='BeginX' V='1'/><Cell N='BeginY' V='2'/><Cell N='EndX' V='2'/><Cell N='EndY' V='1'/><Cell N='TxtPinX' V='0' F='SETATREF(Controls.TextPosition)'/><Cell N='TxtPinY' V='-1' F='SETATREF(Controls.TextPosition.Y)'/><Cell N='TxtWidth' V='0.5555555555555556' F='MAX(TEXTWIDTH(TheText),5*Char.Size)'/><Cell N='TxtHeight' V='0.2444444444444444' F='TEXTHEIGHT(TheText,TxtWidth)'/><Cell N='TxtLocPinX' V='0.2777777777777778' F='TxtWidth*0.5'/><Cell N='TxtLocPinY' V='0.1222222222222222' F='TxtHeight*0.5'/><Cell N='TxtAngle' V='0'/><Cell N='LockHeight' V='1'/><Cell N='LockCalcWH' V='1'/><Cell N='HelpTopic' V='Vis_SE.chm!#20000'/><Cell N='Copyright' V='Copyright 2001 Microsoft Corporation.  All rights reserved.'/><Cell N='NoAlignBox' V='1'/><Cell N='DynFeedback' V='2'/><Cell N='GlueType' V='2'/><Cell N='ObjType' V='2'/><Cell N='NoLiveDynamics' V='1'/><Cell N='ShapeSplittable' V='1'/><Cell N='LayerMember' V='0'/><Section N='Control'><Row N='TextPosition'><Cell N='X' V='0'/><Cell N='Y' V='-1'/><Cell N='XDyn' V='0' F='Controls.TextPosition'/><Cell N='YDyn' V='-1' F='Controls.TextPosition.Y'/><Cell N='XCon' V='5' F='IF(OR(STRSAME(SHAPETEXT(TheText),\"\"),HideText),5,0)'/><Cell N='YCon' V='0'/><Cell N='CanGlue' V='0'/><Cell N='Prompt' V='Reposition Text'/></Row></Section><Section N='Geometry' IX='0'><Cell N='NoFill' V='1'/><Cell N='NoLine' V='0'/><Cell N='NoShow' V='0'/><Cell N='NoSnap' V='0'/><Cell N='NoQuickDrag' V='0'/><Row T='MoveTo' IX='1'><Cell N='X' V='0'/><Cell N='Y' V='0'/></Row><Row T='LineTo' IX='2'><Cell N='X' V='0'/><Cell N='Y' V='-1'/></Row></Section></Shape></Shapes></MasterContents>"
		};
		  
		for (var id in files) 
		{
			if (pageCount > 1 && id == that.CONTENT_TYPES_XML) 
			{
				//Add the remaining pages
				var doc = mxUtils.parseXml(files[id]);
				var root = doc.documentElement;
				
				var children = root.children;
				var page1 = null;
		
				for (var i = 0; i < children.length; i++)
				{
					var child = children[i];
					if ("/visio/pages/page1.xml" == child.getAttribute(that.PART_NAME))
					{
						page1 = child;
					}
				}
				
				for (var i = 2; i <= pageCount; i++)
				{
					var newPage = page1.cloneNode();
		    		newPage.setAttribute(that.PART_NAME, "/visio/pages/page" + i + ".xml");
		    		root.appendChild(newPage);
		    	}
			    	
		    	writeXmlDoc2Zip(zip, id, doc, true);
		    }
		    else 
		    {
			    zip.file(id, files[id]);
		    }
	    }
	};
	
	function createElt(doc, ns, name)
	{
		return (doc.createElementNS != null) ? doc.createElementNS(ns, name) : doc.createElement(name);
	};

	// Shape IDs are unsignedInt (at most 2^32 - 1) and unique in a page, so
	// every Shape gets the next number, also the outer shape of a group and
	// the parts that mxVsdxCanvas2D adds to a shape (digits appended to the ID
	// of the cell went past 2^32 from the 42950th cell on)
	function createVsdxId()
	{
		return idsCounter++;
	};

	function getCellVsdxId(cellId)
	{
		var vsdxId = idsMap[cellId];
		
		if (vsdxId == null)
		{
			vsdxId = createVsdxId();
			idsMap[cellId] = vsdxId;
		}
		return vsdxId;
	};
	
	function getGraphAttributes(graph) 
	{
		var attr = {};
		
		try
		{
			//This doesn't work when pageView is off
//			// Computes the horizontal and vertical page count
//			var bounds = graph.getGraphBounds();
//			var sc = graph.view.scale;
//			var bgBounds = graph.view.getBackgroundPageBounds();
//			
//			var x0 = Math.round((bounds.x - bgBounds.x) / sc);
//			var y0 = Math.round((bounds.y - bgBounds.y) / sc);
//			
//			var hpages = Math.max(1, Math.ceil((bounds.width / sc  + x0) / graph.pageFormat.width));
//			var vpages = Math.max(1, Math.ceil((bounds.height / sc + y0) / graph.pageFormat.height));
			
			// Computes the horizontal and vertical page count
			var bounds = graph.getGraphBounds().clone();
			var sc = graph.view.scale;
			var tr = graph.view.translate;

			var x0 = Math.round(bounds.x / sc) - tr.x;
			var y0 = Math.round(bounds.y / sc) - tr.y;
			
			// Store the available page area
			var availableWidth = graph.pageFormat.width;
			var availableHeight = graph.pageFormat.height;

			if (x0 < 0) 
			{
				x0 += Math.ceil((tr.x - bounds.x / sc) / availableWidth) * availableWidth;
			}

			if (y0 < 0) 
			{
				y0 += Math.ceil((tr.y - bounds.y / sc) / availableHeight) * availableHeight;
			}

			var hpages = Math.max(1, Math.ceil((bounds.width / sc  + x0) / availableWidth));
			var vpages = Math.max(1, Math.ceil((bounds.height / sc + y0) / availableHeight));
			
			attr['gridEnabled'] = graph.gridEnabled;
			attr['gridSize'] = graph.gridSize;
			attr['guidesEnabled'] = (graph.graphHandler != null) ? graph.graphHandler.guidesEnabled : true
			attr['pageVisible'] = graph.pageVisible;
			attr['pageScale'] = graph.pageScale;
			attr['pageWidth'] = graph.pageFormat.width * hpages;
			attr['pageHeight'] = graph.pageFormat.height * vpages;
			attr['backgroundClr'] = graph.background;
			attr['mathEnabled'] = graph.mathEnabled;
			attr['shadowVisible'] = graph.shadowVisible;
		}
		catch(e)
		{
			//nothing
		}
		return attr;
	};

	function createCellElemScaled(name, val, xmlDoc, formula)
	{
		return createCellElem(name, val / that.CONVERSION_FACTOR, xmlDoc, formula);
	};

	function createCellElem(name, val, xmlDoc, formula)
	{
		var cell = createElt(xmlDoc, that.XMLNS, "Cell");
		cell.setAttribute("N", name);
		cell.setAttribute("V", val);
		
		if (formula) cell.setAttribute("F", formula);
		
		return cell;
	};

	function createRow(type, index, x, y, xmlDoc) 
	{
		var row = createElt(xmlDoc, that.XMLNS, "Row");
		row.setAttribute("T", type);
		row.setAttribute("IX", index);
		row.appendChild(createCellElemScaled("X", x, xmlDoc));
		row.appendChild(createCellElemScaled("Y", y, xmlDoc));
		return row;
	};
	
	function getStyleColor(color)
	{
		if (mxUtils.isLightDarkColor(color))
		{
			color = mxUtils.parseLightDarkColor(color).light;
		}

		return mxUtils.rgba2hex(color);
	}

	/**
	 * Returns the value of the given cell of the shape (inches for lengths,
	 * radians for Angle), 0 if the shape does not have the cell.
	 */
	function getCellValue(shape, name)
	{
		for (var node = shape.firstChild; node != null; node = node.nextSibling)
		{
			if (node.nodeName == "Cell" && node.getAttribute("N") == name)
			{
				return parseFloat(node.getAttribute("V")) || 0;
			}
		}

		return 0;
	};

	function setCellFormula(shape, name, formula)
	{
		for (var node = shape.firstChild; node != null; node = node.nextSibling)
		{
			if (node.nodeName == "Cell" && node.getAttribute("N") == name)
			{
				node.setAttribute("F", formula);
			}
		}
	};

	/**
	 * Sets the value of the cell of the given name of the shape, a new cell
	 * after its other cells (cells come before the sections, the text and the
	 * members of a shape in the VSDX schema).
	 */
	function setCell(shape, name, val, xmlDoc)
	{
		var before = null;

		for (var node = shape.firstChild; node != null; node = node.nextSibling)
		{
			if (node.nodeName == "Cell" && node.getAttribute("N") == name)
			{
				node.setAttribute("V", val);

				return;
			}
			else if (before == null && node.nodeType == 1 && node.nodeName != "Cell")
			{
				before = node;
			}
		}

		shape.insertBefore(createCellElem(name, val, xmlDoc), before);
	};

	/**
	 * Returns the parent shape of the given shape, null at the top of the page.
	 */
	function getParentShape(shape)
	{
		var parent = (shape.parentNode != null) ? shape.parentNode.parentNode : null;

		return (parent != null && parent.nodeName == "Shape") ? parent : null;
	};

	/**
	 * Returns the given point in the coordinates of the parent of the shape
	 * (inches) in those of the page. Visio flips a shape about its pin in its
	 * own coordinates, then turns it by Angle (counterclockwise) about PinX
	 * and PinY.
	 */
	function getPagePoint(shape, x, y)
	{
		for (var parent = getParentShape(shape); parent != null; parent = getParentShape(parent))
		{
			var lx = (x - getCellValue(parent, "LocPinX")) * ((getCellValue(parent, "FlipX") == 1) ? -1 : 1);
			var ly = (y - getCellValue(parent, "LocPinY")) * ((getCellValue(parent, "FlipY") == 1) ? -1 : 1);
			var a = getCellValue(parent, "Angle");
			x = getCellValue(parent, "PinX") + lx * Math.cos(a) - ly * Math.sin(a);
			y = getCellValue(parent, "PinY") + lx * Math.sin(a) + ly * Math.cos(a);
		}

		return {x: x, y: y};
	};

	/**
	 * Returns the given point of the page (inches) in the coordinates of the
	 * given shape (see getPagePoint).
	 */
	function getLocalPoint(shape, x, y)
	{
		var chain = [];

		for (var s = shape; s != null; s = getParentShape(s))
		{
			chain.unshift(s);
		}

		for (var i = 0; i < chain.length; i++)
		{
			var dx = x - getCellValue(chain[i], "PinX");
			var dy = y - getCellValue(chain[i], "PinY");
			var a = getCellValue(chain[i], "Angle");
			x = (dx * Math.cos(a) + dy * Math.sin(a)) * ((getCellValue(chain[i], "FlipX") == 1) ? -1 : 1) +
				getCellValue(chain[i], "LocPinX");
			y = (dy * Math.cos(a) - dx * Math.sin(a)) * ((getCellValue(chain[i], "FlipY") == 1) ? -1 : 1) +
				getCellValue(chain[i], "LocPinY");
		}

		return {x: x, y: y};
	};

	/**
	 * Paints the label of the given state, which the canvas flips with the shape
	 * (see mxVsdxCanvas2D.paintingLabel).
	 */
	function paintLabel(state)
	{
		vsdxCanvas.save();
		vsdxCanvas.paintingLabel = true;

		try
		{
			state.text.paint(vsdxCanvas);
		}
		finally
		{
			vsdxCanvas.paintingLabel = false;
			vsdxCanvas.restore();
		}
	};

	function applyMxCellStyle(state, shape, xmlDoc)
	{
		// Rows and cells of collapsed tables keep the colors that their table
		// paints them with, where inherit is resolved, in collapsedTableStyle
		// (see postConfigureShape in Graph.js), and paint no shadow
		var saved = (state.shape != null) ? state.shape.collapsedTableStyle : null;
		var fillClr = getStyleColor((saved != null) ? saved.fill :
			state.style[mxConstants.STYLE_FILLCOLOR]);
		var filled = false, gradient = false;
		
		if (!fillClr || fillClr == "none")
		{
			shape.appendChild(createCellElem("FillPattern", 0, xmlDoc));
		}
		else
		{
			filled = true;
			shape.appendChild(createCellElem("FillForegnd", fillClr, xmlDoc));
			var gradClr = getStyleColor((saved != null) ? saved.gradient :
				state.style[mxConstants.STYLE_GRADIENTCOLOR]);

			if (gradClr && gradClr != "none")
			{
				gradient = true;
				shape.appendChild(createCellElem("FillBkgnd", gradClr, xmlDoc));
				
				var gradDir = state.style[mxConstants.STYLE_GRADIENT_DIRECTION];
				var dir = 28;
				
				if (gradDir)
				{
					switch(gradDir)
					{
						case mxConstants.DIRECTION_EAST:
							dir = 25;
						break
						case mxConstants.DIRECTION_WEST:
							dir = 27;
						break
						case mxConstants.DIRECTION_NORTH:
							dir = 30;
						break
					}
				}
				shape.appendChild(createCellElem("FillPattern", dir, xmlDoc));
			}
		}

		var strokeClr = getStyleColor((saved != null) ? saved.stroke :
			state.style[mxConstants.STYLE_STROKECOLOR]);
		
		if (!strokeClr || strokeClr == "none")
			shape.appendChild(createCellElem("LinePattern", 0, xmlDoc));
		else
			shape.appendChild(createCellElem("LineColor", strokeClr, xmlDoc));

		var strokeW = state.style[mxConstants.STYLE_STROKEWIDTH];
		if (strokeW) shape.appendChild(createCellElemScaled("LineWeight", strokeW, xmlDoc));
		
		
		// Transparency of the fill (both colors of a gradient) and the line as
		// draw.io paints them: opacity times fillOpacity or strokeOpacity
		var opacity = getOpacity(state.style, mxConstants.STYLE_OPACITY);
		var fillTrans = 1 - opacity * getOpacity(state.style, mxConstants.STYLE_FILL_OPACITY) / 10000;
		var strokeTrans = 1 - opacity * getOpacity(state.style, mxConstants.STYLE_STROKE_OPACITY) / 10000;
		
		if (filled && fillTrans > 0)
		{
			shape.appendChild(createCellElem("FillForegndTrans", fillTrans, xmlDoc));

			if (gradient)
			{
				shape.appendChild(createCellElem("FillBkgndTrans", fillTrans, xmlDoc));
			}
		}

		if (strokeTrans > 0) shape.appendChild(createCellElem("LineColorTrans", strokeTrans, xmlDoc));
		
		var isDashed = state.style[mxConstants.STYLE_DASHED];
		
		if (isDashed == 1) 
		{
			// The patterns of the Format panel, others as dashed (9)
			var dashPatrn = String(mxUtils.getValue(state.style, mxConstants.STYLE_DASH_PATTERN, '')).
				trim().split(/\s+/).join(' ');
			var pattern = (Object.prototype.hasOwnProperty.call(that.DASH_PATTERNS, dashPatrn)) ?
				that.DASH_PATTERNS[dashPatrn] : 9;
			
			shape.appendChild(createCellElem("LinePattern", pattern, xmlDoc));
		}
		
		var hasShadow = state.style[mxConstants.STYLE_SHADOW];
		
		if (saved == null && hasShadow == 1)
		{
			shape.appendChild(createCellElem("ShdwPattern", 1, xmlDoc));
			shape.appendChild(createCellElem("ShdwForegnd", '#000000', xmlDoc));
			shape.appendChild(createCellElem("ShdwForegndTrans", 0.6, xmlDoc));
			shape.appendChild(createCellElem("ShapeShdwType", 1, xmlDoc));
			shape.appendChild(createCellElem("ShapeShdwOffsetX", '0.02946278254943948', xmlDoc));
			shape.appendChild(createCellElem("ShapeShdwOffsetY", '-0.02946278254943948', xmlDoc));
			shape.appendChild(createCellElem("ShapeShdwScaleFactor", '1', xmlDoc));
			shape.appendChild(createCellElem("ShapeShdwBlur", '0.05555555555555555', xmlDoc));
			shape.appendChild(createCellElem("ShapeShdwShow", 2, xmlDoc));
		}
		
		//Probably we don't need margins as the canvas get the modified position?
	/*	
		var topMargin = state.style[mxConstants.STYLE_SPACING_TOP];
		if (topMargin) shape.appendChild(createCellElemScaled("TopMargin", parseFloat(topMargin) * 2 + 2.8 , xmlDoc));

/*		//Defines label bottom spacing
		double bottomMargin = getBottomSpacing() * 100/100;

		if (bottomMargin != 0)
		{
			styleMap.put(mxConstants.STYLE_SPACING_BOTTOM, Double.toString(bottomMargin));
		}

		//Defines label left spacing
		double leftMargin = getLeftSpacing() * 100/100;

		if (leftMargin != 0)
		{
			styleMap.put(mxConstants.STYLE_SPACING_LEFT, Double.toString(leftMargin));
		}

		//Defines label right spacing
		double rightMargin = getRightSpacing() * 100/100;

		if(rightMargin !=0)
		{
			styleMap.put(mxConstants.STYLE_SPACING_RIGHT, Double.toString(rightMargin));
		}*/

		//Direction is not clear that we need it
		/*
		var direction = state.style[mxConstants.STYLE_DIRECTION];

		if (direction != mxConstants.DIRECTION_EAST)
		{
			styleMap.put(mxConstants.STYLE_DIRECTION, direction);
		}
		*/

		var flibX = state.style[mxConstants.STYLE_FLIPH];
		if (flibX == 1) shape.appendChild(createCellElem("FlipX", 1, xmlDoc));

		var flibY = state.style[mxConstants.STYLE_FLIPV];
		if (flibY == 1) shape.appendChild(createCellElem("FlipY", 1, xmlDoc));

		// Rounded rectangles write Rounding when they are painted (see
		// mxVsdxCanvas2D.roundrect), other rounded shapes paint their corners
		// and edges write it in createEdge

		// Visio shows a text background of the formula RGB(r,g,b)+1, as 0 is
		// transparent (the value alone is not shown)
		var lbkgnd = state.style[mxConstants.STYLE_LABEL_BACKGROUNDCOLOR];

		// The label gap of new edges (labelBackgroundColor=default with
		// defaultLabelBackgroundColor=page, see Graph.replaceLabelGap) is
		// resolved as none and cuts the label out of the shape in draw.io.
		// Visio cannot cut it out, so the label shows the page behind it,
		// as default would (else the line runs through the text).
		if (lbkgnd == mxConstants.NONE && state.style['defaultLabelBackgroundColor'] == 'page')
		{
			lbkgnd = state.view.graph.shapeBackgroundColor;
		}

		lbkgnd = getStyleColor(lbkgnd);
		var rgb = (lbkgnd && lbkgnd != "none") ? mxUtils.parseColor(lbkgnd) : null;

		if (rgb != null && isFinite(rgb.r) && isFinite(rgb.g) && isFinite(rgb.b))
		{
			shape.appendChild(createCellElem("TextBkgnd", "#" + [rgb.r, rgb.g, rgb.b].map(function(c)
			{
				return ("0" + c.toString(16)).slice(-2);
			}).join(""), xmlDoc, "RGB(" + rgb.r + "," + rgb.g + "," + rgb.b + ")+1"));
		}
		// Without a TextBkgnd of its own, a shape of a master takes the one of
		// the text style of the master's shape, the white of the theme for the
		// Dynamic connector (text style 7), so no background is written as 0
		// (transparent)
		else if (shape.getAttribute("Master") != null)
		{
			shape.appendChild(createCellElem("TextBkgnd", "0", xmlDoc));
		}
	};

	/**
	 * Returns the opacity of the given key of the style in percent (0 to 100,
	 * default 100).
	 */
	function getOpacity(style, key)
	{
		var value = parseFloat(mxUtils.getValue(style, key, 100));

		return (isNaN(value)) ? 100 : Math.max(0, Math.min(100, value));
	};

	function createShape(id, geo, layerIndex, xmlDoc, parentHeight, isChild)
	{
		var shape = createElt(xmlDoc, that.XMLNS, "Shape");
		
		shape.setAttribute("ID", id);
		shape.setAttribute("NameU", "Shape" + id);
		shape.setAttribute("LineStyle", "0");
		shape.setAttribute("FillStyle", "0");
		shape.setAttribute("TextStyle", "0");
		
		var hw = geo.width/2, hh = geo.height/2;
		
		shape.appendChild(createCellElemScaled("PinX", geo.x + hw + (isChild? 0 : vsdxCanvas.shiftX), xmlDoc));
		shape.appendChild(createCellElemScaled("PinY", parentHeight - geo.y - hh - (isChild? 0 : vsdxCanvas.shiftY), xmlDoc));
		shape.appendChild(createCellElemScaled("Width", geo.width, xmlDoc));
		shape.appendChild(createCellElemScaled("Height", geo.height, xmlDoc));
		shape.appendChild(createCellElemScaled("LocPinX", hw, xmlDoc));
		shape.appendChild(createCellElemScaled("LocPinY", hh, xmlDoc));
		shape.appendChild(createCellElem("LayerMember", layerIndex + "", xmlDoc));
		
		return shape;
	};

	function getArrowType(arrow, isFilled)
	{
		isFilled = isFilled == null? "1" : isFilled;
		arrow = arrow == null? "none" : arrow;
		var key = arrow + "|" + isFilled;
		var type = that.ARROWS_MAP[key];
		if (type != null)
			return type;
		else
			return 1;
	};
	
	function getArrowSize(size)
	{
		if (size == null) return 2;
		
		if (size <=2)
			return 0;
		else if (size <= 3)
			return 1;
		else if (size <= 5)
			return 2;
		else if (size <= 7)
			return 3;
		else if (size <= 9)
			return 4;
		else if (size <= 22)
			return 5;
		else
			return 6;
	};

	/**
	 * Adds the rows of the polyline of an edge, local to its begin point. The
	 * rows are fractions of Width and Height (the first point is 0, the last
	 * 1), so that the path stretches with the connector when Visio moves an
	 * end. The points keep their values on an axis where the path does not
	 * stretch (see isStretchable).
	 */
	function addLineRows(geoSec, points, xmlDoc)
	{
		var b = points[0], e = points[points.length - 1];
		var w = e.x - b.x, h = e.y - b.y;
		var sx = isStretchable(points, "x"), sy = isStretchable(points, "y");

		for (var i = 0; i < points.length; i++)
		{
			var last = i == points.length - 1;
			var x = points[i].x - b.x, y = points[i].y - b.y;
			var row = createElt(xmlDoc, that.XMLNS, "Row");
			row.setAttribute("T", (i == 0) ? "MoveTo" : "LineTo");
			row.setAttribute("IX", i + 1);
			row.appendChild(createCellElemScaled("X", x, xmlDoc, (i == 0) ? "Width*0" : ((last) ? "Width*1" :
				((sx) ? "Width*" + that.formatFactor(x / w) : null))));
			row.appendChild(createCellElemScaled("Y", y, xmlDoc, (i == 0) ? "Height*0" : ((last) ? "Height*1" :
				((sy) ? "Height*" + that.formatFactor(y / h) : null))));
			geoSec.appendChild(row);
		}
	};

	function isStretchable(points, axis)
	{
		return that.isStretchable(points, axis);
	};

	/**
	 * Returns the points of a curved edge as mxPolyline.paintCurvedLine
	 * paints it or, with cubic, of a bezier edge with 3n+1 points as
	 * paintBezierLine paints it, as a polyline: the curves in steps that are
	 * at most CURVE_TOLERANCE (in px) off the curve, at most 32 steps per
	 * curve (so a quadratic curve with |p - 2c + q| above 2048 px, or a cubic
	 * curve with one of |p - 2c1 + c2| and |c1 - 2c2 + q| above 683 px, is
	 * more than that off).
	 */
	function getCurvePoints(points, cubic)
	{
		var result = [points[0]];

		// Adds the steps of the curve from p over c1 (and c2 if cubic) to q.
		// A chord of a step 1/n of a curve is at most M / (8 n^2) off the
		// curve, where M bounds its second derivative: 2 |p - 2c1 + q| for a
		// quadratic curve, 6 max(|p - 2c1 + c2|, |c1 - 2c2 + q|) for a cubic.
		var length = function(x, y)
		{
			return Math.sqrt(x * x + y * y);
		};

		var addCurve = function(p, c1, c2, q)
		{
			var m = (c2 == null) ? 2 * length(p.x - 2 * c1.x + q.x, p.y - 2 * c1.y + q.y) :
				6 * Math.max(length(p.x - 2 * c1.x + c2.x, p.y - 2 * c1.y + c2.y),
					length(c1.x - 2 * c2.x + q.x, c1.y - 2 * c2.y + q.y));
			var n = Math.min(32, Math.max(1, Math.ceil(Math.sqrt(m / (8 * VsdxExport.CURVE_TOLERANCE)))));

			for (var j = 1; j <= n; j++)
			{
				var t = j / n, u = 1 - t;
				result.push((c2 == null) ? new mxPoint(u * u * p.x + 2 * t * u * c1.x + t * t * q.x,
					u * u * p.y + 2 * t * u * c1.y + t * t * q.y) :
					new mxPoint(u * u * u * p.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * q.x,
					u * u * u * p.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * q.y));
			}
		};

		if (cubic)
		{
			for (var i = 1; i + 2 < points.length; i += 3)
			{
				addCurve(points[i - 1], points[i], points[i + 1], points[i + 2]);
			}
		}
		else
		{
			var p = points[0];

			for (var i = 1; i < points.length - 1; i++)
			{
				var c = points[i];
				var q = (i < points.length - 2) ? new mxPoint((c.x + points[i + 1].x) / 2,
					(c.y + points[i + 1].y) / 2) : points[points.length - 1];
				addCurve(p, c, null, q);
				p = q;
			}
		}

		return result;
	};

	/**
	 * Adds the rows of a curved edge as mxPolyline.paintCurvedLine paints
	 * it: the waypoints are the control points of quadratic curves that end
	 * halfway to the next waypoint, the last at the end point. With cubic,
	 * the rows of a bezier edge with 3n+1 points as paintBezierLine paints
	 * it: n cubic curves, each with the next two points as its control
	 * points. The rows are fractions of the width and the height, so the
	 * path must stretch on both axes (see isStretchable).
	 */
	function addCurveRows(geoSec, points, xmlDoc, cubic)
	{
		var b = points[0], e = points[points.length - 1];
		var w = e.x - b.x, h = e.y - b.y;
		var index = 1;

		// Adds a row that ends at (x, y), with the control points (a, bb) and
		// (c, d) of a curve
		var addRow = function(type, x, y, a, bb, c, d)
		{
			var row = createElt(xmlDoc, that.XMLNS, "Row");
			row.setAttribute("T", type);
			row.setAttribute("IX", index++);
			row.appendChild(createCellElem("X", (x - b.x) / w, xmlDoc));
			row.appendChild(createCellElem("Y", (y - b.y) / h, xmlDoc));

			if (a != null)
			{
				row.appendChild(createCellElem("A", (a - b.x) / w, xmlDoc));
				row.appendChild(createCellElem("B", (bb - b.y) / h, xmlDoc));
			}

			if (c != null)
			{
				row.appendChild(createCellElem("C", (c - b.x) / w, xmlDoc));
				row.appendChild(createCellElem("D", (d - b.y) / h, xmlDoc));
			}

			geoSec.appendChild(row);
		};

		addRow("RelMoveTo", b.x, b.y);

		if (cubic)
		{
			for (var i = 1; i + 2 < points.length; i += 3)
			{
				addRow("RelCubBezTo", points[i + 2].x, points[i + 2].y, points[i].x, points[i].y,
					points[i + 1].x, points[i + 1].y);
			}
		}
		else
		{
			for (var i = 1; i < points.length - 2; i++)
			{
				var p0 = points[i], p1 = points[i + 1];
				addRow("RelQuadBezTo", (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, p0.x, p0.y);
			}

			var c = points[points.length - 2];
			addRow("RelQuadBezTo", e.x, e.y, c.x, c.y);
		}
	};

	function createEdge(cell, layerIndex, graph, xmlDoc, parentHeight, isChild)
	{
		var state = graph.view.getState(cell, true);
		
		if (state == null || state.absolutePoints == null || state.absolutePoints.length < 2 ||
			state.absolutePoints[0] == null || state.absolutePoints[state.absolutePoints.length - 1] == null)
		{
			return null;
		}
		
		var shape = createElt(xmlDoc, that.XMLNS, "Shape");
		var vsdxId = getCellVsdxId(cell.id);
		shape.setAttribute("ID", vsdxId);
		shape.setAttribute("NameU", "Dynamic connector." + vsdxId);
		shape.setAttribute("Name", "Dynamic connector." + vsdxId);
		shape.setAttribute("Type", "Shape");
		shape.setAttribute("Master", "4"); //Dynamic Connector Master
			
		var s = vsdxCanvas.state;
		var shiftX = (isChild) ? 0 : vsdxCanvas.shiftX;
		var shiftY = (isChild) ? 0 : vsdxCanvas.shiftY;

		// Points of the edge in the coordinates of its parent (the canvas is
		// translated by the groups, see convertMxCell2Shape) and in those of
		// the parent in Visio (y up)
		var local = [], points = [];

		for (var i = 0; i < state.absolutePoints.length; i++)
		{
			var p = state.absolutePoints[i];

			if (p != null)
			{
				var lp = new mxPoint(p.x * s.scale + s.dx, p.y * s.scale + s.dy);
				local.push(lp);
				points.push(new mxPoint(lp.x + shiftX, parentHeight - lp.y - shiftY));
			}
		}

		var b = points[0], e = points[points.length - 1];
		var w = e.x - b.x, h = e.y - b.y;

		// The connector spans from its begin point to its end point. Its own
		// formulas (see the master) are written again as the cells of the
		// shape replace them, so that the shape follows BeginX and EndX when
		// Visio moves a terminal (as draw2visio does).
		shape.appendChild(createCellElemScaled("PinX", (b.x + e.x) / 2, xmlDoc, "GUARD((BeginX+EndX)/2)"));
		shape.appendChild(createCellElemScaled("PinY", (b.y + e.y) / 2, xmlDoc, "GUARD((BeginY+EndY)/2)"));
		shape.appendChild(createCellElemScaled("Width", w, xmlDoc, "GUARD(EndX-BeginX)"));
		shape.appendChild(createCellElemScaled("Height", h, xmlDoc, "GUARD(EndY-BeginY)"));
		shape.appendChild(createCellElemScaled("LocPinX", w / 2, xmlDoc, "GUARD(Width*0.5)"));
		shape.appendChild(createCellElemScaled("LocPinY", h / 2, xmlDoc, "GUARD(Height*0.5)"));

		// Frame of the label in the coordinates of the parent in draw.io: its
		// origin is the begin point, as in Visio (see mxVsdxCanvas2D.text)
		var lb = local[0], le = local[local.length - 1];
		vsdxCanvas.newEdge(shape, state, xmlDoc, new mxRectangle(lb.x, le.y, le.x - lb.x, lb.y - le.y), local);
		
		//Formula is used to make the edge dynamic (the glue to a connection
		//point replaces it, see convertMxModel2Page)
		shape.appendChild(createCellElemScaled("BeginX", b.x, xmlDoc, "_WALKGLUE(BegTrigger,EndTrigger,WalkPreference)"));
		shape.appendChild(createCellElemScaled("BeginY", b.y, xmlDoc, "_WALKGLUE(BegTrigger,EndTrigger,WalkPreference)"));
		shape.appendChild(createCellElemScaled("EndX", e.x, xmlDoc, "_WALKGLUE(EndTrigger,BegTrigger,WalkPreference)"));
		shape.appendChild(createCellElemScaled("EndY", e.y, xmlDoc, "_WALKGLUE(EndTrigger,BegTrigger,WalkPreference)"));

		//Formula is used to make the edge dynamic (specify source id and target id),
		//glued to the terminals that are painted (a collapsed group for a cell
		//inside it), as the Connects (see convertMxModel2Page)
		var source = graph.view.getVisibleTerminal(cell, true);
		var target = graph.view.getVisibleTerminal(cell, false);
		shape.appendChild(createCellElem("BegTrigger", "2", xmlDoc, source? "_XFTRIGGER(Sheet."+ getCellVsdxId(source.id) +"!EventXFMod)" : null));
		shape.appendChild(createCellElem("EndTrigger", "2", xmlDoc, target? "_XFTRIGGER(Sheet."+ getCellVsdxId(target.id) +"!EventXFMod)" : null));
		shape.appendChild(createCellElem("ConFixedCode", "6", xmlDoc));
		shape.appendChild(createCellElem("LayerMember", layerIndex + "", xmlDoc));

		// Curves are relative rows where the path stretches on both axes, else
		// lines along the curve (a width or height of 0 has no relative rows).
		// ConLineRouteExt of the connector (LineRouteExt is the cell of the
		// page) keeps it a curve where Visio routes it again. A bezier edge is
		// curved also without curved=1, with cubic curves for 3n+1 points
		// (see mxPolyline.paintEdgeShape and paintBezierLine).
		var bezier = mxUtils.getValue(state.style, mxConstants.STYLE_BEZIER, false) == 1;
		var curved = (bezier || mxUtils.getValue(state.style, mxConstants.STYLE_CURVED, false) == 1) &&
			points.length > 2;
		var cubic = curved && bezier && (points.length - 1) % 3 == 0;
		var relative = curved && isStretchable(points, "x") && isStretchable(points, "y");

		if (curved)
		{
			shape.appendChild(createCellElem("ConLineRouteExt", "2", xmlDoc));
		}

		applyMxCellStyle(state, shape, xmlDoc);

		// Corners of the waypoints rounded by half of arcSize, as in mxPolyline
		if (state.style[mxConstants.STYLE_ROUNDED] == 1)
		{
			var arcSize = parseFloat(mxUtils.getValue(state.style, mxConstants.STYLE_ARCSIZE,
				mxConstants.LINE_ARCSIZE));
			shape.appendChild(createCellElemScaled("Rounding", ((isNaN(arcSize)) ?
				mxConstants.LINE_ARCSIZE : arcSize) / 2, xmlDoc));
		}
		
		//Edge special styles
		var startFill =  state.style[mxConstants.STYLE_STARTFILL];
		var startArrow = state.style[mxConstants.STYLE_STARTARROW];
		var startSize =  state.style[mxConstants.STYLE_STARTSIZE];
		
		var type = getArrowType(startArrow, startFill);
		shape.appendChild(createCellElem("BeginArrow", type, xmlDoc));
		shape.appendChild(createCellElem("BeginArrowSize", getArrowSize(startSize), xmlDoc));
		
		var endFill =  state.style[mxConstants.STYLE_ENDFILL];
		var endArrow = state.style[mxConstants.STYLE_ENDARROW];
		var endSize =  state.style[mxConstants.STYLE_ENDSIZE];
		
		var type = getArrowType(endArrow, endFill);
		shape.appendChild(createCellElem("EndArrow", type, xmlDoc));
		shape.appendChild(createCellElem("EndArrowSize", getArrowSize(endSize), xmlDoc));
		
		//Draw text first to have its shape cell elements before visio geo.
		if (state.text != null && state.text.checkBounds())
		{
			paintLabel(state);
		}
		
		var geoSec = createElt(xmlDoc, that.XMLNS, "Section");
		
		geoSec.setAttribute("N", "Geometry");
		geoSec.setAttribute("IX", "0");

		if (relative)
		{
			addCurveRows(geoSec, points, xmlDoc, cubic);
		}
		else
		{
			addLineRows(geoSec, (curved) ? getCurvePoints(points, cubic) : points, xmlDoc);
		}
		
		geoSec.appendChild(createCellElem("NoFill", "1", xmlDoc));
		geoSec.appendChild(createCellElem("NoLine", "0", xmlDoc));
		shape.appendChild(geoSec);
		
		return shape;
	};
	
	/**
	 * Returns the frame in which the shape of the given vertex paints: shapes
	 * with the direction north or south paint in their bounds turned by 90
	 * degrees (see mxShape.isPaintBoundsInverted and mxStencil.computeAspect)
	 * and are then turned by their direction (written as the Angle of the
	 * shape, see mxVsdxCanvas2D.rotate), so the Width and Height of the shape
	 * are swapped about its center.
	 */
	function getPaintFrame(state, geo)
	{
		var shape = (state != null) ? state.shape : null;

		if (shape != null && (shape.isPaintBoundsInverted() || (shape.stencil != null &&
			(shape.direction == mxConstants.DIRECTION_NORTH ||
			shape.direction == mxConstants.DIRECTION_SOUTH))))
		{
			var t = (geo.width - geo.height) / 2;

			return new mxRectangle(geo.x + t, geo.y - t, geo.height, geo.width);
		}

		return geo;
	};

	/**
	 * Swaps FlipX and FlipY of a shape with the direction north or south, as
	 * mxShape.apply swaps flipH and flipV of such shapes, which then paint
	 * flipped in their turned frame (see getPaintFrame).
	 */
	function swapDirectionFlips(state, shape)
	{
		if (state.shape != null && (state.shape.direction == mxConstants.DIRECTION_NORTH ||
			state.shape.direction == mxConstants.DIRECTION_SOUTH))
		{
			for (var node = shape.firstChild; node != null; node = node.nextSibling)
			{
				if (node.nodeName == "Cell" && (node.getAttribute("N") == "FlipX" ||
					node.getAttribute("N") == "FlipY"))
				{
					node.setAttribute("N", (node.getAttribute("N") == "FlipX") ? "FlipY" : "FlipX");
				}
			}
		}
	};

	/**
	 * Converts the given cell. shapeId is the ID of the shape (the ID of the
	 * cell if it is null), used for the shape that a group paints itself.
	 */
	function convertMxCell2Shape(cell, layerIndex, graph, xmlDoc, parentHeight, parentGeo, isChild, shapeId)
	{
		var geo = cell.geometry, origGeo = geo;
		
		if (geo != null)
		{
		  try
		  {
			//fix relative geo coordinates
			if (geo.relative && parentGeo)
			{
				origGeo = geo.clone();
				geo.x *= parentGeo.width;
				geo.y *= parentGeo.height;
				
				if (cell.vertex && geo.offset != null)
				{
					geo.x += geo.offset.x;
					geo.y += geo.offset.y;
				}
				
				geo.relative = 0;
			}
			
			var vsdxId = (shapeId != null) ? shapeId : getCellVsdxId(cell.id);
			
			if (!cell.treatAsSingle && cell.getChildCount() > 0) //Group 
			{
				// The group of a vertex has the ID of the cell, so that edges
				// glue to the group and its connection points (as draw2visio
				// does). The group of an edge (with labels as children) keeps
				// it for the connector.
				var groupId = (cell.vertex) ? vsdxId : createVsdxId();
				var innerId = (cell.vertex) ? createVsdxId() : null;

				//Create group shape as an empty shape with no geo
				var shape = createShape(groupId, geo, layerIndex, xmlDoc, parentHeight, isChild);
				shape.setAttribute("Type", "Group");
				
				//Create group shape
				var gShapes = createElt(xmlDoc, that.XMLNS, "Shapes");

				//translate the canvas using the group coordinates
				vsdxCanvas.save();
				vsdxCanvas.translate(-geo.x, -geo.y);

				//Draw the actual group shape as a child (so change its geo coord to 0,0). 
				//	In mxGraph group shape can have styles and stencil
				var newGeo = geo.clone();
				newGeo.x = 0;
				newGeo.y = 0;
				cell.setGeometry(newGeo);
				cell.treatAsSingle = true;
				var subShape = convertMxCell2Shape(cell, layerIndex, graph, xmlDoc, geo.height, geo, true, innerId);
				delete cell.treatAsSingle;
				cell.setGeometry(geo);
				
				if (subShape != null)
				{
					gShapes.appendChild(subShape);
				}
				
				//add group children
				for (var i = 0; i < cell.getChildCount(); i++)
				{
					var child = cell.children[i];
					
					var subShape = convertMxCell2Shape(child, layerIndex, graph, xmlDoc, geo.height, geo, true);
					
					if (subShape != null)
					{
						gShapes.appendChild(subShape);
					}
				}
				
				shape.appendChild(gShapes);
				
				//restore the canvas to before group translation 
				vsdxCanvas.restore();
				
				return shape;
			}
			else if (cell.vertex)
			{
				var state = graph.view.getState(cell, true);
				var frame = getPaintFrame(state, geo);
				var shape = createShape(vsdxId, frame, layerIndex, xmlDoc, parentHeight, isChild);

				if (state != null)
				{
					applyMxCellStyle(state, shape, xmlDoc);
					swapDirectionFlips(state, shape);
					vsdxCanvas.newShape(shape, state, xmlDoc, frame);

					//Draw text first to have its shape cell elements before visio geo.
					if (state.text != null && state.text.checkBounds())
					{
						paintLabel(state);
					}
					if (state.shape != null && state.shape.checkBounds())
					{
						vsdxCanvas.save();
						state.shape.paint(vsdxCanvas);
						vsdxCanvas.restore();
					}
					
					shape.appendChild(vsdxCanvas.getShapeGeo());
					vsdxCanvas.endShape();
					shape.setAttribute("Type", vsdxCanvas.getShapeType());
				}

				return shape;
			}
			else
			{
				return createEdge(cell, layerIndex, graph, xmlDoc, parentHeight, isChild);
			}
		  }
		  finally
		  {
			cell.geometry = origGeo;	
		  }
		}
		else
		{
			return null;
		}
	};

	
	function convertMxModel2Page(graph, modelAttrib)
	{
        var xmlDoc = mxUtils.createXmlDocument();

        var root = createElt(xmlDoc, that.XMLNS, "PageContents");
        
        root.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns', that.XMLNS);
        root.setAttributeNS('http://www.w3.org/2000/xmlns/', "xmlns:r", that.XMLNS_R);
        root.setAttributeNS('http://www.w3.org/XML/1998/namespace', "xml:space", that.XML_SPACE);
        
        var shapes = createElt(xmlDoc, that.XMLNS, "Shapes");
        root.appendChild(shapes);

        var model = graph.model;
        
		var t = graph.view.translate;
		var s = graph.view.scale;
		var bounds = graph.getGraphBounds();

		// Moves the shapes right and down by the pages that getGraphAttributes
		// adds for negative coordinates, each axis on its own
		vsdxCanvas.shiftX = (Math.round(bounds.x / s) - t.x < 0) ? Math.ceil((t.x - bounds.x / s) /
			graph.pageFormat.width) * graph.pageFormat.width : 0;
		vsdxCanvas.shiftY = (Math.round(bounds.y / s) - t.y < 0) ? Math.ceil((t.y - bounds.y / s) /
			graph.pageFormat.height) * graph.pageFormat.height : 0;
		
		vsdxCanvas.save();
		vsdxCanvas.translate(-t.x, -t.y);
		vsdxCanvas.scale(1 / s);
		vsdxCanvas.newPage();
		
		var layers = graph.model.getChildCells(graph.model.root);

		// Top-most cells in the order of the layers and their children, as
		// Visio paints shapes in the order of the page XML (a for-in of
		// model.cells yields integer ids such as 2 or 10 first, in numeric
		// order, and the rest in the order they were added, which To Back and
		// To Front do not change). Invisible layers are not exported (see
		// collectLayers), so the LayerMember of a shape is the index of its
		// layer among the visible ones, the row of the layer section.
		for (var k = 0, layerIndex = 0; k < layers.length; k++)
		{
			if (!layers[k].visible)
			{
				continue;
			}

			var childCount = model.getChildCount(layers[k]);

			for (var j = 0; j < childCount; j++)
			{
				var cell = model.getChildAt(layers[k], j);
				var shape = convertMxCell2Shape(cell, layerIndex, graph, xmlDoc, modelAttrib.pageHeight);

				if (shape != null)
					shapes.appendChild(shape);
			}

			layerIndex++;
		}
		
        var connects = createElt(xmlDoc, that.XMLNS, "Connects");
        root.appendChild(connects);

		// Connects and glue formulas only between shapes of the page: cells of
		// invisible layers, and edges that are not painted (such as edges to a
		// cell of an invisible layer or edges in a collapsed group), are not
		// exported. An edge to a cell inside a collapsed group is glued to the
		// group, the terminal that is painted (getVisibleTerminal).
		var exported = {};
		var nodes = shapes.getElementsByTagName("Shape");

		for (var i = 0; i < nodes.length; i++)
		{
			exported[nodes[i].getAttribute("ID")] = nodes[i];
		}

		var isExported = function(cell)
		{
			return idsMap[cell.id] != null && exported[idsMap[cell.id]] != null;
		};

		// Removes the formula of BegTrigger or EndTrigger (see createEdge) of an
		// edge whose terminal is not a shape of the page
		var unglue = function(cell, name)
		{
			for (var node = exported[idsMap[cell.id]].firstChild; node != null; node = node.nextSibling)
			{
				if (node.nodeName == "Cell" && node.getAttribute("N") == name)
				{
					node.removeAttribute("F");
				}
			}
		};

		// Connection points of the shapes (see addConnectionPoint)
		var connections = {};

		// Glues the end of an exported edge to the given terminal (the one that
		// is painted): to a connection point of the terminal where the edge has
		// a constraint with a point (exitX/exitY, entryX/entryY), anywhere on
		// the terminal otherwise
		var glue = function(cell, state, source, terminal)
		{
			var name = (source) ? "Begin" : "End";
			var edge = exported[idsMap[cell.id]];
			var termId = getCellVsdxId(terminal.id);
			var termShape = exported[termId];
			var connect = createElt(xmlDoc, that.XMLNS, "Connect");
			connect.setAttribute("FromSheet", idsMap[cell.id]);
			connect.setAttribute("FromCell", name + "X");
			// visBegin or visEnd
			connect.setAttribute("FromPart", (source) ? "9" : "12");
			connect.setAttribute("ToSheet", termId);

			var termState = graph.view.getState(terminal);
			var constraint = (state != null && termState != null && model.isVertex(terminal)) ?
				graph.getConnectionConstraint(state, termState, source) : null;
			var index = (constraint != null && constraint.point != null) ?
				addConnectionPoint(termShape, getPagePoint(edge, getCellValue(edge, name + "X"),
					getCellValue(edge, name + "Y"))) : null;

			if (index != null)
			{
				var f = "PAR(PNT(Sheet." + termId + "!Connections.X" + index +
					",Sheet." + termId + "!Connections.Y" + index + "))";
				setCellFormula(edge, name + "X", f);
				setCellFormula(edge, name + "Y", f);
				connect.setAttribute("ToCell", "Connections.X" + index);
				// visConnectionPoint + the row of the point
				connect.setAttribute("ToPart", 100 + index - 1);
			}
			else
			{
				connect.setAttribute("ToCell", "PinX");
				// visWholeShape (dynamic glue)
				connect.setAttribute("ToPart", "3");
			}

			connects.appendChild(connect);
			addObjTypes(edge, termShape, model.isVertex(terminal));
		};

		// Flags of the ObjType cell (Miscellaneous section) by shape ID: Visio
		// moves a glued end only with a shape that it counts as placeable.
		// With ObjType 0 (Visio decides) a shape at the top of the page is
		// placeable, but in Visio (6 December 2026) connectors glued to members
		// of a group or to a group did not follow them. As in Visio's own
		// files, a glued member and a glued group are placeable (1,
		// visLOFlagsPlacable), and every group above a glued member or a glued
		// connector contains placeable or routable shapes (8,
		// visLOFlagsPNRGroup), 9 for both. This includes the groups that the
		// canvas makes of one vertex (parts in other colors) and the group
		// around an edge with labels. Shapes at the top of the page that are
		// not groups keep 0, as before, and so do connectors that an edge is
		// glued to: they keep 2 (visLOFlagsRoutable) of their master, Dynamic
		// connector.
		var objTypes = {};

		var addObjType = function(shape, flag)
		{
			var id = shape.getAttribute("ID");
			var entry = objTypes[id];

			if (entry == null)
			{
				entry = {shape: shape, flags: 0};
				objTypes[id] = entry;
			}

			entry.flags |= flag;
		};

		var addObjTypes = function(edge, termShape, vertex)
		{
			if (vertex && (getParentShape(termShape) != null || termShape.getAttribute("Type") == "Group"))
			{
				addObjType(termShape, 1);
			}

			var shapes = [edge, termShape];

			for (var i = 0; i < shapes.length; i++)
			{
				for (var p = getParentShape(shapes[i]); p != null; p = getParentShape(p))
				{
					addObjType(p, 8);
				}
			}
		};

		// Adds a connection point at the given point of the page to the given
		// shape, once for the points of all edges that end there, and returns
		// its row (from 1, Connections.X1 is the first row). The point is a
		// fraction of the width and the height of the shape, so that it moves
		// with the shape when Visio resizes it.
		var addConnectionPoint = function(shape, pt)
		{
			var lp = getLocalPoint(shape, pt.x, pt.y);
			var w = getCellValue(shape, "Width"), h = getCellValue(shape, "Height");
			var fx = (Math.abs(w) > 1e-9) ? that.formatFactor(lp.x / w) : null;
			var fy = (Math.abs(h) > 1e-9) ? that.formatFactor(lp.y / h) : null;
			var id = shape.getAttribute("ID");
			var key = ((fx != null) ? fx : lp.x.toFixed(6)) + "," + ((fy != null) ? fy : lp.y.toFixed(6));
			var entry = connections[id];

			if (entry == null)
			{
				entry = {keys: {}, count: 0, section: createElt(xmlDoc, that.XMLNS, "Section")};
				entry.section.setAttribute("N", "Connection");
				connections[id] = entry;

				// Before the text, the data and the children of the shape
				var before = null;

				for (var node = shape.firstChild; node != null && before == null; node = node.nextSibling)
				{
					if (/^(Text|Data[123]|ForeignData|Shapes)$/.test(node.nodeName))
					{
						before = node;
					}
				}

				shape.insertBefore(entry.section, before);
			}

			if (entry.keys[key] == null)
			{
				var row = createElt(xmlDoc, that.XMLNS, "Row");
				row.setAttribute("IX", entry.count);
				row.appendChild(createCellElem("X", lp.x, xmlDoc, (fx != null) ? "Width*" + fx : null));
				row.appendChild(createCellElem("Y", lp.y, xmlDoc, (fy != null) ? "Height*" + fy : null));
				entry.section.appendChild(row);
				entry.keys[key] = ++entry.count;
			}

			return entry.keys[key];
		};

        //Second pass to add edges (connections)
		for (var id in model.cells) 
		{
			var cell = model.cells[id];

			if (cell.edge && isExported(cell))
			{
				var state = graph.view.getState(cell);
				var source = graph.view.getVisibleTerminal(cell, true);
				var target = graph.view.getVisibleTerminal(cell, false);

				if (source && isExported(source))
				{
					glue(cell, state, true, source);
				}
				else if (source)
				{
					unglue(cell, "BegTrigger");
				}
				
				if (target && isExported(target))
				{
					glue(cell, state, false, target);
				}
				else if (target)
				{
					unglue(cell, "EndTrigger");
				}
			}
		}

		for (var id in objTypes)
		{
			setCell(objTypes[id].shape, "ObjType", objTypes[id].flags, xmlDoc);
		}

		xmlDoc.appendChild(root);

		vsdxCanvas.restore();

		return xmlDoc;
	};

	function writeXmlDoc2Zip(zip, name, xmlDoc, noHeader)
	{
		zip.file(name, (noHeader? "" : "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>") + mxUtils.getXml(xmlDoc, '\n'));
	};
	
	function addPagesXML(zip, pages) 
	{
		var pagesXmlDoc = mxUtils.createXmlDocument();
		var pagesRelsXmlDoc = mxUtils.createXmlDocument();
	
		var pagesRoot = createElt(pagesXmlDoc, that.XMLNS, "Pages");
		pagesRoot.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns', that.XMLNS);
		pagesRoot.setAttributeNS('http://www.w3.org/2000/xmlns/', "xmlns:r", that.XMLNS_R);
		pagesRoot.setAttributeNS('http://www.w3.org/XML/1998/namespace', "xml:space", that.XML_SPACE);

		var pagesRelsRoot = createElt(pagesRelsXmlDoc, that.RELS_XMLNS, "Relationships");
		
		for (var i = 1; i <= pages.length; i++) 
		{
			var page = pages[i - 1];
			var name = page.name;
			var pageName = "page" + i + ".xml";
			
			var pageE = createElt(pagesXmlDoc, that.XMLNS, "Page");
			pageE.setAttribute("ID", i-1);
			pageE.setAttribute("NameU", name);
			pageE.setAttribute("Name", name);
		
			var pageSheet = createElt(pagesXmlDoc, that.XMLNS, "PageSheet");
			var modelAttr = page.modelAttrib;
			
			pageSheet.appendChild(createCellElemScaled("PageWidth", modelAttr['pageWidth'], pagesXmlDoc));
			pageSheet.appendChild(createCellElemScaled("PageHeight", modelAttr['pageHeight'], pagesXmlDoc));
			pageSheet.appendChild(createCellElem("PageScale", modelAttr['pageScale'], pagesXmlDoc));
			pageSheet.appendChild(createCellElem("DrawingScale", 1, pagesXmlDoc));
		
			var relE = createElt(pagesXmlDoc, that.XMLNS,"Rel");
			relE.setAttributeNS(that.XMLNS_R, "r:id", "rId" + i);

			//Add Layers
			var layerSec = createElt(pagesXmlDoc, that.XMLNS, "Section");
			layerSec.setAttribute("N", "Layer");

			var layers = page.layers;
			
			for (var k = 0; k < layers.length; k++)
			{
				var layerRow = createElt(pagesXmlDoc, that.XMLNS, "Row");
				layerRow.setAttribute("IX", k + "");
	
				layerSec.appendChild(layerRow)
				
				layerRow.appendChild(createCellElem("Name", layers[k].name, pagesXmlDoc));
				layerRow.appendChild(createCellElem("Color", '255', pagesXmlDoc));
				layerRow.appendChild(createCellElem("Status", '0', pagesXmlDoc));
				layerRow.appendChild(createCellElem("Visible", layers[k].visible? '1' : '0', pagesXmlDoc));
				layerRow.appendChild(createCellElem("Print", '1', pagesXmlDoc));
				layerRow.appendChild(createCellElem("Active", '0', pagesXmlDoc));
				layerRow.appendChild(createCellElem("Lock", layers[k].locked? '1' : '0', pagesXmlDoc));
				layerRow.appendChild(createCellElem("Snap", '1', pagesXmlDoc));
				layerRow.appendChild(createCellElem("Glue", '1', pagesXmlDoc));
				layerRow.appendChild(createCellElem("NameUniv", layers[k].name, pagesXmlDoc));
				layerRow.appendChild(createCellElem("ColorTrans", '0', pagesXmlDoc));
			}
			
			pageSheet.appendChild(layerSec);
			
			pageE.appendChild(pageSheet);
			pageE.appendChild(relE);
			pagesRoot.appendChild(pageE);
			
			var relationship = createElt(pagesRelsXmlDoc, that.RELS_XMLNS, "Relationship");
			relationship.setAttribute("Id", "rId" + i);
			relationship.setAttribute("Type", that.PAGES_TYPE);
			relationship.setAttribute("Target", pageName);
			pagesRelsRoot.appendChild(relationship);
			
			//write the page docs and their relationships
			writeXmlDoc2Zip(zip, that.VISIO_PAGES + pageName, page.xmlDoc);
			addImagesRels(zip, i, page.images);
		}
		
		pagesXmlDoc.appendChild(pagesRoot);
		pagesRelsXmlDoc.appendChild(pagesRelsRoot);
		writeXmlDoc2Zip(zip, that.VISIO_PAGES + "pages.xml", pagesXmlDoc);
		writeXmlDoc2Zip(zip, that.VISIO_PAGES + "_rels/pages.xml.rels", pagesRelsXmlDoc);
	}

	function addImagesRels(zip, pIndex, imgs)
	{
		//create a new page rels file
		var fId = that.VISIO_PAGES_RELS + "page" + pIndex + ".xml.rels";
		var pageRelDoc = mxUtils.createXmlDocument();

		var relationships = createElt(pageRelDoc, that.RELS_XMLNS, "Relationships");

		//Add master relationship (rId1)
		var relationship = createElt(pageRelDoc, that.RELS_XMLNS, "Relationship");
        relationship.setAttribute("Type", "http://schemas.microsoft.com/visio/2010/relationships/master");
        relationship.setAttribute("Id", "rId1");
        relationship.setAttribute("Target", "../masters/master1.xml");
        relationships.appendChild(relationship);

		//create rels of image files
		if (imgs.length > 0)
		{
    		for (var i = 0; i < imgs.length; i++)
			{
    			var relationship = createElt(pageRelDoc, that.RELS_XMLNS, "Relationship");
    	        relationship.setAttribute("Type", that.XMLNS_R + "/image");
    	        relationship.setAttribute("Id", "rId" + (i+2));
    	        relationship.setAttribute("Target", "../media/" + imgs[i]);
    	        
    	        relationships.appendChild(relationship);
			}
    	}
		pageRelDoc.appendChild(relationships);
    	writeXmlDoc2Zip(zip, fId, pageRelDoc);
	};
	/**
	 * 
	 * Convert current Editor UI pages into a vdsx file
	 * @return true if successful, false otherwise 
	 */
	this.exportCurrentDiagrams = function (currentPageOnly)
	{
		// Editors without a spinner, such as embedded editors, export as well
		var spinner = (editorUi.spinner != null) ? editorUi.spinner :
			{spin: function() { return true; }, stop: function() {}};

		try 
		{
			if (spinner.spin(document.body, mxResources.get('exporting')))
			{
				var zip = new JSZip();
			    
				//init class global variables
				vsdxCanvas.init(zip, createVsdxId);
				idsMap = {};
				idsCounter = 1;
				
				// Exported pages in the order of the file
				var pages = [];
				
				function collectLayers(graph)
				{
					var layers = graph.model.getChildCells(graph.model.root);
					var result = [];
					
					for (var k = 0; k < layers.length; k++)
					{
						//KNOWN We don't export invisible layers, we may support it later but we need to have a full cell state for invisible cells
						if (layers[k].visible)
						{
							result.push({
								name: layers[k].value || 'Background',
								visible: layers[k].visible,
								locked: layers[k].style && layers[k].style.indexOf('locked=1') >= 0 
							});
						}
					}
					
					return result;
				};
				
				// Lowercase names of the pages and the next number to try for a
				// name, so that many pages with the same name are added in linear
				// time (no prototype, as a page can be named __proto__)
				var usedNames = Object.create(null);
				var nextNumbers = Object.create(null);
				
				function addPage(name, graph)
				{
					// Visio needs unique page names. The numbers before the next
					// number of a name are used, as names are never removed.
					name = name || mxResources.get('pageWithNumber', [pages.length + 1]);
					var key = name.toLowerCase();
					var unique = name;
					
					if (usedNames[key])
					{
						var n = nextNumbers[key] || 2;
						
						while (usedNames[key + ' (' + n + ')'])
						{
							n++;
						}
						
						unique = name + ' (' + n + ')';
						nextNumbers[key] = n + 1;
					}
					
					usedNames[unique.toLowerCase()] = true;
					
					var modelAttrib = getGraphAttributes(graph);
					var xmlDoc = convertMxModel2Page(graph, modelAttrib);
					
					pages.push({name: unique, xmlDoc: xmlDoc, layers: collectLayers(graph),
						modelAttrib: modelAttrib, images: vsdxCanvas.images});
				};
				
				if (editorUi.pages != null) 
				{
					function exportPage(page)
					{
						addPage(page.getName(), editorUi.editor.graph);
					};
					
					var selectedCells = editorUi.editor.graph.getSelectionCells();
					var currentPage = editorUi.currentPage;
					
					if (currentPageOnly)
					{
						exportPage(currentPage);
					}
					else
					{
						for (var i=0; i < editorUi.pages.length; i++)
						{
							var page = editorUi.pages[i];
							
							if (editorUi.currentPage != page)
							{
								editorUi.selectPage(page, true);
							}
							
							exportPage(page);
						}
						
						if (currentPage != editorUi.currentPage)
						{
							editorUi.selectPage(currentPage, true);
						}
						
						editorUi.editor.graph.setSelectionCells(selectedCells);
					}
				}
				else
				{
					addPage("Page1", editorUi.editor.graph);
				}
				
				createVsdxSkeleton(zip, pages.length);

				var createZipFile = function() 
				{
					try
					{
						// Writes the pages and their relationships after loading,
						// as names and types of images from URLs come from the
						// responses
						addPagesXML(zip, pages);
					}
					catch (e)
					{
						console.log(e);
						spinner.stop();
						editorUi.handleError(e);
						
						return;
					}
					
					zip.generateAsync({type:"base64"}).then(
						function(content) 
						{
							spinner.stop();
							var basename = editorUi.getBaseFilename();
						    editorUi.saveData(basename + ".vsdx", 'vsdx', content,
						    	'application/vnd.visio2013', true);
						}
					);
				};
				
				if (vsdxCanvas.filesLoading > 0)
				{
					// wait until all media files are loaded
					vsdxCanvas.onFilesLoaded = createZipFile;
				}
				else
				{
					createZipFile();
				}
			}
			
			return true;
		}
		catch(e) 
		{
			console.log(e);
			spinner.stop();
			return false;
		}
	};	
}

VsdxExport.prototype.CONVERSION_FACTOR = 40 * 2.54; //screenCoordinatesPerCm (40) x CENTIMETERS_PER_INCHES (2.54)

/**
 * A connector's path stretches on an axis only where its span there is at
 * least 1 / MAX_STRETCH of the extent of the path (see isStretchable).
 */
VsdxExport.MAX_STRETCH = 10;

/**
 * A path stretches with its connector on the given axis ("x" or "y") only
 * where the span of the connector (Width or Height, from the first to the
 * last of the points) is not 0 and is at least 1 / MAX_STRETCH of the
 * extent of the path on that axis, with the given extra point (the anchor of
 * the label of the edge) if there is one: as factors of a tiny span, the
 * points of a path that goes far off it would move many times as far as an
 * end that Visio moves (a bend 100 px off a span of 1 px moves 100 inches
 * for each inch). Tolerances: 1e-6 px for a span of 0, 1e-6 px at the limit.
 */
VsdxExport.prototype.isStretchable = function(points, axis, extra)
{
	var span = Math.abs(points[points.length - 1][axis] - points[0][axis]);
	var min = (extra != null) ? extra[axis] : points[0][axis], max = min;

	for (var i = 0; i < points.length; i++)
	{
		min = Math.min(min, points[i][axis]);
		max = Math.max(max, points[i][axis]);
	}

	return span > 1e-6 && span * VsdxExport.MAX_STRETCH >= max - min - 1e-6;
};

/**
 * At most this many px between the lines of a curve that is written as lines
 * and the curve (see getCurvePoints).
 */
VsdxExport.CURVE_TOLERANCE = 0.5;

/**
 * Returns the given factor for a formula such as Width*0.25, with at most ten
 * decimals and without an exponent, which formulas do not take.
 */
VsdxExport.prototype.formatFactor = function(value)
{
	var result = (Math.round(value * 1e10) / 1e10).toFixed(10).replace(/\.?0+$/, '');

	return (result == '-0') ? '0' : result;
};
VsdxExport.prototype.PAGES_TYPE = "http://schemas.microsoft.com/visio/2010/relationships/page";
VsdxExport.prototype.RELS_XMLNS = "http://schemas.openxmlformats.org/package/2006/relationships";
VsdxExport.prototype.XML_SPACE = "preserve";
VsdxExport.prototype.XMLNS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
VsdxExport.prototype.XMLNS = "http://schemas.microsoft.com/office/visio/2012/main";
VsdxExport.prototype.VISIO_PAGES = "visio/pages/";
VsdxExport.prototype.PREFEX = "com/mxgraph/io/vsdx/resources/export/";
VsdxExport.prototype.VSDX_ENC = "ISO-8859-1";
VsdxExport.prototype.PART_NAME = "PartName";
VsdxExport.prototype.CONTENT_TYPES_XML = "[Content_Types].xml";
VsdxExport.prototype.VISIO_PAGES_RELS = "visio/pages/_rels/";
VsdxExport.prototype.ARROWS_MAP = {
	"none|1": 0, "none|0": 0, "open|1": 1, "open|0": 1, "block|1": 4, "block|0": 14, "classic|1": 5, "classic|0": 17,
	"oval|1": 10, "oval|0": 20, "diamond|1": 22, "diamond|0": 22, "blockThin|1": 2, "blockThin|0": 15, "dash|1": 23, "dash|0": 23,
	"ERone|1": 24, "ERone|0": 24, "ERmandOne|1": 25, "ERmandOne|0": 25, "ERmany|1": 27, "ERmany|0": 27, "ERoneToMany|1": 28, "ERoneToMany|0": 28,
	"ERzeroToMany|1": 29, "ERzeroToMany|0": 29, "ERzeroToOne|1": 30, "ERzeroToOne|0": 30, "openAsync|1": 9, "openAsync|0": 9,
	// The arrowheads of Visio that look the closest (it has no filled
	// diamond, 11 is a filled square, 23 a slash)
	"classicThin|1": 8, "classicThin|0": 19, "openThin|1": 12, "openThin|0": 12, "diamondThin|1": 22, "diamondThin|0": 22,
	"async|1": 9, "async|0": 9, "circle|1": 10, "circle|0": 20, "circlePlus|1": 10, "circlePlus|0": 20,
	"box|1": 11, "box|0": 21, "cross|1": 23, "cross|0": 23, "halfCircle|1": 20, "halfCircle|0": 20,
	"doubleBlock|1": 39, "doubleBlock|0": 40
};

/**
 * LinePattern of Visio for the dash patterns of the Format panel (dashPattern,
 * the default dashed is 9).
 */
VsdxExport.prototype.DASH_PATTERNS = {
	"8 8": 2, "12 12": 16, "8 4 1 4": 4, "1 1": 10, "1 2": 3, "1 4": 17
};

/**
 * Copyright (c) 2006-2017, JGraph Holdings Ltd
 */
/**
 * Class: mxVsdxCanvas2D
 *
 * Constructor: mxVsdxCanvas2D
 *
 * Constructs a new abstract canvas.
 */
function mxVsdxCanvas2D()
{
	mxAbstractCanvas2D.call(this);
	this.pageIndex = 0;
};

/**
 * Extends mxAbstractCanvas2D
 */
mxUtils.extend(mxVsdxCanvas2D, mxAbstractCanvas2D);


/**
 * Variable: textEnabled
 * 
 * Specifies if text output should be enabled. Default is true.
 */
mxVsdxCanvas2D.prototype.textEnabled = true;

/**
 * Variable: paintingLabel
 * 
 * True while VsdxExport paints the label of the cell, which is painted in page
 * coordinates, so <text> flips it with the shape. Text that shapes paint
 * themselves (stencil text, c.text in shapes) is in the unflipped coordinates
 * of the shape, which the flips of the Visio shape turn like draw.io does.
 */
mxVsdxCanvas2D.prototype.paintingLabel = false;

/**
 * Function: init
 *  
 * Initialize the canvas for a new vsdx file. createShapeId returns a new ID
 * for a Shape that the canvas adds to the current shape (see VsdxExport).
 */
mxVsdxCanvas2D.prototype.init = function (zip, createShapeId)
{
	this.filesLoading = 0;
	this.zip = zip;
	this.createShapeId = createShapeId;
};

/**
 * Function: onFilesLoaded
 *  
 * Called after all pending files have finished loading.
 */
mxVsdxCanvas2D.prototype.onFilesLoaded = function ()
{
	// hook for subclassers
};

/**
 * Function: createElt
 *  
 * Create a new geo section.
 */
mxVsdxCanvas2D.prototype.createElt = function (name)
{
	return (this.xmlDoc.createElementNS != null) ? this.xmlDoc.createElementNS(VsdxExport.prototype.XMLNS, name) :
		this.xmlDoc.createElement(name);
};


/**
 * Function: createGeoSec
 *  
 * Create a new geo section.
 */
mxVsdxCanvas2D.prototype.createGeoSec = function ()
{
	if (this.geoSec != null)
	{
		this.shape.appendChild(this.geoSec);
	}
	
	var geoSec = this.createElt("Section");
	
	geoSec.setAttribute("N", "Geometry");
	geoSec.setAttribute("IX", this.geoIndex++);
	
	this.geoSec = geoSec;
	this.geoStepIndex = 1;
	this.lastX = 0;
	this.lastY = 0;
	this.lastMoveToX = 0;
	this.lastMoveToY = 0;

	if (this.unpaintedGeoSecs != null)
	{
		this.unpaintedGeoSecs.push(geoSec);
	}

	if (this.pathGeoSecs != null)
	{
		this.pathGeoSecs.push(geoSec);
	}
};

/**
 * Function: hideUnpaintedGeoSecs
 *  
 * Hides the geometry sections of the current path if it was not filled or
 * stroked, as the other canvases drop such paths (eg. the bodies of table
 * rows with swimlaneBody=0). Visio would paint them with the line of the
 * shape. The sections of a filled or stroked path are kept as they are.
 */
mxVsdxCanvas2D.prototype.hideUnpaintedGeoSecs = function ()
{
	if (this.unpaintedGeoSecs != null)
	{
		for (var i = 0; i < this.unpaintedGeoSecs.length; i++)
		{
			var geoSec = this.unpaintedGeoSecs[i];

			if (geoSec.firstChild != null)
			{
				geoSec.appendChild(this.createCellElem("NoFill", "1"));
				geoSec.appendChild(this.createCellElem("NoLine", "1"));
			}
		}

		this.unpaintedGeoSecs = [];
	}
};


/**
 * Function: newShape
 *  
 * Create a new shape. frame is the box in which the shape paints, the
 * geometry of the cell if it is null (see getPaintFrame in VsdxExport).
 */
mxVsdxCanvas2D.prototype.newShape = function (shape, cellState, xmlDoc, frame)
{
	this.geoIndex = 0;
	this.shape = shape;
	this.cellState = cellState;
	this.xmGeo = (frame != null) ? frame : cellState.cell.geometry;
	this.edgeFrame = false;
	this.edgePoints = null;

	// The rotation that the shape writes as its Angle (see rotate)
	this.shapeRotation = (cellState.shape != null && cellState.shape.checkBounds()) ?
		cellState.shape.getShapeRotation() : 0;
	this.xmlDoc = xmlDoc;
	this.geoSec = null;
	this.shapeImg = null;
	this.shapeType = "Shape";
	this.unpaintedGeoSecs = [];
	this.pathGeoSecs = [];
	this.geoSecPaints = [];
	this.textSubShapes = [];
	this.shapeText = false;
	
	this.createGeoSec();
};


/**
 * Function: newEdge
 *  
 * Create a new edge. frame is the box from the begin point (x, y + height)
 * to the end point (x + width, y) of the edge in the coordinates of its
 * parent, where the width and the height may be negative or zero (see
 * createEdge in VsdxExport). points are the points of the path in the same
 * coordinates, from the begin to the end point (the ends of the frame if
 * they are null).
 */
mxVsdxCanvas2D.prototype.newEdge = function (shape, cellState, xmlDoc, frame, points)
{
	this.shape = shape;
	this.cellState = cellState;
	this.xmGeo = frame;
	this.edgeFrame = true;
	this.edgePoints = (points != null) ? points : [new mxPoint(frame.x, frame.y + frame.height),
		new mxPoint(frame.x + frame.width, frame.y)];
	this.shapeRotation = 0;
	this.xmlDoc = xmlDoc;
	this.unpaintedGeoSecs = null;
	this.pathGeoSecs = null;
	this.geoSecPaints = null;
	this.textSubShapes = null;
};

/**
 * Function: endShape
 *  
 * End current shape.
 */
mxVsdxCanvas2D.prototype.endShape = function ()
{
	this.hideUnpaintedGeoSecs();
	this.applyGeoSecPaints(this.textSubShapes != null && this.textSubShapes.length > 0);
	this.addTextSubShapes();

	if (this.shapeImg != null)
	{
		// Keeps the elements for images whose type is known after loading
		// (shapes with the same image share shapeImg, see image)
		this.shapeImg.nodes.push(this.addForeignData(this.shapeImg.type, this.shapeImg.id));
	}
};


/**
 * Function: newPage
 *  
 * Start a new page.
 */
mxVsdxCanvas2D.prototype.newPage = function ()
{
	this.images = [];
	this.imageCache = Object.create(null);
	this.pageIndex++;
};

/**
 * Function: newPage
 *  
 * Start a new page.
 */
mxVsdxCanvas2D.prototype.getShapeType = function ()
{
	return this.shapeType;
};

/**
 * Function: getShapeGeo
 *  
 * return the current geo section.
 */
mxVsdxCanvas2D.prototype.getShapeGeo = function ()
{
	return this.geoSec;
};

/**
 * Function: createCellElemScaled
 * 
 * Creates a cell element and scale the value.
 */
mxVsdxCanvas2D.prototype.createCellElemScaled = function (name, val, formula)
{
	return this.createCellElem(name, val / VsdxExport.prototype.CONVERSION_FACTOR, formula);
};

/**
 * Function: createCellElem
 * 
 * Creates a cell element.
 */
mxVsdxCanvas2D.prototype.createCellElem = function (name, val, formula)
{
	var cell = this.createElt("Cell");
	cell.setAttribute("N", name);
	cell.setAttribute("V", val);
	
	if (formula) cell.setAttribute("F", formula);

	return cell;
};

mxVsdxCanvas2D.prototype.createRowScaled = function(type, index, x, y, a, b, c , d, xF, yF, aF, bF, cF, dF) 
{
	return this.createRowRel(type, index, x / VsdxExport.prototype.CONVERSION_FACTOR, y / VsdxExport.prototype.CONVERSION_FACTOR,
			a / VsdxExport.prototype.CONVERSION_FACTOR, b / VsdxExport.prototype.CONVERSION_FACTOR,
			c / VsdxExport.prototype.CONVERSION_FACTOR, d / VsdxExport.prototype.CONVERSION_FACTOR,
			xF, yF, aF, bF, cF, dF);
};

mxVsdxCanvas2D.prototype.createRowRel = function(type, index, x, y, a, b, c , d, xF, yF, aF, bF, cF, dF) 
{
	var row = this.createElt("Row");
	row.setAttribute("T", type);
	row.setAttribute("IX", index);
	row.appendChild(this.createCellElem("X", x, xF));
	row.appendChild(this.createCellElem("Y", y, yF));
	
	if (a != null && isFinite(a)) row.appendChild(this.createCellElem("A", a, aF));
	if (b != null && isFinite(b)) row.appendChild(this.createCellElem("B", b, bF));
	if (c != null && isFinite(c)) row.appendChild(this.createCellElem("C", c, cF));
	if (d != null && isFinite(d)) row.appendChild(this.createCellElem("D", d, dF));
	
	return row;
};


/**
 * Function: begin
 * 
 * Extends superclass to create path.
 */
mxVsdxCanvas2D.prototype.begin = function()
{
	this.hideUnpaintedGeoSecs();

	if (this.pathGeoSecs != null)
	{
		this.pathGeoSecs = [];
	}

	if (this.geoStepIndex > 1)
	{
		this.createGeoSec();
	}
	else
	{
		if (this.unpaintedGeoSecs != null)
		{
			this.unpaintedGeoSecs.push(this.geoSec);
		}

		if (this.pathGeoSecs != null)
		{
			this.pathGeoSecs.push(this.geoSec);
		}
	}
};

/**
 * Function: rect
 * 
 * Private helper function to create SVG elements
 */
mxVsdxCanvas2D.prototype.rect = function(x, y, w, h)
{
	// Starts a new path as in mxSvgCanvas2D. The corners are relative to the
	// size of the shape (RelMoveTo, RelLineTo), so that they follow a resize
	// in Visio.
	this.begin();
	this.moveTo(x, y);
	this.lineTo(x + w, y);
	this.lineTo(x + w, y + h);
	this.lineTo(x, y + h);
	this.close();
};

/**
 * Function: roundrect
 * 
 * Private helper function to create SVG elements
 */
mxVsdxCanvas2D.prototype.roundrect = function(x, y, w, h, dx, dy)
{
	this.rect(x, y, w, h);

	// Rounding applies to the whole shape in Visio, so the first rounded
	// rectangle of the shape gives it (this assumes that dx and dy are equal),
	// in the cells of the shape before its sections and text (the label is
	// painted first)
	var next = null;

	for (var child = this.shape.firstChild; child != null; child = child.nextSibling)
	{
		if (child.nodeName != "Cell")
		{
			next = (next != null) ? next : child;
		}
		else if (child.getAttribute("N") == "Rounding")
		{
			return;
		}
	}

	this.shape.insertBefore(this.createCellElemScaled("Rounding", dx * this.state.scale), next);
};

/**
 * Function: ellipse
 * 
 * Private helper function to create SVG elements
 */
mxVsdxCanvas2D.prototype.ellipse = function(x, y, w, h)
{
	// Starts a new path as in mxSvgCanvas2D
	this.begin();
	
	if (this.geoStepIndex > 1)	this.createGeoSec();
	
	var s = this.state;
	var geo = this.xmGeo;
	var gh = geo.height * s.scale;
	var gw = geo.width * s.scale;

	if (s.localTransform != null)
	{
		// Center and the points on the left and top of the ellipse
		var pts = [this.transformPoint(x + w / 2, y + h / 2),
			this.transformPoint(x, y + h / 2), this.transformPoint(x + w / 2, y)];

		for (var i = 0; i < pts.length; i++)
		{
			pts[i].x = (pts[i].x - geo.x + s.dx) * s.scale;
			pts[i].y = (geo.height - pts[i].y + geo.y - s.dy) * s.scale;
		}

		this.geoSec.appendChild(this.createRowScaled("Ellipse", this.geoStepIndex++,
			pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y,
			"Width*" + (pts[0].x / gw), "Height*" + (pts[0].y / gh),
			"Width*" + (pts[1].x / gw), "Height*" + (pts[1].y / gh),
			"Width*" + (pts[2].x / gw), "Height*" + (pts[2].y / gh)));

		return;
	}

	w = w * s.scale;
	h = h * s.scale;
	x = (x - geo.x + s.dx) * s.scale;
	y = gh + (-y + geo.y - s.dy) * s.scale;

	var xWr = (x + w/2) / gw;
	var yHr = (y - h/2) / gh;
	var aWr = x / gw;
	var bHr = (y - h/2) / gh;
	var cWr = (x + w/2) / gw;
	var dHr = y / gh;
	
	this.geoSec.appendChild(this.createRowScaled("Ellipse", this.geoStepIndex++, x + w/2, y - h/2, x, y - h/2, x + w/2, y
			, "Width*" + xWr, "Height*" + yHr, "Width*" + aWr, "Height*" + bHr, "Width*" + cWr, "Height*" + dHr));
};

/**
 * Function: moveTo
 * 
 * Moves the current path the given point.
 * 
 * Parameters:
 * 
 * x - Number that represents the x-coordinate of the point.
 * y - Number that represents the y-coordinate of the point.
 */
mxVsdxCanvas2D.prototype.moveTo = function(x, y)
{
	//MoveTo inside a geo usually produce incorrect fill
	if (this.geoStepIndex > 1)	this.createGeoSec();
	
	this.lastMoveToX = x;
	this.lastMoveToY = y;
	this.lastX = x;
	this.lastY = y;	

	var pt = this.transformPoint(x, y);
	x = pt.x;
	y = pt.y;

	var geo = this.xmGeo;
	var s = this.state;
	x = (x - geo.x + s.dx) * s.scale;
	y = (geo.height - y + geo.y - s.dy) * s.scale;
	var h = geo.height * s.scale;
	var w = geo.width * s.scale;

	// A shape without width or height has its points at 0 of that size
	this.geoSec.appendChild(this.createRowRel("RelMoveTo", this.geoStepIndex++,
		(w != 0) ? x / w : 0, (h != 0) ? y / h : 0));
};

/**
 * Function: lineTo
 * 
 * Draws a line to the given coordinates.
 * 
 * Parameters:
 * 
 * x - Number that represents the x-coordinate of the endpoint.
 * y - Number that represents the y-coordinate of the endpoint.
 */
mxVsdxCanvas2D.prototype.lineTo = function(x, y)
{
	this.lastX = x;
	this.lastY = y;	

	var pt = this.transformPoint(x, y);
	x = pt.x;
	y = pt.y;

	var geo = this.xmGeo;
	var s = this.state;
	x = (x - geo.x + s.dx) * s.scale;
	y = (geo.height - y + geo.y - s.dy) * s.scale;
	var h = geo.height * s.scale;
	var w = geo.width * s.scale;

	this.geoSec.appendChild(this.createRowRel("RelLineTo", this.geoStepIndex++,
		(w != 0) ? x / w : 0, (h != 0) ? y / h : 0));
};

/**
 * Function: quadTo
 * 
 * Adds a quadratic curve to the current path.
 * 
 * Parameters:
 * 
 * x1 - Number that represents the x-coordinate of the control point.
 * y1 - Number that represents the y-coordinate of the control point.
 * x2 - Number that represents the x-coordinate of the endpoint.
 * y2 - Number that represents the y-coordinate of the endpoint.
 */
mxVsdxCanvas2D.prototype.quadTo = function(x1, y1, x2, y2)
{
	this.lastX = x2;
	this.lastY = y2;	

	var p1 = this.transformPoint(x1, y1);
	var p2 = this.transformPoint(x2, y2);
	x1 = p1.x;
	y1 = p1.y;
	x2 = p2.x;
	y2 = p2.y;

	var s = this.state;
	var geo = this.xmGeo;

	var h = geo.height * s.scale;
	var w = geo.width * s.scale;

	x1 = (x1 - geo.x + s.dx) * s.scale;
	y1 = (geo.height - y1 + geo.y - s.dy) * s.scale;

	x2 = (x2 - geo.x + s.dx) * s.scale;
	y2 = (geo.height - y2 + geo.y - s.dy) * s.scale;

	x1 = x1 / w;
	y1 = y1 / h;
	x2 = x2 / w;
	y2 = y2 / h;

	this.geoSec.appendChild(this.createRowRel("RelQuadBezTo", this.geoStepIndex++, x2, y2, x1, y1));
};

/**
 * Function: curveTo
 * 
 * Adds a bezier curve to the current path.
 * 
 * Parameters:
 * 
 * x1 - Number that represents the x-coordinate of the first control point.
 * y1 - Number that represents the y-coordinate of the first control point.
 * x2 - Number that represents the x-coordinate of the second control point.
 * y2 - Number that represents the y-coordinate of the second control point.
 * x3 - Number that represents the x-coordinate of the endpoint.
 * y3 - Number that represents the y-coordinate of the endpoint.
 */
mxVsdxCanvas2D.prototype.curveTo = function(x1, y1, x2, y2, x3, y3)
{
	this.lastX = x3;
	this.lastY = y3;	

	var p1 = this.transformPoint(x1, y1);
	var p2 = this.transformPoint(x2, y2);
	var p3 = this.transformPoint(x3, y3);
	x1 = p1.x;
	y1 = p1.y;
	x2 = p2.x;
	y2 = p2.y;
	x3 = p3.x;
	y3 = p3.y;

	var s = this.state;
	var geo = this.xmGeo;

	var h = geo.height * s.scale;
	var w = geo.width * s.scale;

	x1 = (x1 - geo.x + s.dx) * s.scale;
	y1 = (geo.height - y1 + geo.y - s.dy) * s.scale;

	x2 = (x2 - geo.x + s.dx) * s.scale;
	y2 = (geo.height - y2 + geo.y - s.dy) * s.scale;

	x3 = (x3 - geo.x + s.dx) * s.scale;
	y3 = (geo.height - y3 + geo.y - s.dy) * s.scale;

	x1 = x1 / w;
	y1 = y1 / h;
	x2 = x2 / w;
	y2 = y2 / h;
	x3 = x3 / w;
	y3 = y3 / h;

	this.geoSec.appendChild(this.createRowRel("RelCubBezTo", this.geoStepIndex++, x3, y3, x1, y1, x2, y2));
};

/**
 * Function: close
 * 
 * Closes the current path.
 */
mxVsdxCanvas2D.prototype.close = function()
{
	//Closing with a line if last point != last MoveTo point
	if (this.lastMoveToX != this.lastX || this.lastMoveToY != this.lastY)
		this.lineTo(this.lastMoveToX, this.lastMoveToY);
};

/**
 * Function: addForeignData
 * 
 * Add ForeignData to current shape using last image in the images array
 */
mxVsdxCanvas2D.prototype.addForeignData = function(type, index) 
{
	var foreignData = this.createElt("ForeignData");
	foreignData.setAttribute("ForeignType", "Bitmap");
	this.setCompressionType(foreignData, type);
	
	var rel = this.createElt("Rel");
	rel.setAttribute("r:id", "rId" + index);
	
	
	foreignData.appendChild(rel);
	this.shape.appendChild(foreignData);
	this.shapeType = "Foreign";
	
	return foreignData;
};

/**
 * Function: setCompressionType
 *
 * Sets the CompressionType of the given ForeignData for the given image type.
 */
mxVsdxCanvas2D.prototype.setCompressionType = function(foreignData, type)
{
	type = type.toUpperCase();
	
	if (type != "BMP")
	{
		foreignData.setAttribute("CompressionType", type);
	}
	else
	{
		foreignData.removeAttribute("CompressionType");
	}
};

/**
 * Function: getImageType
 *
 * Returns the type of the given image data (png, jpeg, gif, bmp or svg) from
 * its first bytes and the given Content-Type, or null if the type is unknown.
 */
mxVsdxCanvas2D.prototype.getImageType = function(data, contentType)
{
	var head = String.fromCharCode.apply(null, new Uint8Array(data, 0,
		Math.min(data.byteLength, 4096)));
	contentType = (contentType != null) ?
		contentType.split(";")[0].trim().toLowerCase() : "";
	
	// Removes the UTF-8 byte order mark of text files
	if (head.charCodeAt(0) == 0xEF && head.charCodeAt(1) == 0xBB &&
		head.charCodeAt(2) == 0xBF)
	{
		head = head.substring(3);
	}
	
	if (Editor.isPngData(head))
	{
		return "png";
	}
	else if (Editor.isJpgData(head))
	{
		return "jpeg";
	}
	else if (head.substring(0, 4) == "GIF8")
	{
		return "gif";
	}
	else if (head.substring(0, 2) == "BM")
	{
		return "bmp";
	}
	else if (contentType == "image/svg+xml" || (contentType != "text/html" &&
		/^\s*<(\?xml|!--|!doctype\s+svg\b|svg\b)/i.test(head) &&
		head.indexOf("<svg") >= 0))
	{
		return "svg";
	}
	
	return null;
};


mxVsdxCanvas2D.prototype.convertSvg2Png = function(svgData, w, h, isBase64, callback)
{
	var that = this;
	this.filesLoading++;
	try
	{
		var canvas = document.createElement("canvas");
		var ctx = canvas.getContext("2d");
		
		if (!isBase64)
		{
			svgData = String.fromCharCode.apply(null, new Uint8Array(svgData));
			
			svgData =  ((window.btoa)? btoa(svgData) : Base64.encode(svgData, true));
		}
		
		var svgUrl = "data:image/svg+xml;base64," + svgData;  
			
	    var img = new Image;
	
		img.onload = function () {
			canvas.width = Math.max(this.width ,w);
			canvas.height = Math.max(this.height, h);
			
		    ctx.drawImage(this, 0, 0, canvas.width, canvas.height);     
		    
		    try
		    {
		    	callback(canvas.toDataURL("image/png"));
		    }
		    catch(e){}//ignore

		    that.filesLoading--;
	    	
		    if (that.filesLoading == 0)
	    	{
	    		that.onFilesLoaded();
	    	}
		};
		
		img.onerror = function () {
			console.log("SVG2PNG conversion failed");

			try
		    {
		    	callback(svgData); //Error, just return the original data!
		    }
		    catch(e){}//ignore

		    that.filesLoading--;
		    
	    	if (that.filesLoading == 0)
	    	{
	    		that.onFilesLoaded();
	    	}
		};
		
		img.src = svgUrl;
	}
	catch(e)
	{
		console.log("SVG2PNG conversion failed" + e.message);
		
		try
		{
			callback(svgData); //just to keep going!
	    }
	    catch(e){}//ignore

		this.filesLoading--;

		if (that.filesLoading == 0)
    	{
    		that.onFilesLoaded();
    	}
	}
};


/**
 * Function: image
 * 
 * Add image to vsdx file as a media (Foreign Object)
 */
mxVsdxCanvas2D.prototype.image = function(x, y, w, h, src, aspect, flipH, flipV)
{
	var that = this;
	var s = this.state;
	w = w * s.scale;
	h = h * s.scale;

	// Stores an image once per page: SVG images and URLs, which may be SVG
	// images, are converted to PNG images of their size, so the size is part
	// of their key
	var isData = src.indexOf("data:") == 0;
	var imgKey = (isData && !/^data:image\/svg/i.test(src)) ? src :
		src + "\n" + w + "x" + h;
	var shapeImg = (this.imageCache != null) ? this.imageCache[imgKey] : null;

	if (shapeImg != null)
	{
		this.shapeImg = shapeImg;
		this.writeImageCells(x, y, w, h);

		return;
	}

	var imgName = this.pageIndex + "_image" + (this.images.length + 1) + "."; 
	shapeImg = {nodes: []};
	var type;
	if (isData)
	{
		var comma = src.indexOf(",");
		var header = src.substring(5, Math.max(5, comma)); //5 is the length of "data:"
		var base64 = src.substring(comma + 1);
		var mime = header.split(";")[0];

		// Removes path separators from the name of the media file
		type = mime.substring(mime.indexOf("/") + 1).replace(/[^\w+.-]/g, "");

		// Converts URL encoded data (eg. UTF-8 SVG images) to base64
		if (header.substring(header.length - 7) != ";base64")
		{
			try
			{
				base64 = Graph.base64EncodeUnicode(decodeURIComponent(base64));
			}
			catch (e)
			{
				// Ignores images with invalid data
				return;
			}
		}

		//SVG files cannot be embedded in vsdx files, TODO convert them to a visio shape
		if (type.indexOf('svg') == 0) {
			type = 'png';
			imgName += type;
			this.convertSvg2Png(base64, w, h, true, function(pngData){
				that.zip.file("visio/media/" + imgName, pngData.substring(22), {base64: true}); //22 is the length of "data:image/png;base64,"
			});
		}
		else
		{
			imgName += type;
			this.zip.file("visio/media/" + imgName, base64, {base64: true});
		}
	}
	else if (window.XMLHttpRequest) //URL src, fetch it
	{
		src = this.converter.convert(src);
		this.filesLoading++;
		
		// The type of the URL is only used if the response has an unknown type
		var path = src.split(/[?#]/)[0];
		var urlType = path.substring(path.lastIndexOf(".") + 1).replace(/[^\w+.-]/g, "");
		var images = this.images;
		var index = images.length;
		var baseName = imgName;
		type = (urlType.indexOf('svg') == 0) ? 'png' : urlType;
		imgName += type;

		//The old browsers binary workaround doesn't work with jszip and converting to base64 encoding doesn't work also
		var xhr = new XMLHttpRequest();
		xhr.open('GET', src, true);
		xhr.responseType = 'arraybuffer';
		xhr.onreadystatechange = function(e) 
		{
		    if (this.readyState == 4) 
		    {
		    	if (this.status == 200)
	    		{
		    		// Takes the type from the response, as URLs may not match it
		    		// (eg. PNG URLs that redirect to SVG images), and updates the
		    		// name and the ForeignData, which are written after loading
		    		var mediaType = that.getImageType(this.response,
		    			this.getResponseHeader("Content-Type"));
		    		
		    		if (mediaType == null || (mediaType == "jpeg" && urlType == "jpg"))
		    		{
		    			mediaType = urlType;
		    		}
		    		
		    		var convertSvg = mediaType.indexOf('svg') == 0;
		    		shapeImg.type = (convertSvg) ? 'png' : mediaType;
		    		var name = baseName + shapeImg.type;
		    		images[index] = name;
		    		
		    		for (var i = 0; i < shapeImg.nodes.length; i++)
		    		{
		    			that.setCompressionType(shapeImg.nodes[i], shapeImg.type);
		    		}
		    		
		    		//SVG files cannot be embedded in vsdx files, TODO convert them to a visio shape
		    		if (convertSvg)
	    			{
		    			that.convertSvg2Png(this.response, w, h, false, function(pngData){
		    				that.zip.file("visio/media/" + name, pngData.substring(22), {base64: true}); //22 is the length of "data:image/png;base64,"
		    			});
		    		}
		    		else
		    		{
		    			that.zip.file("visio/media/" + name, this.response);
		    		}
	    		}
		    	
		    	that.filesLoading--;
		    	
		    	if (that.filesLoading == 0)
		    	{
		    		that.onFilesLoaded();
		    	}
		    }
		};
		xhr.send();
	}

	this.images.push(imgName);
	
	//TODO can a shape has more than one image?
	//We add one to the id as rId1 is reserved for the edges master
	shapeImg.type = type;
	shapeImg.id = this.images.length + 1;
	this.shapeImg = shapeImg;

	if (this.imageCache != null)
	{
		this.imageCache[imgKey] = shapeImg;
	}

	//TODO support aspect, flipH and flipV
	this.writeImageCells(x, y, w, h);
	
//	var s = this.state;
//	x += s.dx;
//	y += s.dy;
//	
//	if (s.alpha < 1 || s.fillAlpha < 1)
//	{
//		node.setAttribute('opacity', s.alpha * s.fillAlpha);
//	}
//	
//	var tr = this.state.transform || '';
//	
//	if (flipH || flipV)
//	{
//		var sx = 1;
//		var sy = 1;
//		var dx = 0;
//		var dy = 0;
//		
//		if (flipH)
//		{
//			sx = -1;
//			dx = -w - 2 * x;
//		}
//		
//		if (flipV)
//		{
//			sy = -1;
//			dy = -h - 2 * y;
//		}
//		
//		// Adds image tansformation to existing transform
//		tr += 'scale(' + sx + ',' + sy + ')translate(' + (dx * s.scale) + ',' + (dy * s.scale) + ')';
//	}
//
//	if (tr.length > 0)
//	{
//		node.setAttribute('transform', tr);
//	}
//	
//	if (!this.pointerEvents)
//	{
//		node.setAttribute('pointer-events', 'none');
//	}
};

/**
 * Function: writeImageCells
 * 
 * Writes the position and the size of the image of the shape, w and h scaled.
 */
mxVsdxCanvas2D.prototype.writeImageCells = function(x, y, w, h)
{
	var s = this.state;
	var geo = this.xmGeo;
	x = (x - geo.x + s.dx) * s.scale;
	y = (geo.height - y + geo.y - s.dy) * s.scale;

	this.shape.appendChild(this.createCellElemScaled("ImgOffsetX", x));
	this.shape.appendChild(this.createCellElemScaled("ImgOffsetY", y - h));
	this.shape.appendChild(this.createCellElemScaled("ImgWidth", w));
	this.shape.appendChild(this.createCellElemScaled("ImgHeight", h));
};

/**
 * Function: text
 * 
 * Paints the given text. Possible values for format are empty string for
 * plain text and html for HTML markup. HTML labels
 * are not available as part of shapes with no foreignObject support in SVG
 * (eg. IE9, IE10).
 * 
 * Parameters:
 * 
 * x - Number that represents the x-coordinate of the text.
 * y - Number that represents the y-coordinate of the text.
 * w - Number that represents the available width for the text or 0 for automatic width.
 * h - Number that represents the available height for the text or 0 for automatic height.
 * str - String that specifies the text to be painted.
 * align - String that represents the horizontal alignment.
 * valign - String that represents the vertical alignment.
 * wrap - Boolean that specifies if word-wrapping is enabled. Requires w > 0.
 * format - Empty string for plain text or 'html' for HTML markup.
 * overflow - Specifies the overflow behaviour of the label. Requires w > 0 and/or h > 0.
 * clip - Boolean that specifies if the label should be clipped. Requires w > 0 and/or h > 0.
 * rotation - Number that specifies the angle of the rotation around the anchor point of the text.
 * dir - Optional string that specifies the text direction. Possible values are rtl and lrt.
 */
mxVsdxCanvas2D.prototype.text = function(x, y, w, h, str, align, valign, wrap, format, overflow, clip, rotation, dir)
{
	var that = this;
	if (this.textEnabled && str != null)
	{
		if (mxUtils.isNode(str))
		{
			str = mxUtils.getOuterHtml(str);
		}

		// Text that the shape paints itself uses the font of the canvas, which
		// the shape sets, the label the font of the cell (see paintingLabel)
		var s = this.state;
		var fontStyle = mxUtils.getValue(that.cellState.style, "fontStyle", 0);
		var font = (this.paintingLabel) ? {fontColor: this.getPaintColor(that.cellState.style["fontColor"]),
				fontSize: that.cellState.style["fontSize"],
				fontFamily: that.cellState.style["fontFamily"],
				bold: (fontStyle & mxConstants.FONT_BOLD) != 0,
				italic: (fontStyle & mxConstants.FONT_ITALIC) != 0,
				underline: (fontStyle & mxConstants.FONT_UNDERLINE) != 0} :
			{fontColor: this.getPaintColor(s.fontColor), fontSize: s.fontSize,
				// First font of a CSS list, as Visio takes one font
				fontFamily: (s.fontFamily != null) ? String(s.fontFamily).split(',')[0].
					replace(/["']/g, '').trim() : null,
				bold: (s.fontStyle & mxConstants.FONT_BOLD) != 0,
				italic: (s.fontStyle & mxConstants.FONT_ITALIC) != 0,
				underline: (s.fontStyle & mxConstants.FONT_UNDERLINE) != 0};

		//This is the case with edges
		if (w == 0 && h == 0)
		{
			var strSize = mxUtils.getSizeForString(str, font.fontSize, font.fontFamily);
			w = strSize.width * 2;
			h = strSize.height * 2;
		}
		
		//TODO support HTML text formatting and remaining attributes
		if (format == 'html')
    	{
    		if (mxUtils.getValue(this.cellState.style, 'nl2Br', '1') != '0')
			{
				// Removes newlines from HTML and converts breaks to newlines
				// to match the HTML output in plain text
    			str = str.replace(/\n/g, '').replace(/<br\s*.?>/g, '\n');
			}
    		
    		// Removes HTML tags
			if (this.html2txtDiv == null)
				this.html2txtDiv = document.createElement('div');
			
			this.html2txtDiv.innerHTML = Graph.sanitizeHtml(str);
			str = mxUtils.extractTextWithWhitespace(this.html2txtDiv.childNodes);
    	}
		
		var geo = this.xmGeo;

		w = w * s.scale;
		h = h * s.scale;

		var charSect = this.createElt("Section");
		charSect.setAttribute('N', 'Character');

		var pSect = this.createElt("Section");
		pSect.setAttribute('N', 'Paragraph');

		var text = this.createElt("Text");

		var rowIndex = 0, pIndex = 0;
		var calcW = 0, calcH = 0, lastW = 0, lastH = 0, lineH = 0;

		// A paragraph ends with a newline, the next text starts one with a pp
		// marker and its row in the Paragraph section, with a bullet if it is
		// the first paragraph of an item (itemStart) of a list (bulletDepth > 0)
		var paraStart = true, bulletDepth = 0, itemStart = false;

		// Ends the paragraph of the text before a block. It writes no measured
		// run, which counted the line of that text again (the text block of a
		// label aligned at the top or the bottom was placed a line off)
		var endParagraph = function()
		{
			text.appendChild(that.xmlDoc.createTextNode("\n"));
			paraStart = true;
		};
		
		var createTextRow = function(styleMap, charSect, pSect, textEl, txt) 
		{
			var fontSize = styleMap['fontSize'];
			var fontFamily = styleMap['fontFamily'];
			
			var strRect = mxUtils.getSizeForString(txt, fontSize, fontFamily);
			var wrapped = false;
			
			if (wrap && strRect.width > w) 
			{
				strRect = mxUtils.getSizeForString(txt, fontSize, fontFamily, w);
				wrapped = true;
			}

			if (styleMap['blockElem'])
			{
				lastW += strRect.width;
				calcW = Math.min(Math.max(calcW, lastW), w);
				lastW = 0;
				lastH = Math.max(lastH, strRect.height);
				calcH += lastH + lineH;
				lineH = lastH;
				lastH = 0;
			}
			else 
			{
				lastW += strRect.width;
				calcW = Math.min(Math.max(calcW, lastW), w);
				lastH = Math.max(lastH, strRect.height);
				calcH = Math.max(calcH, lastH);
			}

			var content = txt + (styleMap['blockElem']? "\n" : "");

			// A run without text writes no cp marker and no Character row: an
			// empty cp at the end of the text and the row it named were two
			// warnings of Visio per text on open (6 December 2026). The run
			// still counts in the size of the text above, as it did before.
			if (content.length == 0)
			{
				return;
			}

			var charRow = that.createElt("Row");
			charRow.setAttribute('IX', rowIndex);
			
			
			if (styleMap['fontColor'])	charRow.appendChild(that.createCellElem("Color", mxUtils.rgba2hex(styleMap['fontColor'])));
			
			if (fontSize)	charRow.appendChild(that.createCellElemScaled("Size", fontSize * 0.97)); //the magic number 0.97 is needed such that text do not overflow
			
			if (fontFamily)	charRow.appendChild(that.createCellElem("Font", fontFamily));
			
			//0x00 No format
			//0x01 Specifies that the text run has a bold character property. 
			//0x02 Specifies that the text run has an italic character property. 
			//0x04 Specifies that the text run has an underline character property. 
			//0x08 Specifies that the text run has a small caps character property.
			var style = 0;
			if (styleMap['bold']) style |= 0x1;
			if (styleMap['italic']) style |= 0x2;
			if (styleMap['underline']) style |= 0x4;
			
			charRow.appendChild(that.createCellElem("Style", style));
			charRow.appendChild(that.createCellElem("Case", "0"));
			charRow.appendChild(that.createCellElem("Pos", "0"));
			charRow.appendChild(that.createCellElem("FontScale", "1"));
			charRow.appendChild(that.createCellElem("Letterspace", "0"));
			
			charSect.appendChild(charRow);

			var cp = that.createElt("cp");
			cp.setAttribute('IX', rowIndex++);
			textEl.appendChild(cp);

			if (paraStart)
			{
				var pRow = that.createElt("Row");
				pRow.setAttribute('IX', pIndex);
				
				var align = 1; //center is default
				
				switch(styleMap['align'])
				{
					case 'left': align = 0; break;
					case 'center': align = 1; break;
					case 'right': align = 2; break;
					case 'start': align = 0; break; //TODO check right-to-left
					case 'end': align = 2; break; //TODO check right-to-left
					case 'justify': align = 0; break;
					default:
						align = 1;
				}
				
				pRow.appendChild(that.createCellElem("HorzAlign", align));

				// 120% of the font size, the line height of draw.io
				pRow.appendChild(that.createCellElem("SpLine", "-1.2"));

				// One bullet per item, as the browser paints it: the lines after
				// a break or a nested list in the item have none
				if (bulletDepth > 0 && itemStart)
				{
					pRow.appendChild(that.createCellElem("Bullet", "1"));
				}

				itemStart = false;

				pSect.appendChild(pRow);
				
				var pp = that.createElt("pp");
				pp.setAttribute('IX', pIndex++);
				textEl.appendChild(pp);
				paraStart = false;
			}

			textEl.appendChild(that.xmlDoc.createTextNode(content));
			paraStart = content.charAt(content.length - 1) == "\n";
		};

		var processNodeChildren = function(ch, pStyle) 
		{
			pStyle = pStyle || {};
			for (var i=0; i<ch.length; i++) 
			{
				var curCh = ch[i];
				
				if (curCh.nodeType == 3) 
				{ //#text
					var fontStyle = that.cellState.style["fontStyle"];
					var styleMap = {
						fontColor: pStyle['fontColor'] || that.getPaintColor(that.cellState.style["fontColor"]),
						fontSize: pStyle['fontSize'] || that.cellState.style["fontSize"],
						fontFamily: pStyle['fontFamily'] || that.cellState.style["fontFamily"],
						align: pStyle['align'] || that.cellState.style["align"],
						bold: pStyle['bold'] || (fontStyle & 1),
						italic: pStyle['italic'] || (fontStyle & 2),
						underline: pStyle['underline'] || (fontStyle & 4)
					};
					
					var brNext = false;
					
					if (i + 1 < ch.length && ch[i + 1].nodeName.toUpperCase() == 'BR')
					{
						brNext = true;
						i++;
					}
					// The labels do not paint spaces at the start of a line
					// (white-space normal or nowrap), such as those between
					// two blocks, so they start no paragraph (an empty line or
					// a lone bullet in Visio)
					else if (paraStart && /^[ \t\n\r\f]*$/.test(curCh.textContent) &&
						!/^(pre|break-spaces)/.test(window.getComputedStyle(curCh.parentNode).
							getPropertyValue('white-space')))
					{
						continue;
					}
					
					//VSDX doesn't have numbered list!
					createTextRow(styleMap, charSect, pSect, text, (pStyle['OL']? pStyle['LiIndex'] + '. ' : '') + curCh.textContent + (brNext? '\n' : ''));
				} 
				else if (curCh.nodeType == 1) 
				{ //element
					var nodeName = curCh.nodeName.toUpperCase();
					var chLen = curCh.childNodes.length;
					var style = window.getComputedStyle(curCh, null);
					// Chrome gives the computed font-weight as a number (700)
					var weight = style.getPropertyValue('font-weight');
					var styleMap = {
						bold: weight == 'bold' || weight == 'bolder' || parseInt(weight) >= 600 || pStyle['bold'],
						italic: style.getPropertyValue('font-style') == 'italic' || pStyle['italic'],
						underline: style.getPropertyValue('text-decoration').indexOf('underline') >= 0 || pStyle['underline'],
						align: style.getPropertyValue('text-align'),
						fontColor: style.getPropertyValue('color'),
						fontSize: parseFloat(style.getPropertyValue('font-size')),
						fontFamily: style.getPropertyValue('font-family').replace(/"/g, ''), //remove quotes
						blockElem: style.getPropertyValue('display') == 'block' || nodeName == "BR" || nodeName == "LI",
						OL: pStyle['OL'],
						LiIndex: pStyle['LiIndex']
					};
					
					//VSDX doesn't have numbered list!
					if (nodeName == "OL")
					{
						styleMap['OL'] = true;
					}
					else if (nodeName == "LI")
					{
						styleMap['LiIndex'] = i + 1;
						itemStart = true;
					}
					
					if (chLen > 0)
					{
						// A block starts a paragraph (the text before it ends
						// the one before)
						if (styleMap['blockElem'] && !paraStart)
						{
							endParagraph();
						}

						// The paragraphs of a list (not of an empty one, which
						// has no end) have bullets
						if (nodeName == "UL")
						{
							bulletDepth++;
						}

						processNodeChildren(curCh.childNodes, styleMap);
						
						if (nodeName == "UL")
						{
							bulletDepth--;
						}
						// An item without text gives its bullet to no paragraph
						// after it
						else if (nodeName == "LI")
						{
							itemStart = false;
						}

						// A block ends its paragraph, if it has text after the
						// end of the last paragraph
						if (!styleMap['blockElem'] || !paraStart)
						{
							createTextRow(styleMap, charSect, pSect, text, "");
						}
					}
					else
					{
						//VSDX doesn't have numbered list!
						createTextRow(styleMap, charSect, pSect, text, (pStyle['OL']? pStyle['LiIndex'] + '. ' : '') + curCh.textContent);
					}
				}
			}
		};
		
		if (format == 'html' && mxClient.IS_SVG && this.paintingLabel)
		{
			//Get the actual HTML label node
			var elt = this.cellState.text.node.getElementsByTagName('div')[mxClient.NO_FO? 0 : 1];
			
			if (elt != null)
			{
				// The label paints light-dark CSS colors, which resolve to the
				// dark colors in dark mode, so the computed styles are read in
				// the light color scheme to export the colors of the document
				var colorScheme = elt.style.colorScheme;
				elt.style.colorScheme = 'light';

				try
				{
					processNodeChildren(elt.childNodes, {});
				}
				finally
				{
					elt.style.colorScheme = colorScheme;
				}
			}
		}
		else
		{
			//If it is not HTML or SVG, we fall back to removing html format
			var styleMap = mxUtils.clone(font);
			styleMap.align = align;
			createTextRow(styleMap, charSect, pSect, text, str);
		}

		// A Visio shape has one text block. The label is painted first (see
		// VsdxExport.paintLabel), so more text that the shape paints itself
		// goes into a shape whose box is the text block (see addTextSubShapes)
		var target = this.shape;

		if (this.paintingLabel)
		{
			this.shapeText = true;
			this.addLabelCells(target, x, y, (wrap) ? Math.max(w, calcW) : ((calcW > 0) ? calcW : w),
				(calcH > 0) ? calcH : h, align, valign, wrap, rotation);
		}
		else
		{
			var wShift = 0, hShift = 0;

			h = Math.max(h, calcH); 
			w = Math.max(w, calcW);
			var hw = w/2, hh = h/2;
			var pRotDegrees = parseInt(mxUtils.getValue(this.cellState.style, 'rotation', '0'));
			var pRot = pRotDegrees * Math.PI / 180;

			// The text block ends (right) or starts (left) at x and the paragraphs
			// are aligned with align (see createTextRow) as in mxSvgCanvas2D
			switch(align) 
			{
				case "right": 
					if (pRotDegrees != 0) 
					{
						x -= hw * Math.cos(pRot);
						y -= hw * Math.sin(pRot);
					}
					else 
					{
						wShift = hw;
					}
				break;
				case "center":
					//nothing
				break;
				case "left":
					if (pRotDegrees != 0) 
					{
						x += hw * Math.cos(pRot);
						y += hw * Math.sin(pRot);
					}
					else
					{
						wShift = -hw;
					}
				break;
			}

			switch(valign) 
			{
				case "top": 
					if (pRotDegrees != 0) 
					{
						x += hh * Math.sin(pRot);
						y += hh * Math.cos(pRot);
					}
					else
					{
						hShift = calcH/2;
					}
				break;
				case "middle":
					//nothing
				break;
				case "bottom": 
					if (pRotDegrees != 0) 
					{
						x -= hh * Math.sin(pRot);
						y -= hh * Math.cos(pRot);
					}
					else
					{
						hShift = -calcH/2;
					}
				break;
			}

			x = (x - geo.x + s.dx) * s.scale;
			y = (geo.height - y + geo.y - s.dy) * s.scale;
			var locPinX = hw + wShift;
			var locPinY = hh + hShift;
			rotation -= pRotDegrees;

			if (this.textSubShapes != null && this.shapeText)
			{
				target = this.createElt("Shape");
				this.textSubShapes.push(target);
				target.appendChild(this.createCellElemScaled("PinX", x));
				target.appendChild(this.createCellElemScaled("PinY", y));
				target.appendChild(this.createCellElemScaled("Width", w));
				target.appendChild(this.createCellElemScaled("Height", h));
				target.appendChild(this.createCellElemScaled("LocPinX", locPinX));
				target.appendChild(this.createCellElemScaled("LocPinY", locPinY));

				if (rotation != 0)
					target.appendChild(this.createCellElem("Angle", (360 - rotation) * Math.PI / 180));
			}
			else
			{
				this.shapeText = true;
				target.appendChild(this.createCellElemScaled("TxtPinX", x));
				target.appendChild(this.createCellElemScaled("TxtPinY", y));
				target.appendChild(this.createCellElemScaled("TxtWidth", w));
				target.appendChild(this.createCellElemScaled("TxtHeight", h));
				target.appendChild(this.createCellElemScaled("TxtLocPinX", locPinX));
				target.appendChild(this.createCellElemScaled("TxtLocPinY", locPinY));

				if (rotation != 0)
					target.appendChild(this.createCellElem("TxtAngle", (360 - rotation) * Math.PI / 180));
			}
		}
		
		target.appendChild(charSect);
		target.appendChild(pSect);
		target.appendChild(text);
//		if (overflow != null)
//		{
//			elem.setAttribute('overflow', overflow);
//		}
//		
//		if (clip != null)
//		{
//			elem.setAttribute('clip', (clip) ? '1' : '0');
//		}
//		
//		if (dir != null)
//		{
//			elem.setAttribute('dir', dir);
//		}
	}
};

/**
 * Function: addLabelCells
 *
 * Adds the text block of the label to the given shape. (x, y) is the anchor
 * of the label in the coordinates of the canvas (see mxText.paint and
 * mxCellRenderer.getLabelBounds), where mxSvgCanvas2D.text starts (left,
 * top), centers (center, middle) or ends (right, bottom) the text, which it
 * turns by rotation about the anchor. Visio sizes the block to its text with
 * TEXTWIDTH (unless the label wraps) and TEXTHEIGHT (as draw2visio does):
 * TxtLocPin keeps the side of the block that draw.io aligns with the anchor
 * at TxtPin and VerticalAlign the text at that side of the block, so the
 * label stays where draw.io paints it if Visio measures the text otherwise.
 * tw and th are the width and the height of the text as the browser
 * measures it (tw is the width of the block of a wrapped label).
 */
mxVsdxCanvas2D.prototype.addLabelCells = function(target, x, y, tw, th, align, valign, wrap, rotation)
{
	var s = this.state;
	var geo = this.xmGeo;
	var px = x + s.dx;
	var py = y + s.dy;

	// The shape turns about its center by its Angle, so the anchor is turned
	// back into the frame of the shape and the text by the rest
	if (this.shapeRotation != 0)
	{
		var rad = -this.shapeRotation * Math.PI / 180;
		var pt = mxUtils.getRotatedPoint(new mxPoint(px, py), Math.cos(rad), Math.sin(rad),
			new mxPoint(geo.x + geo.width / 2, geo.y + geo.height / 2));
		px = pt.x;
		py = pt.y;
	}

	var lx = (px - geo.x) * s.scale;
	var ly = (geo.height - py + geo.y) * s.scale;
	var angle = rotation - this.shapeRotation;
	var fx = (align == mxConstants.ALIGN_LEFT) ? 0 : ((align == mxConstants.ALIGN_RIGHT) ? 1 : 0.5);
	var fy = (valign == mxConstants.ALIGN_TOP) ? 1 : ((valign == mxConstants.ALIGN_BOTTOM) ? 0 : 0.5);

	// Visio flips the text block with the shape (FlipX and FlipY of
	// VsdxExport) without mirroring the text, so the label is flipped
	// here to end up where draw.io paints it: one flip mirrors the
	// angle, two flips cancel out (see createLabelSubShape in importer)
	var flipX = this.isShapeFlipped("FlipX");
	var flipY = this.isShapeFlipped("FlipY");

	if (flipX)
	{
		lx = geo.width * s.scale - lx;
		fx = 1 - fx;
	}

	if (flipY)
	{
		ly = geo.height * s.scale - ly;
		fy = 1 - fy;
	}

	if (flipX != flipY)
	{
		angle = -angle;
	}

	// The label of an edge stays at the same place between its ends when
	// Visio moves an end (the frame of an edge starts at its begin point), on
	// an axis where its path stretches with the label in it (see
	// VsdxExport.isStretchable): as a factor of a tiny span, a label far off
	// it would move many times as far as the end, away from the bends it is
	// on, which keep their values
	var width = geo.width * s.scale, height = geo.height * s.scale;
	var factor = VsdxExport.prototype.formatFactor;
	var anchor = new mxPoint(px, py);
	var stretchX = this.edgeFrame && VsdxExport.prototype.isStretchable(this.edgePoints, "x", anchor);
	var stretchY = this.edgeFrame && VsdxExport.prototype.isStretchable(this.edgePoints, "y", anchor);

	target.appendChild(this.createCellElemScaled("TxtPinX", lx,
		(stretchX) ? "Width*" + factor(lx / width) : null));
	target.appendChild(this.createCellElemScaled("TxtPinY", ly,
		(stretchY) ? "Height*" + factor(ly / height) : null));
	target.appendChild(this.createCellElemScaled("TxtWidth", tw, (wrap) ? null : "TEXTWIDTH(TheText)"));
	target.appendChild(this.createCellElemScaled("TxtHeight", th, "TEXTHEIGHT(TheText,TxtWidth)"));
	target.appendChild(this.createCellElemScaled("TxtLocPinX", tw * fx, "TxtWidth*" + fx));
	target.appendChild(this.createCellElemScaled("TxtLocPinY", th * fy, "TxtHeight*" + fy));
	target.appendChild(this.createCellElem("VerticalAlign", (valign == mxConstants.ALIGN_TOP) ? 0 :
		((valign == mxConstants.ALIGN_BOTTOM) ? 2 : 1)));

	angle = ((360 - angle) % 360 + 360) % 360;

	if (Math.abs(angle) > 1e-9 && Math.abs(angle - 360) > 1e-9)
	{
		target.appendChild(this.createCellElem("TxtAngle", angle * Math.PI / 180));
	}
};

/**
 * Function: isShapeFlipped
 * 
 * Returns true if the current shape has the given flip cell (FlipX or FlipY)
 * with the value 1.
 */
mxVsdxCanvas2D.prototype.isShapeFlipped = function(name)
{
	for (var node = this.shape.firstChild; node != null; node = node.nextSibling)
	{
		if (node.nodeName == "Cell" && node.getAttribute("N") == name)
		{
			return node.getAttribute("V") == "1";
		}
	}

	return false;
};

/**
 * Function: rotate
 * 
 * Sets the rotation of the canvas. The first call in the paint of a shape
 * (see <mxShape.updateTransform>) is the rotation of the shape, which is
 * written as its Angle cell (FlipX and FlipY are written by VsdxExport).
 * Visio can only turn and flip the whole shape, so the following calls (eg.
 * tables, which paint in unrotated and unflipped coordinates) transform the
 * points of the paths as in <mxSvgCanvas2D.rotate>. Text and images are not
 * transformed.
 */
mxVsdxCanvas2D.prototype.rotate = function(theta, flipH, flipV, cx, cy)
{
	var s = this.state;

	if (!s.shapeTransformed)
	{
		s.shapeTransformed = true;

		//Vsdx has flipX/Y support separate from rotation
		if (theta != 0)
		{
			cx += s.dx;
			cy += s.dy;
		
			cx *= s.scale;
			cy *= s.scale;

			this.shape.appendChild(this.createCellElem("Angle", (360 - theta) * Math.PI / 180));
			
			s.rotation = s.rotation + theta;
			s.rotationCx = cx;
			s.rotationCy = cy;
		}
	}
	else if (theta != 0 || flipH || flipV)
	{
		cx = (cx + s.dx) * s.scale;
		cy = (cy + s.dy) * s.scale;
		var m = (s.localTransform != null) ? s.localTransform : [1, 0, 0, 1, 0, 0];

		// Appends the matrix [a, b, c, d, e, f] to m, so that it applies first
		var concat = function(a, b, c, d, e, f)
		{
			m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b,
				m[0] * c + m[2] * d, m[1] * c + m[3] * d,
				m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
		};

		if (flipH && flipV)
		{
			theta += 180;
		}
		else if (flipH != flipV)
		{
			concat((flipH) ? -1 : 1, 0, 0, (flipV) ? -1 : 1,
				(flipH) ? 2 * cx : 0, (flipV) ? 2 * cy : 0);
		}

		if (flipH ? !flipV : flipV)
		{
			theta *= -1;
		}

		if (theta != 0)
		{
			var rad = theta * Math.PI / 180;
			var cos = Math.cos(rad);
			var sin = Math.sin(rad);
			concat(cos, sin, -sin, cos, cx - cx * cos + cy * sin,
				cy - cx * sin - cy * cos);
		}

		s.localTransform = m;
	}
};

/**
 * Function: transformPoint
 * 
 * Returns the given point with the transform of the rotate calls after the
 * rotation of the shape (see <rotate>).
 */
mxVsdxCanvas2D.prototype.transformPoint = function(x, y)
{
	var s = this.state;
	var m = s.localTransform;

	if (m != null)
	{
		var px = (x + s.dx) * s.scale;
		var py = (y + s.dy) * s.scale;
		x = (m[0] * px + m[2] * py + m[4]) / s.scale - s.dx;
		y = (m[1] * px + m[3] * py + m[5]) / s.scale - s.dy;
	}

	return new mxPoint(x, y);
};


/**
 * Function: stroke
 * 
 * Paints the outline of the current drawing buffer.
 */
mxVsdxCanvas2D.prototype.stroke = function()
{
	this.geoSec.appendChild(this.createCellElem("NoFill", "1"));
	this.geoSec.appendChild(this.createCellElem("NoLine", "0"));
	this.setGeoSecsPainted(false, true);
};

/**
 * Function: fill
 * 
 * Fills the current drawing buffer.
 */
mxVsdxCanvas2D.prototype.fill = function()
{
	this.geoSec.appendChild(this.createCellElem("NoFill", "0"));
	this.geoSec.appendChild(this.createCellElem("NoLine", "1"));
	this.setGeoSecsPainted(true, false);
};

/**
 * Function: fillAndStroke
 * 
 * Fills the current drawing buffer and its outline.
 */
mxVsdxCanvas2D.prototype.fillAndStroke = function()
{
	this.geoSec.appendChild(this.createCellElem("NoFill", "0"));
	this.geoSec.appendChild(this.createCellElem("NoLine", "0"));
	this.setGeoSecsPainted(true, true);
};

/**
 * Function: setGeoSecsPainted
 * 
 * Marks the geometry sections of the current path as painted (see
 * <hideUnpaintedGeoSecs>) and keeps the fill and stroke of the canvas
 * they were painted with (see <applyGeoSecPaints>).
 */
mxVsdxCanvas2D.prototype.setGeoSecsPainted = function(fill, stroke)
{
	if (this.unpaintedGeoSecs != null)
	{
		this.unpaintedGeoSecs = [];
	}

	if (this.pathGeoSecs != null && this.geoSecPaints != null)
	{
		var s = this.state;
		var fillPaint = null;
		var strokePaint = null;

		if (fill)
		{
			var gradient = this.getPaintColor(s.gradientColor);
			var alpha = Number(s.alpha) * Number(s.fillAlpha);
			fillPaint = {color: this.getPaintColor(s.fillColor), gradient: gradient,
				direction: s.gradientDirection, shadow: s.shadow == true,
				alpha: (gradient != null) ? alpha * Number(s.gradientFillAlpha) : alpha,
				alpha2: (gradient != null) ? alpha * Number(s.gradientAlpha) : null};
		}

		if (stroke)
		{
			strokePaint = {color: this.getPaintColor(s.strokeColor),
				width: Number(s.strokeWidth), dashed: s.dashed == true,
				shadow: s.shadow == true, alpha: Number(s.alpha) * Number(s.strokeAlpha)};
		}

		for (var i = 0; i < this.pathGeoSecs.length; i++)
		{
			var ix = parseInt(this.pathGeoSecs[i].getAttribute("IX"));
			var paint = this.geoSecPaints[ix];

			if (paint == null)
			{
				paint = {};
				this.geoSecPaints[ix] = paint;
			}

			if (fill)
			{
				paint.fill = fillPaint;
			}

			if (stroke)
			{
				paint.stroke = strokePaint;
			}
		}
	}
};

/**
 * Function: addTextSubShapes
 * 
 * Adds the text blocks after the first one of the current shape as shapes
 * without geometry, whose box is the text block (see text), to the group of
 * the shape (see applyGeoSecPaints), after the geometry. Shapes that are no
 * group (eg. with an image) get all text blocks as before.
 */
mxVsdxCanvas2D.prototype.addTextSubShapes = function()
{
	if (this.textSubShapes == null || this.textSubShapes.length == 0)
	{
		return;
	}

	var shapes = null;

	if (this.shapeImg == null && this.shapeType == "Group")
	{
		for (var node = this.shape.lastChild; node != null; node = node.previousSibling)
		{
			if (node.nodeName == "Shapes")
			{
				shapes = node;
				break;
			}
		}
	}

	for (var i = 0; i < this.textSubShapes.length; i++)
	{
		var sub = this.textSubShapes[i];

		if (shapes == null)
		{
			// Frame cells of the text block as text block cells (TxtPinX etc.)
			while (sub.firstChild != null)
			{
				var node = sub.firstChild;

				if (node.nodeName == "Cell")
				{
					node.setAttribute("N", "Txt" + node.getAttribute("N"));
				}

				this.shape.appendChild(node);
			}
		}
		else
		{
			var subId = this.createShapeId();
			sub.setAttribute("ID", subId);
			sub.setAttribute("NameU", "Shape" + subId);
			sub.setAttribute("Type", "Shape");
			sub.setAttribute("LineStyle", "0");
			sub.setAttribute("FillStyle", "0");
			sub.setAttribute("TextStyle", "0");

			// After the frame cells written in text
			var first = sub.firstChild;

			while (first != null && first.nodeName == "Cell")
			{
				first = first.nextSibling;
			}

			var layer = this.getShapeCell("LayerMember");

			if (layer != null)
			{
				sub.insertBefore(this.createCellElem("LayerMember", layer), first);
			}

			sub.insertBefore(this.createCellElem("FillPattern", 0), first);
			sub.insertBefore(this.createCellElem("LinePattern", 0), first);
			shapes.appendChild(sub);
		}
	}

	this.textSubShapes = [];
};

/**
 * Function: getPaintColor
 * 
 * Returns the given color as a lowercase hex color, as VsdxExport writes it,
 * or null for none.
 */
mxVsdxCanvas2D.prototype.getPaintColor = function(color)
{
	if (color == null || color == mxConstants.NONE)
	{
		return null;
	}

	if (mxUtils.isLightDarkColor(color))
	{
		color = mxUtils.parseLightDarkColor(color).light;
	}

	color = mxUtils.rgba2hex(color);

	return (color != null && color != mxConstants.NONE) ?
		String(color).toLowerCase() : null;
};

/**
 * Function: getShapePaint
 * 
 * Returns the fill and stroke that the shape of the current cell configures
 * the canvas with (see <mxShape.configureCanvas>).
 */
mxVsdxCanvas2D.prototype.getShapePaint = function(shape)
{
	var opacity = Number(shape.opacity) / 100;
	var fill = this.getPaintColor(shape.fill);
	var gradient = (fill != null) ? this.getPaintColor(shape.gradient) : null;
	var stroke = this.getPaintColor(shape.stroke);

	return {fill: (fill != null) ? {color: fill, gradient: gradient,
			alpha: opacity * Number(shape.fillOpacity) / 100,
			alpha2: (gradient != null) ? opacity * Number(shape.fillOpacity) / 100 : null} : null,
		stroke: (stroke != null) ? {color: stroke,
			alpha: opacity * Number(shape.strokeOpacity) / 100} : null};
};

/**
 * Function: getShapeCell
 * 
 * Returns the value of the last cell with the given name of the current
 * shape or null.
 */
mxVsdxCanvas2D.prototype.getShapeCell = function(name)
{
	var value = null;

	for (var node = this.shape.firstChild; node != null; node = node.nextSibling)
	{
		if (node.nodeName == "Cell" && node.getAttribute("N") == name)
		{
			value = node.getAttribute("V");
		}
	}

	return value;
};

/**
 * Function: setGeoSecPaint
 * 
 * Sets NoFill and NoLine of the given geometry section.
 */
mxVsdxCanvas2D.prototype.setGeoSecPaint = function(geoSec, fill, stroke)
{
	var node = geoSec.firstChild;

	while (node != null)
	{
		var next = node.nextSibling;

		if (node.nodeName == "Cell" && (node.getAttribute("N") == "NoFill" ||
			node.getAttribute("N") == "NoLine"))
		{
			geoSec.removeChild(node);
		}

		node = next;
	}

	geoSec.appendChild(this.createCellElem("NoFill", (fill) ? "0" : "1"));
	geoSec.appendChild(this.createCellElem("NoLine", (stroke) ? "0" : "1"));
};

/**
 * Function: isSamePaint
 * 
 * Returns true if the given fills or strokes look the same. If all is true
 * then the width and dashes of strokes are also compared.
 */
mxVsdxCanvas2D.prototype.isSamePaint = function(p1, p2, all)
{
	return p1 != null && p2 != null && p1.color == p2.color &&
		(p1.gradient || null) == (p2.gradient || null) &&
		Math.abs(p1.alpha - p2.alpha) < 0.005 && (p1.gradient == null ||
		Math.abs(p1.alpha2 - p2.alpha2) < 0.005) && (!all ||
		(p1.shadow == p2.shadow && (p1.gradient == null || p1.direction == p2.direction) &&
		(p1.width == null || (p1.width == p2.width && p1.dashed == p2.dashed))));
};

/**
 * Function: applyGeoSecPaints
 * 
 * Visio paints all geometry sections of a shape with the fill and line of the
 * shape, which VsdxExport writes from the style. Shapes and stencils can
 * paint parts with other colors (eg. fillcolor, strokecolor and alpha of
 * stencils, the glass effect, the shading of cubes, swimlaneFillColor or the
 * cells of collapsed tables), so these shapes are turned into a group with a
 * shape for each run of geometry sections that are painted the same, in the
 * order of painting. Paths that are filled or stroked without a color are not
 * painted. If force is true then the shape is turned into a group in any case
 * (eg. for text sub-shapes, which Visio would paint behind the geometry of the
 * group).
 */
mxVsdxCanvas2D.prototype.applyGeoSecPaints = function(force)
{
	var shape = (this.cellState != null) ? this.cellState.shape : null;

	// Shapes with an image are Foreign shapes (see addForeignData), which have no
	// members, and image shapes paint their background and border without fill
	// and stroke (see mxImageShape.apply)
	if (this.geoSecPaints == null || this.shapeType != "Shape" ||
		this.shapeImg != null || shape == null)
	{
		return;
	}

	var ref = this.getShapePaint(shape);

	var secs = [];
	var paints = [];
	var split = false;

	for (var node = this.shape.firstChild; node != null; node = node.nextSibling)
	{
		if (node.nodeName == "Section" && node.getAttribute("N") == "Geometry")
		{
			var paint = this.geoSecPaints[parseInt(node.getAttribute("IX"))] || {};
			var f = (paint.fill != null && paint.fill.color != null) ? paint.fill : null;
			var st = (paint.stroke != null && paint.stroke.color != null) ? paint.stroke : null;

			// Fills and strokes without a color
			if ((paint.fill != null && f == null && ref.fill != null) ||
				(paint.stroke != null && st == null && ref.stroke != null))
			{
				this.setGeoSecPaint(node, f != null, st != null);
			}

			split = split || (f != null && !this.isSamePaint(f, ref.fill)) ||
				(st != null && !this.isSamePaint(st, ref.stroke));
			secs.push(node);
			paints.push({fill: f, stroke: st});
		}
	}

	if (split || force)
	{
		var runs = [];
		var run = null;

		for (var i = 0; i < secs.length; i++)
		{
			var p = paints[i];

			if (secs[i].getElementsByTagName("Row").length == 0)
			{
				this.shape.removeChild(secs[i]);
				continue;
			}

			if (run == null || (p.fill != null && run.fill != null &&
				!this.isSamePaint(p.fill, run.fill, true)) ||
				(p.stroke != null && run.stroke != null &&
				!this.isSamePaint(p.stroke, run.stroke, true)))
			{
				run = {fill: null, stroke: null, secs: []};
				runs.push(run);
			}

			run.fill = run.fill || p.fill;
			run.stroke = run.stroke || p.stroke;
			run.shadow = run.shadow || (p.fill != null && p.fill.shadow) ||
				(p.stroke != null && p.stroke.shadow);
			run.secs.push(secs[i]);
			this.setGeoSecPaint(secs[i], p.fill != null, p.stroke != null);
		}

		var shapes = this.createElt("Shapes");
		var dash = this.getShapeCell("LinePattern");
		var weight = this.getShapeCell("LineWeight");
		var strokeWidth = Number(shape.strokewidth);

		for (var i = 0; i < runs.length; i++)
		{
			var sub = this.createElt("Shape");
			var subId = this.createShapeId();
			sub.setAttribute("ID", subId);
			sub.setAttribute("NameU", "Shape" + subId);
			sub.setAttribute("Type", "Shape");
			sub.setAttribute("LineStyle", "0");
			sub.setAttribute("FillStyle", "0");
			sub.setAttribute("TextStyle", "0");

			sub.appendChild(this.createCellElem("PinX", this.getShapeCell("LocPinX")));
			sub.appendChild(this.createCellElem("PinY", this.getShapeCell("LocPinY")));

			for (var node = this.shape.firstChild; node != null; node = node.nextSibling)
			{
				var name = (node.nodeName == "Cell") ? node.getAttribute("N") : null;

				// Only parts painted with a shadow have a shadow
				if (name == "Width" || name == "Height" || name == "LocPinX" ||
					name == "LocPinY" || name == "LayerMember" || name == "Rounding" ||
					(runs[i].shadow && name != null && (name.substring(0, 4) == "Shdw" ||
					name.substring(0, 9) == "ShapeShdw")))
				{
					sub.appendChild(node.cloneNode(true));
				}
			}

			var f = runs[i].fill;

			if (f != null)
			{
				sub.appendChild(this.createCellElem("FillForegnd", f.color));

				if (f.gradient != null)
				{
					sub.appendChild(this.createCellElem("FillBkgnd", f.gradient));
					sub.appendChild(this.createCellElem("FillPattern",
						(f.direction == mxConstants.DIRECTION_EAST) ? 25 :
						((f.direction == mxConstants.DIRECTION_WEST) ? 27 :
						((f.direction == mxConstants.DIRECTION_NORTH) ? 30 : 28))));
				}
				else
				{
					sub.appendChild(this.createCellElem("FillPattern", 1));
				}

				if (f.alpha < 1)
				{
					sub.appendChild(this.createCellElem("FillForegndTrans", 1 - f.alpha));
				}

				if (f.gradient != null && f.alpha2 < 1)
				{
					sub.appendChild(this.createCellElem("FillBkgndTrans", 1 - f.alpha2));
				}
			}
			else
			{
				sub.appendChild(this.createCellElem("FillPattern", 0));
			}

			var st = runs[i].stroke;

			if (st != null)
			{
				sub.appendChild(this.createCellElem("LineColor", st.color));

				// Same line weight as the shape for its stroke width (Visio's default if none)
				if (!isNaN(st.width) && Math.abs(st.width - strokeWidth) > 0.001)
				{
					sub.appendChild(this.createCellElemScaled("LineWeight", st.width));
				}
				else if (weight != null)
				{
					sub.appendChild(this.createCellElem("LineWeight", weight));
				}

				if (st.dashed)
				{
					sub.appendChild(this.createCellElem("LinePattern",
						(dash != null && dash != "0") ? dash : 9));
				}

				if (st.alpha < 1)
				{
					sub.appendChild(this.createCellElem("LineColorTrans", 1 - st.alpha));
				}
			}
			else
			{
				sub.appendChild(this.createCellElem("LinePattern", 0));
			}

			for (var j = 0; j < runs[i].secs.length; j++)
			{
				runs[i].secs[j].setAttribute("IX", j);
				sub.appendChild(runs[i].secs[j]);
			}

			shapes.appendChild(sub);
		}

		this.shape.appendChild(shapes);
		this.shapeType = "Group";
	}
};

	window.VsdxExport = VsdxExport;
	window.mxVsdxCanvas2D = mxVsdxCanvas2D;
})();
