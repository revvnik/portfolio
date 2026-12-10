---
name: SWD Werkbank
description: A quiet, code-led workbench for reading and editing small algorithms.
colors:
  primary: "#a5dec4"
  primary-ink: "#15291f"
  accent: "#a0dcc1"
  accent-fill: "#243a30"
  accent-line: "#5b8f79"
  graphite: "#181d1b"
  surface: "#1d2421"
  raised: "#232c27"
  canvas: "#171d1a"
  code: "#161c19"
  rule: "#2e3934"
  line: "#35423c"
  ink: "#edf4ef"
  muted: "#aabbb2"
  dim: "#94a69d"
  grid: "#324039"
  danger: "#ffc0ae"
  code-ink: "#d8e6de"
  code-keyword: "#a9dec6"
  code-string: "#efd4a4"
  code-comment: "#a2b9ad"
  code-number: "#e8c39c"
  nsd-paper: "#edf2ee"
  nsd-instruction: "#dce8f6"
  nsd-branch: "#f7e5a9"
  nsd-loop: "#d4eadb"
  nsd-call: "#e8dff2"
  nsd-jump: "#f4d8d1"
  nsd-parallel: "#d8e9eb"
  nsd-try: "#ede1cb"
  nsd-ink: "#202d29"
typography:
  headline:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "1.29rem"
    fontWeight: 680
    lineHeight: 1.17
    letterSpacing: "-.025em"
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: "15px"
    lineHeight: 1.45
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
    fontSize: ".88rem"
    fontWeight: 620
    lineHeight: 1.25
  code:
    fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace'
    fontSize: ".845rem"
    lineHeight: 1.82
  file-label:
    fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace'
    fontSize: ".71rem"
    fontWeight: 650
    lineHeight: 1.2
rounded:
  file-tag: ".33rem"
  field: ".38rem"
  select: ".4rem"
  control: ".48rem"
  pane: ".625rem"
  dialog: ".8rem"
spacing:
  work-gap: ".88rem"
  compact-work-gap: ".64rem"
  gutter: "1.75rem"
  compact-gutter: ".68rem"
  grid-step: "19px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: ".38rem .72rem"
  button-quiet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: ".38rem .72rem"
  tool-tabs:
    backgroundColor: "#222b26"
    textColor: "{colors.ink}"
    rounded: ".52rem .52rem 0 0"
    padding: ".46rem .83rem .53rem"
  source-select:
    backgroundColor: "#232d27"
    textColor: "{colors.ink}"
    rounded: "{rounded.select}"
    padding: ".2rem 1.35rem .2rem .48rem"
  edit-field:
    backgroundColor: "#19221c"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: ".37rem .53rem"
  file-tag:
    backgroundColor: "#2a3b32"
    textColor: "#bedbc9"
    typography: "{typography.file-label}"
    rounded: "{rounded.file-tag}"
    padding: ".17rem .32rem"
  work-pane:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.pane}"
  code-dock:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.pane}"
  structorizer-block:
    backgroundColor: "{colors.nsd-branch}"
    textColor: "{colors.nsd-ink}"
---

# Design System: SWD Werkbank

## Overview

**Creative North Star: "The Graphite Workbench"**

This system applies only to `/swd`. It carries the portfolio's dark tonal range into a denser tool with native type and a greener graphite shell. Code and editable program marks take up the space; the interface around them stays quiet.

**Key Characteristics:**

- Compact German labels and thin, flat pane edges.
- A persistent code dock beside or below the active work.
- True flowchart paths on a purposeful dot grid, with classic pastel Structorizer blocks.

## Colors

Graphite is the shell. Surface is the work frame, canvas and code are the insets, and raised graphite is used behind an active inline title field. Thin line and rule tokens separate regions. Ink is for content, muted for supporting labels, and dim for line numbers.

Mint identifies focus, the active tab rule, selected tools, and the filled export control. Pale coral signals errors or destructive hover. In the dock, mint keywords and warm literal colors supplement code weight, indentation, and line numbers. Structorizer uses pale blue for instructions, yellow for branches, green for loops, and lavender, pink, aqua, and sand for calls, jumps, parallel, and exception blocks respectively. Fills are editable document colors, not shell accents.

**The Color Has a Job Rule.** Reserve mint for action, focus, selection, and code. Use pastel fills to distinguish kinds of Structorizer blocks, never to decorate the controls.

## Typography

Use the system sans stack for the shell. The workbench title is compact (`1.29rem`, weight `680`), not a hero heading. Pane and dock headers carry the visual hierarchy, with quiet metadata and concise control labels. Use system monospace for numbered pseudocode (`.845rem`), file tags, and algorithm expressions where the diagram renderer specifies it.

## Layout

The viewport-height workbench is capped at `1850px` with safe-area-aware gutters. The masthead and tab row sit above the work panes. The Pseudocode dock stays at the right above a `60rem` viewport, with a `16.8rem` minimum and `21.3%` target column. At `60rem` or below it moves underneath, with its own scrolling area, visible source and copy, and no desktop caption. At `48rem` or below split panes stack and the resize handle turns horizontal. At `26rem` or below common controls tighten and the desktop tab icons drop out.

Palette behavior responds to the editor container rather than the viewport. The `11.6rem` rail becomes a single selector row at `43rem` or below, so even a wide split can use narrow controls. At `25rem` or below the editor header, status row, and table tools tighten further. The diagram scrolls independently over a `19px` dot grid; the manual trace uses a quiet ruled table instead.

## Elevation & Depth

Separate work areas with tone and one-pixel borders. Resting panes, menus, and the code dock have no cast shadows. A transient canvas hint alone has a small shadow (`0 6px 12px #11181255`). Modal dialogs dim the workbench with a dark backdrop. Button color changes use `140ms` transitions, disabled for reduced motion.

## Shapes

Use modest radii for controls (`.48rem`), panes (`.625rem`), and dialogs (`.8rem`). Keep diagram geometry literal. PAP terminals are rounded, decisions are diamonds, and input/output use angled edges. Structorizer blocks have square, nesting edges and visible branch divisions.

## Components

- **File actions.** Filled mint for `Exportieren`, graphite for `Öffnen`, and transparent icon buttons for local actions. A visible two-pixel mint outline provides keyboard focus independently of hover.
- **Tool tabs.** Compact labels sit on a shared baseline. A filled tab marks each visible tool; the mint underline identifies the focused tool, including in split view.
- **Fields and file tags.** Selects and dialog fields use fine borders. The `PAP`, `NSD`, and `TEST` badges are small monospaced identifiers, not buttons.
- **Work panes.** A title strip sets a stable top edge. Diagram panes use a block palette, live shapes, and a narrow zoom/status row. Trace panes use editable cells and tabular row numbers.
- **Pseudocode dock.** Keep one source selector and one code surface independent of the chosen editor and split. Generated code is numbered and lightly highlighted; manual code uses a plain editable surface.

## Do's and Don'ts

- Do keep the program and pseudocode readable together at every layout size.
- Do express algorithm structure with real nodes, paths, branch divisions, and table rows.
- Don't carry portfolio-only imagery, display type, or Bootstrap chrome into the tool.
- Don't add decorative panels, gradients, or shadows to compete with the program.
