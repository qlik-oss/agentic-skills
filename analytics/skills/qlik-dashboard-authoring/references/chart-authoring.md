# Chart authoring

Use this file to add or update one chart, KPI tile or filter pane. The examples place the object
directly on the sheet (`sheetId=<sheetId>`). For a chart inside a container, also follow
"Charts inside a container" below.

## Pick the chart type

Each line: `chartType` (goal): dimensions, measures; notes.

- `linechart` (trends over time): 1 date/time dimension, 1–3 measures; sort the dimension ascending,
  and use a date or dual field (`Year`, `Month()`) so it sorts in time order.
- `barchart` (category comparison): 1 dimension, 1 measure; best for discrete categories; sort by
  measure desc for ranking.
- `piechart` (part-to-whole): 1 dimension, 1 measure; use sparingly, max 7 slices for readability.
- `treemap` (hierarchical parts): 1+ hierarchical dimensions ordered coarsest to finest, 1 measure.
- `scatterplot` (correlation): 1 dimension, exactly 2 measures.
- `kpi` (key metrics as headline numbers): 0 dimensions, 1–2 measures.
- `table` (detailed data): any dimensions and measures; flexible, sortable, good for drill-down.
- `pivot-table` (cross-tabulation): 1+ dimensions, 1+ measures; row/column grouping; enable totals.
- `heatmap` (density patterns): exactly 2 dimensions, 1 measure.
- `combochart` (multiple metrics): 1 dimension, 1–15 measures; mixes bars and lines.

## Call shape

```python
qlik_add_chart(
    appId="...",
    sheetId="...",
    chartType="barchart",
    title="Revenue by Region",
    dimensions=[{"field": "Region", "label": "Region"}],
    measures=[{"expression": "Sum(Sales)", "label": "Revenue"}],
    sort=[{"target": "measure", "index": 0, "order": "desc"}]
)
```

- `dimensions` takes `ChartDimensionDef` objects and `measures` takes `ChartMeasureDef` objects.
- With `field` or `expression`, `label` is **required**.
- For a master item, pass only `libraryId`; it brings its own label:

```python
dimensions=[{"libraryId": "<dimension-library-id>"}],
measures=[{"libraryId": "<measure-library-id>"}]
```

## Examples by chart type

```python
# linechart — a date or dual time field sorts in time order; a text field sorts alphabetically
qlik_add_chart(appId="...", sheetId="...", chartType="linechart", title="Monthly Revenue Trend",
    dimensions=[{"field": "MonthYear", "label": "Month"}],
    measures=[{"expression": "Sum(Sales)", "label": "Revenue"}],
    sort=[{"target": "dimension", "index": 0, "order": "asc"}])

# pivot-table
qlik_add_chart(appId="...", sheetId="...", chartType="pivot-table", title="Sales by Region and Category",
    dimensions=[{"field": "Region", "label": "Region"}, {"field": "ProductCategory", "label": "Category"}],
    measures=[{"expression": "Sum(Sales)", "label": "Revenue"},
              {"expression": "Count(OrderID)", "label": "Orders"}])

# scatterplot — exactly 1 dimension and 2 measures
qlik_add_chart(appId="...", sheetId="...", chartType="scatterplot", title="Sales vs Profit by Customer",
    dimensions=[{"field": "CustomerID", "label": "Customer"}],
    measures=[{"expression": "Sum(Sales)", "label": "Sales"},
              {"expression": "Sum(Profit)", "label": "Profit"}])

# treemap — coarsest dimension first
qlik_add_chart(appId="...", sheetId="...", chartType="treemap", title="Revenue by Category and Product",
    dimensions=[{"field": "Category", "label": "Category"}, {"field": "Product", "label": "Product"}],
    measures=[{"expression": "Sum(Revenue)", "label": "Revenue"}])

# combochart — at least 2 measures
qlik_add_chart(appId="...", sheetId="...", chartType="combochart", title="Revenue and Margin % by Month",
    dimensions=[{"field": "Month", "label": "Month"}],
    measures=[{"expression": "Sum(Revenue)", "label": "Revenue"},
              {"expression": "Sum(Profit)/Sum(Revenue)", "label": "Margin %"}])

# heatmap — exactly 2 dimensions, 1 measure
qlik_add_chart(appId="...", sheetId="...", chartType="heatmap", title="Sales by Region and Month",
    dimensions=[{"field": "Region", "label": "Region"}, {"field": "Month", "label": "Month"}],
    measures=[{"expression": "Sum(Sales)", "label": "Sales"}])
```

## KPI tile

- `dimensions=[]`: a KPI takes no dimensions.
- Give the tile a descriptive `title` but hide it with `showTitles: False`. The tile already shows
  its measure label, so a visible title repeats it; the hidden title still identifies the tile in
  `qlik_get_sheet_details` and edit mode. Leave `showMeasureTitle` on (the default).
- Give each measure a clear `label`; it is what users read on the tile.
- When a metric only matters next to another (this year vs last year), make it the tile's second
  measure instead of a new tile. It shows smaller, under the main value, so keep its label short.
- KPI tiles in a top KPI row go inside the KPI layout container (`sheetId=<container id>`), never
  directly on the sheet, and so carry the container styling:

```python
qlik_add_chart(
    appId="...", sheetId=kpi_box,
    chartType="kpi",
    title="Sales vs Last Year",
    dimensions=[],
    measures=[
        {"expression": "Sum({<Year={$(=Max(Year))}>} Sales)", "label": "Sales This Year"},
        {"expression": "Sum({<Year={$(=Max(Year)-1)}>} Sales)", "label": "vs LY"},
    ],
    chartProperties={
        "showTitles": False,
        "components": [{"key": "general", "borderWidth": "0px", "shadow": {"boxShadow": "none"}}]
    }
)
```

If library measures exist for both values, use their `libraryId`s instead of inline expressions.

## Sorting and top N

```python
# By measure value, highest first: the default for a ranking
sort=[{"target": "measure", "index": 0, "order": "desc"}]

# By the first dimension's values: numbers and dates in time order, text A to Z
sort=[{"target": "dimension", "order": "asc"}]

# Top 10 products by sales: a top N needs the measure sort
limit={"count": 10, "showOthers": False}
sort=[{"target": "measure", "index": 0, "order": "desc"}]

# Top 4 plus "Others" (Others counts toward `count`)
limit={"count": 5, "showOthers": True}
```

## Charts inside a container

Add the chart with `sheetId=<container id>` and turn its border and shadow off. The container
already frames the group, so a per-chart border and shadow double the framing:

```python
chartProperties={
    "components": [{"key": "general", "borderWidth": "0px", "shadow": {"boxShadow": "none"}}]
}
```

A chart added to a layout container fills the whole container (`x:0, y:0, width:100,
height:100`), so it covers the charts already there. Right after adding it, call
`qlik_update_container` with **every** child of the container and non-overlapping bounds
(percentages of the container). `objects=[...]` replaces the whole child list, so a child left
out is removed from the container.

```python
qlik_update_container(
    appId="...", containerId=box,
    objects=[
        {"objectId": c1, "label": "By Region", "bounds": {"x": 0,  "y": 0, "width": 50, "height": 100}},
        {"objectId": c2, "label": "Trend",     "bounds": {"x": 50, "y": 0, "width": 50, "height": 100}},
    ]
)
```

## Filter pane

Use one filter pane (`qlik_add_filter`) on the sheet, in the left rail, outside every container,
so selections stay reachable from the whole sheet. Give every field a `label`, also when it is a
`libraryId`: a master dimension without a label gives a listbox with an empty title.

```python
qlik_add_filter(
    appId="...", sheetId="...",
    fields=[
        {"field": "Year", "label": "Year"},
        {"field": "Region", "label": "Region"},
        {"libraryId": "<dimension-library-id>", "label": "Category"},
    ]
)
```

## Colors

For explicit colors, read `references/coloring.md`.

## Mistakes

1. **Border or shadow left on a chart in a container.** Pass the `chartProperties` above on every
   chart with `sheetId=<container id>`; the container already frames it.
2. **KPI with dimensions.** A KPI takes none; use `dimensions=[]`.
3. **Wrong scatterplot shape.** It needs exactly 1 dimension and 2 measures.
4. **Wrong heatmap shape.** It needs exactly 2 dimensions.
5. **Combochart with one measure.** It needs at least 2.
6. **Time dimension sorted alphabetically.** A text field puts "Apr" before "Jan", and `sortType`
   doesn't change that. Use a date or dual field (`Year`, `Month()`, dates) for the time axis.
7. **Treemap children before parents.** Order dimensions coarsest first: `["Category", "Product"]`.
