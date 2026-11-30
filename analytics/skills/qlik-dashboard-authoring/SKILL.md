---
name: qlik-dashboard-authoring
description: >
  Build and structure Qlik dashboards end-to-end via MCP tools: sheet layout, charts, coloring,
  filters, and library objects. Use when creating a dashboard or sheet; adding or updating any chart (bar,
  line, pie, KPI, table, pivot, treemap, scatterplot, heatmap, combochart); removing or deleting
  charts/objects/sheets; setting up filters;
  coloring charts (colorSpec, color by dimension/measure); adding label/dynamic-label expressions;
  or arranging layout (DAR archetypes, containers, where to put filters, grouping
  charts into topic sections). Skip for pure analysis (use analytics tools), complex
  expressions, or comparing selections.
license: Apache-2.0
allowed-tools: qlik_create_data_object qlik_get_chart_data qlik_get_fields qlik_get_field_values qlik_search_field_values qlik_describe_app qlik_get_current_selections qlik_select_values qlik_clear_selections qlik_list_sheets qlik_get_sheet_details qlik_create_sheet qlik_delete_sheet qlik_update_sheet qlik_duplicate_sheet qlik_get_chart_info qlik_add_chart qlik_add_filter qlik_delete_object qlik_update_chart qlik_update_filter qlik_add_container qlik_update_container qlik_list_dimensions qlik_create_dimension qlik_delete_dimension qlik_update_dimension qlik_list_measures qlik_create_measure qlik_delete_measure qlik_update_measure qlik_get_chart_properties_schema qlik_search
metadata:
  author: veinfors
  version: 1.0.0
  provenance: qlik
  tags:
  - qlik
  - qlik-contributed
  - analytics
  - dashboard-authoring
---

# Qlik Dashboard authoring

Create, change and remove Qlik sheets, charts, filter panes and library objects via MCP tools.

## Preflight: chart authoring enabled?

Before any task: if `qlik_add_container`, `qlik_update_container` or `qlik_update_sheet` is missing
from your tool list, chart authoring is not enabled on this Qlik Cloud tenant. Tell the user so and
stop. Without these tools the sheet can't be laid out as this skill describes.

## App Discovery

You have no metadata about the app yet. Build the app context once, before any task, and reuse it
for the rest of the conversation. Don't repeat discovery before every step.

1. **Resolve the app.** Use the app id or app URL the user gave. Otherwise find the app by name with
   `qlik_search(query="<app name>", resourceType="app")`. If several apps match, list them by name
   and space and ask the user to choose. Never switch apps silently.
2. **Read the app metadata.** `qlik_describe_app(appId)` returns the app name and description, its
   fields, and its master dimensions and measures with their ids and expressions.
3. **List the sheets.** `qlik_list_sheets(appId)` returns each sheet's id and title.
4. **Read the target sheet** only when the user names an existing one:
   `qlik_get_sheet_details(appId, sheetId)` returns its objects and grid layout.
5. **Check field data types** only when a choice depends on a field's data type:
   `qlik_get_fields(appId)`.

Keep a short summary of the app context in this shape:

```text
App: <name> (<id>)
Fields: <fields relevant to the request>
Master dimensions: <reusable dimensions, with ids>
Master measures: <reusable measures, with ids>
Target sheet: <name, or "new sheet">
```

Show the user only the parts the next step needs, and say when a requested field, measure,
dimension or sheet doesn't exist. Refer to apps, sheets and objects by name, not id. Never invent
field names, master-item ids, sheet ids or object ids.

## Tasks

For each task, read only the files after its arrow, in that order. Paths are relative to this skill's
folder; where a skill loader is available, `qlik_skill_view(skill_id="qlik-dashboard-authoring",
file_path="references/<file>")` loads one. Tasks:

- Delete an object → no file; call its delete tool: `qlik_delete_object` (chart, filter pane,
  container), `qlik_delete_sheet`, `qlik_delete_measure` or `qlik_delete_dimension`
- Create a library measure or dimension → `references/library-objects.md`
- Give a chart explicit colors (`colorSpec`) → `references/coloring.md`
- Add or update one chart, KPI tile or filter pane on an existing sheet → `references/chart-authoring.md`
- Rearrange an existing sheet (move or resize objects, change the layout, group charts into
  containers) → `references/sheet-authoring.md`; also `references/chart-authoring.md` when it adds
  charts or puts charts into a container
- Create a sheet or dashboard → `references/sheet-authoring.md`, then `references/chart-authoring.md`

## Rules for every chart, filter pane and library object

- Field names are case-sensitive (`"salesregion"` is not `"SalesRegion"`); use them exactly as
  listed in the app context.
- Check the master dimensions and measures in the app context first and reuse what exists, so every
  chart uses the agreed definition.

## Don't use this skill for

- **Analyzing data** without building anything → the analytics tools directly
- **Complex expressions** (set analysis, Aggr, ranking) → out of scope for this skill
- **Selecting values** in an existing view → `qlik_select_values` directly
- **Causal analysis, optimization** → out of scope for this skill
- **Comparing selections or segments** → out of scope for this skill
