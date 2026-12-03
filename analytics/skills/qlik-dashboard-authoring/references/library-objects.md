# Creating Library Measures and Dimensions

Use this file to create a library measure or dimension that doesn't exist yet.

## Creating Library Measures

```python
qlik_create_measure(
    appId="...", name="Total Revenue",
    expr="Sum(Sales * Quantity)",
    description="Sum of unit sales multiplied by quantity"
)

qlik_create_measure(
    appId="...", name="YoY Revenue Growth %",
    expr="(Sum(Sales) - Sum({<Year={$(=Max(Year)-1)}>} Sales)) / Sum({<Year={$(=Max(Year)-1)}>} Sales)",
    description="Year-over-year revenue growth percentage vs prior year"
)
```

**With dynamic label** (`labelExpression` — evaluated at runtime in charts):

```python
qlik_create_measure(
    appId="...", name="Net Sales",
    expr="Sum(net_sales)",
    labelExpression="='Net Sales: ' & Num(Sum(net_sales), '#,##0')"
)
```

**With gradient coloring** (used when the measure drives color-by-measure):

```python
qlik_create_measure(
    appId="...", name="Revenue", expr="Sum(Sales)",
    colorSpec={"gradient": {"enabled": True}}
)
```

For hard-edged segments without blending, pass `{"segmentColors": True}` instead.

## Creating Library Dimensions

```python
qlik_create_dimension(
    appId="...", name="Year-Month",
    dim="=Year(OrderDate) & '-' & Right('0' & Month(OrderDate), 2)",
    description="Formatted YYYY-MM for consistent time series sorting"
)
```

**With dynamic label**:

```python
qlik_create_dimension(
    appId="...", name="Category", dim="category",
    labelExpression="='Category: ' & GetCurrentSelections('category')"
)
```

**With per-value colors** (`hasValueColors=True` enables the value color map in Qlik):

```python
qlik_create_dimension(
    appId="...", name="Region", dim="Region",
    colorSpec={"hasValueColors": True, "baseColor": {"color": "#ac4d58", "index": -1}}
)
```

---
