# Coloring Charts

Use this file when a chart needs explicit colors; without them Qlik takes colors from master
items. Most charts take `colorSpec` on `qlik_add_chart` or `qlik_update_chart`; the last section
covers other color settings and KPIs.

## Coloring Modes

Pick one `mode`:

- `primary`: one solid color for all bars/lines. Requires `paletteColor`.
- `byDimension`: each dimension value gets its own color. Requires `byDimField`; the chart needs
  ≥1 dimension, so never on a KPI.
- `byMeasure`: gradient shading driven by a measure value. Requires `byMeasureKey`; the chart
  needs ≥1 dimension.
- `byExpression`: any Qlik color expression. Requires `colorExpression`; set
  `expressionIsColor: false` when it returns a number instead of a color.
- `byMultiple`: a distinct color per measure, for charts with ≥2 measures. No required field;
  optional `dimensionScheme` picks the palette (omit it for the app default).

The engine validates `byMeasureKey` and `colorExpression`, so write valid Qlik syntax (e.g.
`=Sum(Sales)`, `=If(..., RGB(...), RGB(...))`).

## Examples

**Single solid color (primary)**:

```python
qlik_add_chart(
    appId="...", sheetId="...",
    chartType="barchart",
    title="Revenue by Region",
    dimensions=[{"field": "Region", "label": "Region"}],
    measures=[{"expression": "Sum(Sales)", "label": "Revenue"}],
    colorSpec={"mode": "primary", "paletteColor": {"index": -1, "color": "#e63946"}}
)
```

**Color by dimension** (each value gets a distinct color):

```python
colorSpec={"mode": "byDimension", "byDimField": "Region", "altLabel": "Region"}
```

**Color by measure** (gradient intensity reflects measure value):

```python
colorSpec={"mode": "byMeasure", "byMeasureKey": "=Sum(Sales)", "altLabel": "Total Sales"}
```

**Color by expression** (full control via Qlik color functions):

```python
colorSpec={"mode": "byExpression",
           "colorExpression": "=If(Sum(Sales) > 100000, RGB(0,150,0), RGB(200,0,0))"}
```

**Color each measure distinctly (byMultiple)**, for charts with two or more measures such as a
combochart or multi-line chart:

```python
colorSpec={"mode": "byMultiple"}
```

## Color Outside colorSpec

- `colorSpec` picks the coloring mode. Other color properties, such as `persistent` or
  `reverseScheme`, go in `chartProperties.color` (see `qlik_get_chart_properties_schema`).
- A KPI colors its value through `kpiConditionalColoring` on its measure, not `colorSpec`.
