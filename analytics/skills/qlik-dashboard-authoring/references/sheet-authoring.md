# Sheet authoring

Use this file to create a sheet or dashboard, or to restructure one (layout, containers,
grouping, moving objects).

## Workflow

```
PLAN (no changes to the app yet)
1. Layout      pick the archetype, write the position map
2. Charts      pick a chart type per metric; list library objects to reuse or create
3. Containers  group charts by topic; the KPI row is one layout container
4. Colors      decide a colorSpec only where a chart needs explicit colors
5. Filters     pick 3–5 fields, time first

BUILD
6. Library objects  only for gaps found in Step 2
7. Sheet            qlik_create_sheet → sheetId
8. Objects          KPI container and tiles, topic containers and charts, filter pane

POSITION & VERIFY
9.  Position   qlik_get_sheet_details, then one qlik_update_sheet for every top-level object
10. Verify     compare against the position map; fix and re-check
```

## Step 1: Layout

Pick one of three archetypes per sheet. Mixing archetypes on one sheet makes it read as neither.

- Dashboard: at-a-glance overview; the landing sheet. Zones: main chart(s), secondary chart(s), table.
- Analysis: deep-dive on a topic; users explore and compare. Zones: one titled container per
  topic (as rows or columns).
- Report: structured output for sharing or printing. Zones: one large straight table.

Every archetype also has:

- a filter pane in a full-height rail on the left;
- a KPI row: the 3–5 KPI tiles in one layout container across the top.

### Position map

Write the target cell of every top-level object (containers, the filter pane, charts placed
directly on the sheet) before adding anything. Step 9 places objects from it and Step 10 checks
against it. The grid is 24 columns by 12 rows. Each line below is `zone: col, row, colspan, rowspan`.

Every map starts with these two zones:

- KPI row (container): 4, 0, 20, 2
- Filters: 0, 0, 4, 12

**Dashboard.** Main chart(s) are 1–2 large charts (bar, line, scatterplot); secondary chart(s) are
supporting detail or extra KPIs; the table is a summary straight table. A table needs at least 4
rows to show a useful number of records, so the charts get rows 2–7 and the table rows 8–11.

- Main chart(s): 4, 2, 14, 6
- Secondary chart(s): 18, 2, 6, 6
- Table: 4, 8, 20, 4

**Analysis, topics as rows.** Use rows for two topics, or when each topic needs the full width.

- Topic 1 (container): 4, 2, 20, 5
- Topic 2 (container): 4, 7, 20, 5

**Analysis, topics as columns.** Use columns for three or more compact topics that are compared
side by side. 20 content columns don't split evenly in three, so keep the widths as close as the
grid allows; four topics get 5 columns each.

- Topic 1 (container): 4, 2, 7, 10
- Topic 2 (container): 11, 2, 7, 10
- Topic 3 (container): 18, 2, 6, 10

**Report.** The KPI row sits above one straight table that fills the content area.

- Report table: 4, 2, 20, 10

Spans may change, but keep the relative arrangement (which zone is left or right, top or bottom,
full width or full height). Zones tile the grid without overlapping, and each column's rowspans
sum to 12.

## Step 2: Charts and data

Pick each chart type from the table in `references/chart-authoring.md`. If a metric only matters
next to another (last year next to this year), make it the KPI tile's second measure, not a new
tile.

Create a library object only when the calculation appears in 2+ charts, is too complex to copy,
or is a KPI with an agreed business definition; use an inline expression for one-off or simple
aggregations like `Sum(Sales)`. List the objects to create in Step 6.

## Step 3: Containers

Group related charts into one container per topic and give the container the title. Set a chart's
own title only when the chart can't be understood without it.

- Charts per container: at most **4**; above that, split into more containers or use a tab container.
- Layout or tab: layout by default. Tab only for more than 4 charts, no space, or sub-topics the
  user switches between, since a tab hides content.
- Nesting: at most one level deep.
- KPI row (exception): the max-4 rule and 2×2 grid don't apply.

**Bounds.** A child of a layout container starts at `x:0, y:0, width:100, height:100`, so
children stack on top of each other until `qlik_update_container` gives each its own bounds.
Bounds are percentages of the container (`w` = width, `h` = height):

- 2 children side by side: `x:0 w:50`, `x:50 w:50`; all `y:0 h:100`
- 2 children stacked: `y:0 h:50`, `y:50 h:50`; all `x:0 w:100`
- 3 children side by side: `x:0 w:33.3`, `x:33.3 w:33.3`, `x:66.6 w:33.4`; all `y:0 h:100`
- 4 children in a 2×2 grid: `x:0 y:0`, `x:50 y:0`, `x:0 y:50`, `x:50 y:50`; all `w:50 h:50`
- KPI row, 3–5 tiles as children in one row: `w` = 100 / tile count (3 → 33.3, 4 → 25, 5 → 20), each `x`
  the previous `x + w`; all `y:0 h:100`

Children must not overlap, and widths or heights along a row or column sum to ~100.
`constrainToContainer=True` on the container keeps children from spilling outside it.

**KPI row.** Put the 3–5 KPI tiles in one layout container spanning the top zone, in a single
row, not directly on the sheet, so the headline metrics stay aligned and move as one unit. For
more than 5 metrics, show a comparison as a tile's second measure or move the metric into a topic
container.

## Step 4: Colors

Only when a chart needs explicit colors: see "Colors" in `references/chart-authoring.md`.

## Step 5: Filters

The filter pane goes in the left rail, outside every container. Pick 3–5 fields: time first
(Year, Quarter, Month), then the most common analysis dimensions (Region, Product, Segment). The
call shape and the label rule are under "Filter pane" in `references/chart-authoring.md`.

## Step 6: Library objects

Only for the gaps listed in Step 2: read `references/library-objects.md`.

## Step 7: Sheet

```python
qlik_create_sheet(appId="...", title="Sales Performance",
                  description="Monthly revenue trends and regional breakdown")
# Returns sheetId
```

## Step 8: Objects

Call shapes and the container-child styling are in `references/chart-authoring.md`.

> **STOP — when the layout has a KPI row (almost every sheet), create the KPI layout container
> first**, then add every KPI tile with `sheetId=<container id>`. If you are about to call
> `qlik_add_chart(chartType="kpi", sheetId=<sheetId>)`, stop: that puts the tile on the sheet,
> ungrouped.

The add tools take no grid coordinates, so Qlik auto-flows each new object. Don't try to place
anything here; Step 9 places everything. Add in this order:

```
1. KPI container   qlik_add_container(containerType="layout", title="KPIs")
2. KPI tiles       qlik_add_chart(chartType="kpi", sheetId=<KPI container id>) ×N
3. Main chart(s)   qlik_add_chart(..., sheetId=<sheetId or topic container id>)
4. Secondary and breakdown charts
5. Table or detail
6. Filter pane     qlik_add_filter(appId, sheetId, fields=[...])
```

Call `qlik_update_container` for each container right after its last child is added.

**KPI row:**

```python
kpi_box = qlik_add_container(appId="...", sheetId="...", containerType="layout", title="KPIs")

k1 = qlik_add_chart(
    appId="...", sheetId=kpi_box,
    chartType="kpi",
    title="Total Revenue",
    dimensions=[],
    measures=[{"expression": "Sum(Sales)", "label": "Total Revenue"}],
    chartProperties={
        "showTitles": False,
        "components": [{"key": "general", "borderWidth": "0px", "shadow": {"boxShadow": "none"}}]
    }
)
# k2, k3 the same way

qlik_update_container(
    appId="...", containerId=kpi_box,
    objects=[
        {"objectId": k1, "label": "Revenue",   "bounds": {"x": 0,    "y": 0, "width": 33.3, "height": 100}},
        {"objectId": k2, "label": "Customers", "bounds": {"x": 33.3, "y": 0, "width": 33.3, "height": 100}},
        {"objectId": k3, "label": "Orders",    "bounds": {"x": 66.6, "y": 0, "width": 33.4, "height": 100}},
    ]
)
```

**Topic container:**

```python
box = qlik_add_container(appId="...", sheetId="...", containerType="layout", title="Sales Performance")

c1 = qlik_add_chart(appId="...", sheetId=box, chartType="barchart", ...)   # border/shadow off
c2 = qlik_add_chart(appId="...", sheetId=box, chartType="linechart", ...)  # border/shadow off

qlik_update_container(
    appId="...", containerId=box,
    objects=[
        {"objectId": c1, "label": "By Region", "bounds": {"x": 0,  "y": 0, "width": 50, "height": 100}},
        {"objectId": c2, "label": "Trend",     "bounds": {"x": 50, "y": 0, "width": 50, "height": 100}},
    ]
)
```

`objects=[...]` replaces the whole child list, so list every child on every call.

## Step 9: Position

Move every top-level object that isn't in its zone with **one** `qlik_update_sheet` call. Charts
inside containers are placed by their container bounds, not here.

```
1. qlik_get_sheet_details(appId, sheetId)
   → each object's id, type, col, row, colspan, rowspan
2. qlik_update_sheet(appId, sheetId, cells=[...])
   → every top-level object that needs to move, ids exactly as returned in 1
```

Take the ids from the `qlik_get_sheet_details` call made right before, never from earlier calls:
`qlik_update_sheet` raises NotFoundError for one unknown id and the whole call fails.

## Step 10: Verify (always run last)

Auto-flow and containers can leave objects out of place even after Step 9.

```
1. qlik_get_sheet_details(appId, sheetId)

2. Every top-level object's col, row, colspan, rowspan matches the position map, with no
   overlaps or gaps, and the archetype rules below hold. Every KPI tile has a descriptive title
   and showTitles: false.

3. **KPI grouping check (do this explicitly).** Look at the parent of each KPI tile.
   → If every KPI tile's parent is a single layout container → good.
   → If any KPI tile sits directly on the sheet → move it into the KPI layout container (create
     the container if there is none). An existing object can't change parent, so delete the tile
     and add it again with sheetId=<container id>.

4. Container child bounds. The read tools don't return them, so check your own calls: every
   layout container got a qlik_update_container(objects=[...]) after its last child, listing
   every child, with non-overlapping bounds. If not, make that call now with the full list.

5. Container child styling. Also not returned by the read tools: check that every qlik_add_chart
   with sheetId=<container id> passed borderWidth "0px" and shadow.boxShadow "none". Fix any
   that didn't with qlik_update_chart.
   Tell the user checks 4 and 5 were confirmed from the calls made, not read back from the app.

6. If anything is off, call qlik_update_sheet with only the objects to move, then repeat from 1
   until the layout matches.
```

Archetype rules. Every archetype: KPI row container across the top, filters full-height left. Also:

- Dashboard: main and secondary charts in one row band; table full content width at the bottom.
- Analysis: each topic its own container, all equal-sized, consistently rows or columns.
- Report: one table across the content area, below the KPI row.

## Mistakes

Each line: mistake → do instead, and why.

- A title on every chart → title the container; chart titles only where essential. The container is the label.
- 6–8 charts in one layout container → split into containers or use a tab container; more than 4 gets too small to read.
- Mixing archetypes on one sheet → one archetype per sheet, so the sheet reads as one purpose.
- Filter pane inside a container → keep it in the left rail so selections stay reachable from the whole sheet.
- Tab container by default → layout by default; a tab container hides content.
- KPI tiles directly on the sheet → put them in the KPI layout container so they stay grouped and aligned.
- Children of a layout container stacked → they start full-size; set non-overlapping bounds with `qlik_update_container`.
- Chart ids reused from earlier calls → read them from `qlik_get_sheet_details` right before `qlik_update_sheet`.
