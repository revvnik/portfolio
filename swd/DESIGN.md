---
name: SWD Werkbank
description: A navy workbench for building diagrams, writing pseudocode and tracing algorithms by hand.
colors:
  primary: "#a99bff"
  primary-ink: "#18153a"
  purple: "#b7adff"
  selection: "#36345c"
  focus: "#c8c0ff"
  green: "#77e2bb"
  danger: "#ff9a8d"
  bg: "#101729"
  canvas: "#131d32"
  grid: "#2e3b57"
  surface: "#182238"
  sunken: "#10192c"
  raised: "#222f4b"
  hover: "#2a3855"
  rule: "#2a354e"
  line: "#394762"
  ink: "#f3f5ff"
  text: "#d7dff2"
  muted: "#a7b3cd"
  dim: "#94a3c2"
  code: "#131d30"
  code-keyword: "#b9a2ff"
  code-string: "#76dfb8"
  code-comment: "#98aaca"
  code-number: "#ffb78d"
  pap-input: "#69bcff"
  pap-output: "#68dbbd"
  pap-process: "#b0a1ff"
  pap-call: "#f6a0d3"
  pap-decision: "#ffc28e"
  pap-loop: "#ff9281"
  pap-comment: "#ffdf86"
  pap-end: "#ff9385"
  pap-yes: "#67dfb2"
  pap-ink: "#141f36"
  nsd-header: "#dbdbff"
  nsd-instruction: "#94cdff"
  nsd-branch: "#ffce94"
  nsd-loop: "#81e1bf"
  nsd-call: "#c6b8ff"
  nsd-jump: "#ffab9d"
  nsd-parallel: "#8de1ef"
  nsd-try: "#ffdf9a"
  nsd-ink: "#101831"
  trace-head: "#25314c"
  trace-row: "#18243b"
  trace-even: "#1b2942"
  trace-focus: "#22314f"
typography:
  headline:
    fontFamily: 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "1.22rem"
    fontWeight: 640
    lineHeight: 1.18
    letterSpacing: "-.037em"
  title:
    fontFamily: 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "1rem"
    fontWeight: 640
    lineHeight: 1.45
    letterSpacing: "-.024em"
  body:
    fontFamily: 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "100%"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: ".865rem"
    fontWeight: 570
    lineHeight: 1.25
  palette:
    fontFamily: 'Onest, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: ".9rem"
    fontWeight: 505
    lineHeight: 1.45
  code:
    fontFamily: 'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace'
    fontSize: ".866rem"
    lineHeight: 1.85
    letterSpacing: "0"
rounded:
  icon: ".5rem"
  select: ".53rem"
  field: ".62rem"
  item: ".63rem"
  control: ".65rem"
  tools: ".77rem"
  menu: ".85rem"
  dialog: "1.1rem"
spacing:
  side-pad: "1.25rem"
  bar: "4.1rem"
  tap: "2.25rem"
  divider: ".52rem"
  grid-step: "22px"
  pap-cell-width: "256px"
  pap-cell-height: "144px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.control}"
    padding: ".43rem .87rem"
  button-quiet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: ".43rem .87rem"
  button-icon:
    textColor: "{colors.muted}"
    rounded: "{rounded.icon}"
    padding: ".23rem"
    width: "{spacing.tap}"
  tool-tabs:
    backgroundColor: "#1b253b"
    textColor: "{colors.muted}"
    rounded: "{rounded.menu}"
    padding: ".26rem"
  edit-field:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: ".57rem .72rem"
  palette-item:
    textColor: "{colors.text}"
    typography: "{typography.palette}"
    rounded: "{rounded.item}"
    padding: ".53rem .6rem"
  pap-decision:
    backgroundColor: "{colors.pap-decision}"
    textColor: "{colors.pap-ink}"
  structorizer-block:
    backgroundColor: "{colors.nsd-branch}"
    textColor: "{colors.nsd-ink}"
  trace-cell:
    backgroundColor: "{colors.trace-row}"
    textColor: "{colors.ink}"
    padding: ".95rem .875rem .65rem"
  code-dock:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
---

# Design System: SWD Werkbank

## Overview

**Creative North Star: "The Navy Workbench"**

On `/swd`, students can follow a decision from the apricot diamond in the palette to its two labeled paths on the drawing. A dark navy grid keeps even the thin bends visible. The same compact German controls frame the diagrams, trace table and code.

A first visit opens a blank exercise with Start and Ende in separate grid cells. A dashed insertion target shows where to begin. Hovering over a block reveals the connection points. Touch screens keep them visible and leave incoming arrowheads clear. Examples load on request, and returning students can resume their local drafts.

**Key Characteristics:**

- Colored miniature blocks alongside their German names.
- One or two resizable work panes beside a persistent pseudocode editor.
- Thin separators, numbered code and a ruled table for manual notes and calculated values.

## Colors

### Primary

Lilac fills the main actions. Pale violet marks tool icons and the text caret. The focused pane uses a deep violet strip. Green confirms local saves and coral flags save failures.

### Secondary

PAP uses green for Start, azure for input, turquoise for output, lilac for a process and pink for a subroutine. Apricot marks a decision, salmon a loop, yellow a comment and coral the end. Green and coral paths carry explicit `Ja` and `Nein` labels.

Structorizer starts with blue instructions, apricot branches, green loops, lavender calls, coral jumps, cyan parallel lanes and yellow exception blocks. Students can change fills. Labels switch between dark ink and white as the fill changes.

**The Color Has a Job Rule.** Match each palette symbol to the default fill of the block it inserts. Keep the shape and text legible when students change a block color.

### Neutral

Use the darkest navy for the outer frame, a lighter surface for the palette and dock, and a dotted canvas for diagrams. Keep table rows and code free of dots. Use dim ink for numbers in the code gutter.

## Typography

Onest sets the workbench name, pane headings and controls. The name is the largest label (`1.22rem`, weight `640`), with a heavier gradient on the SWD initials. Palette and code headings share a baseline and size (`1rem`, weight `640`). Primary buttons raise the standard label weight from `570` to `660`.

System monospace aligns numbered pseudocode (`.866rem`, line height `1.85`) and diagram expressions. Keywords are violet, strings green, numbers peach and comments blue-grey. Both code modes use the same line spacing.

## Layout

The workbench fills the safe area of the viewport. One bar groups identity, tool tabs and file actions. A narrow footer shows local save and synchronization status. It flags provisional layouts when a flow is incomplete. A draggable divider (`.52rem`) separates split panes.

The code dock occupies `clamp(18.5rem,24%,25.5rem)` on the right, or `44%` when expanded. At `59rem` and below it moves underneath, with its own scrolling area. Split panes stack at widths up to `48rem` when height reaches `35.01rem`, and at any height up to `37.99rem` wide.

Each diagram sizes its own palette. The left rail starts at `clamp(13.45rem,16.3vw,15.75rem)`. At a pane width of `42rem` or less, blocks move above the drawing. A pane at least `20.5rem` wide and `25.5rem` tall fits four columns, including the example. Tighter spaces use a scrolling row with an all-blocks button.

## Elevation & Depth

Flat panes meet at one-pixel rules. Menus cast a soft shadow (`0 12px 32px #05081475`), notices a shorter one (`0 10px 24px #0508205e`). Dialogs sit above a dark backdrop with the deepest shadow (`0 24px 80px #05081d8a`). Controls change color over `155ms`. Reduced motion removes transitions and entrance animations.

## Shapes

The mark links a rounded rectangle, circle and diamond. PAP places one symbol per `256 × 144` cell. Keep each connector next to its grid port and separate nested return paths. Structorizer keeps the `22px` dot grid. Terminals have fully rounded ends. A trapezoid marks input and a parallelogram marks output. Connectors use thin strokes (`1.9` SVG units), rounded bends and open arrowheads. Structorizer uses flush rectangles with visible lane divisions.

## Components

- **Actions.** Fill `Exportieren` and `Übernehmen` with lilac. Give `Öffnen` a fine border. Keep local icon buttons transparent until hover or selection. Disabled controls fade to 46% opacity.
- **Tabs.** Mark both visible tools in split view. Give the active tab and its pane selector a violet background so the next edit has a clear destination.
- **Fields.** A title gains a border on hover and a filled background on focus. Dialog fields use inset navy. Standard controls have a two-pixel keyboard focus ring.
- **Blocks.** Pair each palette label with a small SVG. A single press edits a block, with a stronger outline on selection. A plus appears on hover over a wire. Tapping the line opens the same insertion menu. Keep the editable caption separate from the plus.
- **Settings.** Anchor a compact navy panel above the footer gear. The active loop style pairs a check with the same apricot diamond or salmon loop symbol as the palette. Keep help in this panel.
- **Schreibtischtest.** Pin the header above alternating rows. Keep handwritten work under `Manuell`. Use `Ausführen` for starting values, then show `Testlauf` with changed cells in blue, output in mint and explicit Ja or Nein for each decision.
- **Code dock.** Start in `Manuell` and preserve the numbered draft across all three tabs. Place `In Structorizer übernehmen` next to the manual editor. Ask before replacing existing diagrams. Show the source selector in both `Vorschau` and `Python`. Keep a separate source preference for each.
- **Python.** Use four spaces per level and horizontal scrolling so indentation stays visible. Keep line numbers and translation notices outside the copied source. Label the copy button where space permits. On narrow screens retain all three tab labels and the copy icon.

## Do's and Don'ts

### Do:

- **Do** keep the program and pseudocode readable together at every layout size.
- **Do** keep both palettes accessible when students split the view on an iPad.
- **Do** express algorithm structure with real nodes, paths, branch divisions and table rows.

### Don't:

- **Don't** use color alone to distinguish the two paths out of a decision.
- **Don't** replace a manual draft with generated code when changing tools.
- **Don't** carry portfolio imagery or decorative panels into the work area.
