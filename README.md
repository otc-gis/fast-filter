# Fast Filter

Fast Filter is an ArcGIS Experience Builder 1.18 widget for interactively querying **one feature layer**. Configure multiple string fields from that layer, enter a search value, and view matching query results on the map as the filter is applied.

## Installation

Copy this folder into `client/your-extensions/widgets/` in an Experience Builder Developer Edition installation, restart the client, and build/deploy the experience using the ExB client workflow.

## Configuration and use

1. Add Fast Filter to the experience and select the map/data source containing the feature layer.
2. Choose one feature layer and configure one or more of its string fields as searchable filter fields.
3. Optionally choose a default field and configure the available map-result behavior in the widget settings.
4. In the running experience, enter a search value to apply the query interactively. Matching results can be displayed on the map as the query updates.

This is a single-layer filter; it does not search or filter multiple feature layers. Only string fields are supported for the configured search fields.

## Attribution and license

This widget is derived from Esri sample code. Original author attribution is retained in `manifest.json`; retain applicable source notices and the Apache License 2.0 terms when redistributing.
