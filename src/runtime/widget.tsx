/** @jsx jsx */
/**
  Licensing

  Copyright 2022 Esri

  Licensed under the Apache License, Version 2.0 (the "License"); You
  may not use this file except in compliance with the License. You may
  obtain a copy of the License at
  http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
  implied. See the License for the specific language governing
  permissions and limitations under the License.

  A copy of the license is available in the repository's
  LICENSE file.
*/
import {
  type AllWidgetProps,
  jsx,
  type FeatureLayerDataSource,
  type SqlQueryParams,
  DataSourceManager,
  React,
  DataSourceComponent,
  type IMDataSourceInfo,
} from "jimu-core";
import type { IMConfig } from "../config";
import {
  TextInput,
  WidgetPlaceholder,
  Select,
  Option,
  InputGroup,
  Button,
} from "jimu-ui";
import { SearchOutlined } from "jimu-icons/outlined/editor/search";
import { CloseOutlined } from "jimu-icons/outlined/editor/close";
import { HomeOutlined } from "jimu-icons/outlined/application/home";
import { PinEsriOutlined } from "jimu-icons/outlined/gis/pin-esri";
import { LeftOutlined } from "jimu-icons/outlined/directional/left";
import { RightOutlined } from "jimu-icons/outlined/directional/right";
import { ArrowUndoOutlined } from "jimu-icons/outlined/directional/arrow-undo";
import {
  JimuMapViewComponent,
  type JimuMapView,
  loadArcGISJSAPIModules,
} from "jimu-arcgis";

import defaultMessages from "./translations/default";
const alertIcon = require("./assets/alert.svg");
const { useState, useEffect, useRef } = React;

// Store loaded ArcGIS modules
let arcgisModules: {
  Graphic: any;
  SimpleFillSymbol: any;
  SimpleLineSymbol: any;
  SimpleMarkerSymbol: any;
} | null = null;

export default function (props: AllWidgetProps<IMConfig>) {
  const [selectedField, setSelectedField] = useState<string>("");
  const [filterValue, setFilterValue] = useState<string>("");
  const [fieldAliases, setFieldAliases] = useState<{
    [fieldName: string]: string;
  }>({});
  const [jimuMapView, setJimuMapView] = useState<JimuMapView>(null);
  const [hasSelectedFeatures, setHasSelectedFeatures] =
    useState<boolean>(false);
  const jimuMapViewRef = useRef<JimuMapView>(null);
  const initialExtentRef = useRef<__esri.Extent>(null);
  const preFilterExtentRef = useRef<__esri.Extent>(null);
  const [filterCleared, setFilterCleared] = useState<boolean>(false);
  const [filteredFeatures, setFilteredFeatures] = useState<__esri.Graphic[]>(
    [],
  );
  const [currentFeatureIndex, setCurrentFeatureIndex] = useState<number>(-1);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [searchComplete, setSearchComplete] = useState<boolean>(false);
  const [hasNavigated, setHasNavigated] = useState<boolean>(false);

  // Load ArcGIS modules on mount
  useEffect(() => {
    if (!arcgisModules) {
      loadArcGISJSAPIModules([
        "esri/Graphic",
        "esri/symbols/SimpleFillSymbol",
        "esri/symbols/SimpleLineSymbol",
        "esri/symbols/SimpleMarkerSymbol",
      ])
        .then(
          ([
            Graphic,
            SimpleFillSymbol,
            SimpleLineSymbol,
            SimpleMarkerSymbol,
          ]) => {
            arcgisModules = {
              Graphic,
              SimpleFillSymbol,
              SimpleLineSymbol,
              SimpleMarkerSymbol,
            };
          },
        )
        .catch((err) => {
          console.error("[FilterWidget] Failed to load ArcGIS modules:", err);
        });
    }
  }, []);

  // Fetch field aliases from the data source
  useEffect(() => {
    if (props.useDataSources && props.useDataSources.length > 0) {
      const dsManager = DataSourceManager.getInstance();
      const useDataSource = props.useDataSources[0];
      const ds: FeatureLayerDataSource = dsManager.getDataSource(
        useDataSource.dataSourceId,
      ) as FeatureLayerDataSource;

      if (ds && ds.getSchema()) {
        const schema = ds.getSchema();
        const aliasMap: { [fieldName: string]: string } = {};

        if (schema.fields) {
          Object.keys(schema.fields).forEach((fieldName) => {
            const field = schema.fields[fieldName];
            aliasMap[fieldName] = field.alias || fieldName;
          });
        }

        setFieldAliases(aliasMap);
      }
    }
  }, [props.useDataSources]);

  // Set the default field when the component mounts or when defaultField changes
  useEffect(() => {
    if (props.config.defaultField && !selectedField) {
      setSelectedField(props.config.defaultField);
    }
  }, [props.config.defaultField, selectedField]);

  // Navigate to a specific feature by index
  const navigateToFeature = async (
    index: number,
    features: __esri.Graphic[],
  ) => {
    if (
      !features ||
      features.length === 0 ||
      index < 0 ||
      index >= features.length
    ) {
      return;
    }

    const currentMapView = jimuMapViewRef.current;
    if (!currentMapView?.view) return;

    const feature = features[index];
    setCurrentFeatureIndex(index);

    // Update popup
    const popupLocation =
      feature.geometry.type === "point"
        ? (feature.geometry as __esri.Point)
        : (feature.geometry as __esri.Polygon | __esri.Polyline).extent?.center;

    try {
      currentMapView.view.popup.features = [feature];
      currentMapView.view.popup.location = popupLocation;
      currentMapView.view.popup.visible = true;
    } catch (e) {}

    // Select the feature in data source
    if (props.useDataSources?.length > 0) {
      const dsManager = DataSourceManager.getInstance();
      const ds = dsManager.getDataSource(
        props.useDataSources[0].dataSourceId,
      ) as FeatureLayerDataSource;
      const layer = ds?.layer as __esri.FeatureLayer;
      if (layer) {
        const objectIdField = layer.objectIdField;
        const objectId = feature.attributes[objectIdField];
        ds.selectRecordsByIds([String(objectId)]);
      }
    }

    // Zoom to feature
    if (feature.geometry.type === "point") {
      await currentMapView.view.goTo({
        target: feature.geometry,
        zoom: currentMapView.view.zoom,
      });
    } else {
      const extent = (feature.geometry as __esri.Polygon | __esri.Polyline)
        .extent;
      if (extent) {
        // Clone extent before expanding to avoid mutating the original feature extent
        const targetExtent = extent.clone ? extent.clone() : extent;
        await currentMapView.view.goTo(
          targetExtent.expand ? targetExtent.expand(1.5) : targetExtent,
        );
      }
    }
  };

  // Navigation button handlers
  const handlePreviousFeature = async () => {
    if (filteredFeatures.length === 0) return;
    const prevIndex =
      currentFeatureIndex > 0
        ? currentFeatureIndex - 1
        : filteredFeatures.length - 1; // Wrap to last
    await navigateToFeature(prevIndex, filteredFeatures);
  };

  const handleNextFeature = async () => {
    if (filteredFeatures.length === 0) return;
    const nextIndex =
      currentFeatureIndex < filteredFeatures.length - 1
        ? currentFeatureIndex + 1
        : 0; // Wrap to first
    await navigateToFeature(nextIndex, filteredFeatures);
  };

  // Handle map view activation
  const onActiveViewChange = (jmv: JimuMapView) => {
    if (jmv) {
      setJimuMapView(jmv);
      jimuMapViewRef.current = jmv;
      // Store initial extent if not already stored
      if (!initialExtentRef.current && jmv.view?.extent) {
        initialExtentRef.current = jmv.view.extent.clone();
      }
    }
  };

  // Function to draw filtered features on the map
  const drawFilteredFeatures = async (whereClause: string) => {
    const currentMapView = jimuMapViewRef.current;

    if (!props.config.drawFilteredFeatures || !currentMapView?.view) {
      return;
    }

    if (!arcgisModules) {
      return;
    }

    const { Graphic, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol } =
      arcgisModules;

    // Clear existing filter graphics
    const existingFilterGraphics = currentMapView.view.graphics.filter(
      (g) => g.attributes?.isFilterHighlight,
    );
    existingFilterGraphics.forEach((g) =>
      currentMapView.view.graphics.remove(g),
    );

    if (!whereClause || whereClause === "1=1") {
      return;
    }

    if (!props.useDataSources || props.useDataSources.length === 0) {
      return;
    }

    const dsManager = DataSourceManager.getInstance();
    const useDataSource = props.useDataSources[0];
    const ds: FeatureLayerDataSource = dsManager.getDataSource(
      useDataSource.dataSourceId,
    ) as FeatureLayerDataSource;

    if (!ds) {
      return;
    }

    try {
      const threshold = props.config.drawThreshold || 100;
      const layer = ds.layer as __esri.FeatureLayer;
      if (!layer) {
        return;
      }

      const query = layer.createQuery();
      query.where = whereClause;
      query.returnGeometry = true;
      query.outFields = ["*"];

      const queryResult = await layer.queryFeatures(query);

      const featureCount = queryResult.features?.length || 0;
      if (
        !queryResult.features ||
        featureCount === 0 ||
        featureCount > threshold
      ) {
        return;
      }

      // Create symbols based on geometry type
      const polygonSymbol = new SimpleFillSymbol({
        color: [250, 255, 0, 0.12],
        outline: {
          color: [255, 0, 0, 1],
          width: 3,
        },
      });

      const lineSymbol = new SimpleLineSymbol({
        color: [0, 122, 194, 1],
        width: 3,
      });

      const pointSymbol = new SimpleMarkerSymbol({
        color: [0, 122, 194, 0.8],
        outline: {
          color: [255, 255, 255, 1],
          width: 1,
        },
        size: 10,
      });

      // Add graphics for each feature
      queryResult.features.forEach((feature) => {
        const geometry = feature.geometry;

        if (geometry) {
          let symbol;
          const geomType = geometry.type;

          if (geomType === "polygon" || geomType === "extent") {
            symbol = polygonSymbol;
          } else if (geomType === "polyline") {
            symbol = lineSymbol;
          } else {
            symbol = pointSymbol;
          }

          const graphic = new Graphic({
            geometry: geometry,
            symbol: symbol,
            attributes: { isFilterHighlight: true },
          });

          currentMapView.view.graphics.add(graphic);
        }
      });
    } catch (error) {
      console.error("[FilterWidget] Error drawing filtered features:", error);
    }
  };

  // Clean up filter graphics when component unmounts
  useEffect(() => {
    return () => {
      if (jimuMapViewRef.current?.view?.graphics) {
        const filterGraphics = jimuMapViewRef.current.view.graphics.filter(
          (g) => g.attributes?.isFilterHighlight,
        );
        filterGraphics.forEach((g) =>
          jimuMapViewRef.current.view.graphics.remove(g),
        );
      }
    };
  }, [jimuMapView]);

  // Helper function to escape single quotes for SQL
  const escapeSqlValue = (val: string): string => {
    return val.replace(/'/g, "''");
  };

  // Helper function to build WHERE clause from input value (single field, comma-separated terms)
  const buildWhereClause = (inputValue: string, fieldName: string): string => {
    if (!inputValue || !inputValue.trim()) {
      return "1=1";
    }

    const terms = inputValue
      .split(",")
      .map((term) => term.trim())
      .filter((term) => term.length > 0);

    if (terms.length === 0) {
      return "1=1";
    }

    const conditions = terms.map((term) => {
      const escapedTerm = escapeSqlValue(term);
      return `${fieldName} LIKE '%${escapedTerm}%'`;
    });

    return conditions.join(" OR ");
  };

  // Helper function to build WHERE clause for searching all configured fields
  const buildAllFieldsWhereClause = (
    inputValue: string,
    fieldNames: string[],
  ): string => {
    if (
      !inputValue ||
      !inputValue.trim() ||
      !fieldNames ||
      fieldNames.length === 0
    ) {
      return "1=1";
    }

    const escapedValue = escapeSqlValue(inputValue.trim());

    const conditions = fieldNames.map((fieldName) => {
      return `${fieldName} LIKE '%${escapedValue}%'`;
    });

    return conditions.join(" OR ");
  };

  const textInputChangeHandler = (evt) => {
    const value = evt.target.value;
    if (value && filterCleared) {
      setFilterCleared(false);
    }
    setFilterValue(value);

    // Reset navigation state when filter text changes
    setFilteredFeatures([]);
    setCurrentFeatureIndex(-1);
    setHasSearched(false);
    setSearchComplete(false);

    if (props.useDataSources?.length > 0 && selectedField) {
      const dsManager = DataSourceManager.getInstance();
      const useDataSource = props.useDataSources[0];
      const ds: FeatureLayerDataSource = dsManager.getDataSource(
        useDataSource.dataSourceId,
      ) as FeatureLayerDataSource;

      let whereClause: string;
      if (selectedField === "__ALL_FIELDS__") {
        whereClause = buildAllFieldsWhereClause(
          value,
          props.config.filterFields,
        );
      } else {
        whereClause = buildWhereClause(value, selectedField);
      }

      const queryParams: SqlQueryParams = {
        where: whereClause,
      };

      ds.updateQueryParams(queryParams, props.id);
      drawFilteredFeatures(whereClause);
    }
  };

  const fieldSelectChangeHandler = (evt) => {
    setSelectedField(evt.target.value);
    setFilterValue("");

    // Reset navigation state when field changes
    setFilteredFeatures([]);
    setCurrentFeatureIndex(-1);
    setHasSearched(false);
    setSearchComplete(false);

    if (props.useDataSources.length > 0) {
      const dsManager = DataSourceManager.getInstance();
      const useDataSource = props.useDataSources[0];
      const ds: FeatureLayerDataSource = dsManager.getDataSource(
        useDataSource.dataSourceId,
      ) as FeatureLayerDataSource;
      const queryParams: SqlQueryParams = {
        where: "1=1",
      };
      ds.updateQueryParams(queryParams, props.id);

      // Clear filter graphics when field changes
      if (jimuMapViewRef.current?.view?.graphics) {
        const filterGraphics = jimuMapViewRef.current.view.graphics.filter(
          (g) => g.attributes?.isFilterHighlight,
        );
        filterGraphics.forEach((g) =>
          jimuMapViewRef.current.view.graphics.remove(g),
        );
      }
    }
  };

  // Clear filter text only (X button in TextInput)
  const handleClearFilter = () => {
    setFilterValue("");

    if (props.useDataSources?.length > 0) {
      const dsManager = DataSourceManager.getInstance();
      const useDataSource = props.useDataSources[0];
      const ds: FeatureLayerDataSource = dsManager.getDataSource(
        useDataSource.dataSourceId,
      ) as FeatureLayerDataSource;

      const queryParams: SqlQueryParams = { where: "1=1" };
      ds.updateQueryParams(queryParams, props.id);
    }

    // Clear filter graphics
    if (jimuMapViewRef.current?.view?.graphics) {
      const filterGraphics = jimuMapViewRef.current.view.graphics.filter(
        (g) => g.attributes?.isFilterHighlight,
      );
      filterGraphics.forEach((g) =>
        jimuMapViewRef.current.view.graphics.remove(g),
      );
    }

    // Reset navigation state
    setFilteredFeatures([]);
    setCurrentFeatureIndex(-1);
    setHasSearched(false);
    setSearchComplete(false);
  };

  // Back button: first press returns to pre-filter extent, second press returns to initial extent
  const handleBackButton = async () => {
    if (!filterCleared) {
      // First press: clear filter and return to pre-filter extent
      setFilterValue("");
      setFilterCleared(true);

      if (props.useDataSources?.length > 0) {
        const dsManager = DataSourceManager.getInstance();
        const useDataSource = props.useDataSources[0];
        const ds: FeatureLayerDataSource = dsManager.getDataSource(
          useDataSource.dataSourceId,
        ) as FeatureLayerDataSource;

        const queryParams: SqlQueryParams = { where: "1=1" };
        ds.updateQueryParams(queryParams, props.id);
      }

      // Clear filter graphics
      if (jimuMapViewRef.current?.view?.graphics) {
        const filterGraphics = jimuMapViewRef.current.view.graphics.filter(
          (g) => g.attributes?.isFilterHighlight,
        );
        filterGraphics.forEach((g) =>
          jimuMapViewRef.current.view.graphics.remove(g),
        );
      }

      // Reset navigation state
      setFilteredFeatures([]);
      setCurrentFeatureIndex(-1);
      setHasSearched(false);
      setSearchComplete(false);

      // Return to pre-filter extent
      if (jimuMapViewRef.current?.view && preFilterExtentRef.current) {
        await jimuMapViewRef.current.view.goTo(preFilterExtentRef.current);
      }
    } else {
      // Second press: return to initial extent
      setFilterCleared(false);
      setHasNavigated(false);
      preFilterExtentRef.current = null;

      if (jimuMapViewRef.current?.view && initialExtentRef.current) {
        await jimuMapViewRef.current.view.goTo(initialExtentRef.current);
      }
    }
  };

  // Select first result function - used by both Enter key and search button
  const selectFirstResult = async () => {
    if (!filterValue || !selectedField || !props.useDataSources?.length) {
      return;
    }

    const currentMapView = jimuMapViewRef.current;
    if (!currentMapView?.view) {
      return;
    }

    // If search sequence complete, do nothing
    if (searchComplete) {
      return;
    }

    // If already searched, zoom to first feature only and mark complete
    if (hasSearched && filteredFeatures.length > 0) {
      await navigateToFeature(0, filteredFeatures);
      setSearchComplete(true);
      return;
    }

    const dsManager = DataSourceManager.getInstance();
    const useDataSource = props.useDataSources[0];
    const ds: FeatureLayerDataSource = dsManager.getDataSource(
      useDataSource.dataSourceId,
    ) as FeatureLayerDataSource;

    if (!ds) {
      return;
    }

    let whereClause: string;
    if (selectedField === "__ALL_FIELDS__") {
      whereClause = buildAllFieldsWhereClause(
        filterValue,
        props.config.filterFields,
      );
    } else {
      whereClause = buildWhereClause(filterValue, selectedField);
    }

    try {
      const layer = ds.layer as __esri.FeatureLayer;
      if (!layer) {
        return;
      }

      // Get sort configuration from data source
      let orderByFields: string[] = [];
      try {
        const currentQueryParams = ds.getCurrentQueryParams();
        if (currentQueryParams?.orderByFields) {
          orderByFields = currentQueryParams.orderByFields;
        }

        const dsConfig = ds.getDataSourceJson();
        if (!orderByFields.length && dsConfig?.sortOptions?.length > 0) {
          orderByFields = dsConfig.sortOptions.map((sort: any) => {
            const direction = sort.order === "desc" ? "DESC" : "ASC";
            return `${sort.fieldName} ${direction}`;
          });
        }
      } catch (sortError) {
        // Ignore sort errors, proceed without sorting
      }

      // Query for all matching features (with reasonable limit)
      const query = layer.createQuery();
      query.where = whereClause;
      query.returnGeometry = true;
      query.outFields = ["*"];
      query.num = 1000; // Reasonable limit to prevent performance issues

      if (orderByFields.length > 0) {
        query.orderByFields = orderByFields;
      }

      const queryResult = await layer.queryFeatures(query);

      // Store filtered features for navigation buttons
      const features = queryResult.features || [];
      setFilteredFeatures(features);
      setCurrentFeatureIndex(features.length > 0 ? 0 : -1);

      if (queryResult.features && queryResult.features.length > 0) {
        const firstFeature = queryResult.features[0];

        // Open popup for first feature
        const popupLocation =
          firstFeature.geometry.type === "point"
            ? (firstFeature.geometry as __esri.Point)
            : (firstFeature.geometry as __esri.Polygon | __esri.Polyline).extent
                ?.center;

        try {
          currentMapView.view.popup.features = [firstFeature];
          currentMapView.view.popup.location = popupLocation;
          currentMapView.view.popup.visible = true;
        } catch (popupError) {
          // Ignore popup errors
        }

        // Select the first feature in the data source
        try {
          const objectIdField = layer.objectIdField;
          const objectId = firstFeature.attributes[objectIdField];
          ds.selectRecordsByIds([String(objectId)]);
        } catch (selectError) {
          console.error(
            "[FilterWidget] Could not select feature:",
            selectError,
          );
        }

        // Calculate combined extent of all features and zoom to it
        let combinedExtent: __esri.Extent = null;

        queryResult.features.forEach((feature) => {
          if (feature.geometry) {
            let featureExtent: __esri.Extent = null;

            if (feature.geometry.type === "point") {
              // For points, create a small extent around the point
              const point = feature.geometry as __esri.Point;
              featureExtent = {
                xmin: point.x,
                xmax: point.x,
                ymin: point.y,
                ymax: point.y,
                spatialReference: point.spatialReference,
              } as __esri.Extent;
            } else {
              featureExtent = (
                feature.geometry as __esri.Polygon | __esri.Polyline
              ).extent;
            }

            if (featureExtent) {
              if (!combinedExtent) {
                combinedExtent = featureExtent.clone
                  ? featureExtent.clone()
                  : ({ ...featureExtent } as __esri.Extent);
              } else {
                // Expand combined extent to include this feature
                if (featureExtent.xmin < combinedExtent.xmin)
                  combinedExtent.xmin = featureExtent.xmin;
                if (featureExtent.ymin < combinedExtent.ymin)
                  combinedExtent.ymin = featureExtent.ymin;
                if (featureExtent.xmax > combinedExtent.xmax)
                  combinedExtent.xmax = featureExtent.xmax;
                if (featureExtent.ymax > combinedExtent.ymax)
                  combinedExtent.ymax = featureExtent.ymax;
              }
            }
          }
        });

        // Zoom to combined extent of all features
        if (combinedExtent) {
          // Capture current extent before zooming (for back button to return to)
          preFilterExtentRef.current = currentMapView.view.extent.clone();
          setHasNavigated(true);
          setFilterCleared(false);

          // Check if it's essentially a single point (all features at same location)
          const isPoint =
            combinedExtent.xmin === combinedExtent.xmax &&
            combinedExtent.ymin === combinedExtent.ymax;
          if (isPoint) {
            await currentMapView.view.goTo({
              target: {
                x: combinedExtent.xmin,
                y: combinedExtent.ymin,
                spatialReference: combinedExtent.spatialReference,
              },
              zoom: 15,
            });
          } else {
            await currentMapView.view.goTo(
              combinedExtent.expand
                ? combinedExtent.expand(1.5)
                : combinedExtent,
            );
          }
        }

        // Mark as searched so next press zooms to first feature only
        setHasSearched(true);
      }
    } catch (error) {
      console.error("[FilterWidget] Error selecting first result:", error);
    }
  };

  // Handle Enter key to search
  const handleKeyDown = async (evt: React.KeyboardEvent) => {
    if (evt.key === "Enter" && props.config.selectFirstOnEnter) {
      await selectFirstResult();
    }
  };

  // Handle search button click
  const handleSearchButtonClick = async () => {
    await selectFirstResult();
  };

  // Handle data source info change to track selection state
  const onDataSourceInfoChange = (info: IMDataSourceInfo) => {
    const hasSelection = info?.selectedIds && info.selectedIds.length > 0;
    setHasSelectedFeatures(hasSelection);
  };

  // Auto-populate from selected feature
  const handleAutoPopulateFromSelection = async () => {
    if (
      !props.useDataSources?.length ||
      !selectedField ||
      selectedField === "__ALL_FIELDS__"
    ) {
      return;
    }

    const dsManager = DataSourceManager.getInstance();
    const useDataSource = props.useDataSources[0];
    const ds: FeatureLayerDataSource = dsManager.getDataSource(
      useDataSource.dataSourceId,
    ) as FeatureLayerDataSource;

    if (!ds) return;

    const selectedIds = ds.getSelectedRecordIds();
    if (!selectedIds || selectedIds.length === 0) return;

    try {
      const record = await ds.queryById(selectedIds[0]);

      if (record?.feature?.attributes) {
        const fieldValue = record.feature.attributes[selectedField];

        if (fieldValue !== null && fieldValue !== undefined) {
          const valueAsString = String(fieldValue);
          setFilterValue(valueAsString);

          const whereClause = buildWhereClause(valueAsString, selectedField);
          const queryParams: SqlQueryParams = { where: whereClause };
          ds.updateQueryParams(queryParams, props.id);
          drawFilteredFeatures(whereClause);

          // Zoom to matching features (without changing selection)
          const currentMapView = jimuMapViewRef.current;
          if (currentMapView?.view) {
            const layer = ds.layer as __esri.FeatureLayer;
            if (layer) {
              const query = layer.createQuery();
              query.where = whereClause;
              query.returnGeometry = true;
              query.outFields = ["*"];
              query.num = 1000;

              const queryResult = await layer.queryFeatures(query);

              // Store filtered features for navigation buttons
              const features = queryResult.features || [];
              setFilteredFeatures(features);
              setCurrentFeatureIndex(features.length > 0 ? 0 : -1);

              if (queryResult.features?.length > 0) {
                // Calculate combined extent of all features
                let combinedExtent: __esri.Extent = null;

                queryResult.features.forEach((feature) => {
                  if (feature.geometry) {
                    let featureExtent: __esri.Extent = null;

                    if (feature.geometry.type === "point") {
                      const point = feature.geometry as __esri.Point;
                      featureExtent = {
                        xmin: point.x,
                        xmax: point.x,
                        ymin: point.y,
                        ymax: point.y,
                        spatialReference: point.spatialReference,
                      } as __esri.Extent;
                    } else {
                      featureExtent = (
                        feature.geometry as __esri.Polygon | __esri.Polyline
                      ).extent;
                    }

                    if (featureExtent) {
                      if (!combinedExtent) {
                        combinedExtent = featureExtent.clone
                          ? featureExtent.clone()
                          : ({ ...featureExtent } as __esri.Extent);
                      } else {
                        if (featureExtent.xmin < combinedExtent.xmin)
                          combinedExtent.xmin = featureExtent.xmin;
                        if (featureExtent.ymin < combinedExtent.ymin)
                          combinedExtent.ymin = featureExtent.ymin;
                        if (featureExtent.xmax > combinedExtent.xmax)
                          combinedExtent.xmax = featureExtent.xmax;
                        if (featureExtent.ymax > combinedExtent.ymax)
                          combinedExtent.ymax = featureExtent.ymax;
                      }
                    }
                  }
                });

                // Zoom to combined extent
                if (combinedExtent) {
                  // Capture current extent before zooming (for back button to return to)
                  preFilterExtentRef.current =
                    currentMapView.view.extent.clone();
                  setHasNavigated(true);
                  setFilterCleared(false);

                  const isPoint =
                    combinedExtent.xmin === combinedExtent.xmax &&
                    combinedExtent.ymin === combinedExtent.ymax;
                  if (isPoint) {
                    await currentMapView.view.goTo({
                      target: {
                        x: combinedExtent.xmin,
                        y: combinedExtent.ymin,
                        spatialReference: combinedExtent.spatialReference,
                      },
                      zoom: 15,
                    });
                  } else {
                    await currentMapView.view.goTo(
                      combinedExtent.expand
                        ? combinedExtent.expand(1.5)
                        : combinedExtent,
                    );
                  }

                  // Mark as first search complete so next search zooms to first feature
                  setHasSearched(true);
                }
              }
            }
          }
        }
      }
    } catch (error) {
      console.error(
        "[FilterWidget] Error auto-populating from selection:",
        error,
      );
    }
  };

  // By default, if we have no filterFields configured, show a placeholder
  let mainContent = (
    <WidgetPlaceholder
      icon={alertIcon}
      message={defaultMessages.chooseAttribute}
    />
  );

  if (props.config.filterFields && props.config.filterFields.length > 0) {
    const getFieldDisplayName = (field: string) => {
      if (field === "__ALL_FIELDS__") {
        return "Search all fields";
      }
      return (
        props.config.fieldDisplayNames?.[field] || fieldAliases[field] || field
      );
    };

    const selectedFieldDisplayName = getFieldDisplayName(selectedField);

    const getPlaceholderText = () => {
      if (!selectedField) {
        return "Select a field first...";
      }
      if (selectedField === "__ALL_FIELDS__") {
        if (props.config.placeholderText) {
          return props.config.placeholderText.replace("{field}", "all fields");
        }
        return "Search all fields...";
      }
      if (props.config.placeholderText) {
        return props.config.placeholderText.replace(
          "{field}",
          selectedFieldDisplayName,
        );
      }
      return `Filter ${selectedFieldDisplayName}...`;
    };

    mainContent = (
      <div>
        <InputGroup style={{ gap: "2px" }}>
          <Select
            value={selectedField}
            onChange={fieldSelectChangeHandler}
            placeholder="Field..."
            style={{ width: "100px", flex: "none" }}
          >
            {props.config.searchAllFields && (
              <Option key="__ALL_FIELDS__" value="__ALL_FIELDS__">
                Search all fields
              </Option>
            )}
            {props.config.filterFields.map((field) => (
              <Option key={field} value={field}>
                {getFieldDisplayName(field)}
              </Option>
            ))}
          </Select>
          <TextInput
            value={filterValue}
            placeholder={getPlaceholderText()}
            onChange={(e) => {
              textInputChangeHandler(e);
            }}
            onKeyDown={handleKeyDown}
            disabled={!selectedField}
          />
          {filterValue && (
            <Button
              icon
              type="tertiary"
              onClick={handleClearFilter}
              title="Clear filter text"
              style={{ marginLeft: "-30px", zIndex: 1 }}
            >
              <CloseOutlined size="s" />
            </Button>
          )}
          {props.config.selectFirstOnEnter && (
            <Button
              icon
              onClick={handleSearchButtonClick}
              disabled={!selectedField || !filterValue || searchComplete}
              title="Select first result"
            >
              <SearchOutlined />
            </Button>
          )}
          <Button
            icon
            type="tertiary"
            onClick={handleAutoPopulateFromSelection}
            disabled={
              !hasSelectedFeatures ||
              !selectedField ||
              selectedField === "__ALL_FIELDS__"
            }
            title="Auto-populate from selected feature"
            style={{ backgroundColor: "#2d2d2d" }}
          >
            <PinEsriOutlined />
          </Button>
          {hasNavigated && (
            <Button
              icon
              onClick={handleBackButton}
              title={
                filterCleared
                  ? "Return to initial extent"
                  : "Clear filter and return to previous extent"
              }
            >
              {filterCleared ? <HomeOutlined /> : <ArrowUndoOutlined />}
            </Button>
          )}
          {filteredFeatures.length > 1 && (
            <>
              <Button
                icon
                onClick={handlePreviousFeature}
                title="Previous feature"
              >
                <LeftOutlined />
              </Button>
              <span
                style={{
                  fontSize: "12px",
                  minWidth: "50px",
                  textAlign: "center",
                  alignSelf: "center",
                  color: "white"
                  backgroundColor: "#2d2d2d",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  height: "32px",
                }}
              >
                {currentFeatureIndex + 1} / {filteredFeatures.length}
              </span>
              <Button icon onClick={handleNextFeature} title="Next feature">
                <RightOutlined />
              </Button>
            </>
          )}
        </InputGroup>
        {props.useDataSources?.length > 0 && (
          <DataSourceComponent
            useDataSource={props.useDataSources[0]}
            widgetId={props.id}
            onDataSourceInfoChange={onDataSourceInfoChange}
          />
        )}
      </div>
    );
  }

  return (
    <div className="widget-get-map-coordinates jimu-widget p-2">
      {mainContent}
      {(props.config.drawFilteredFeatures || props.config.selectFirstOnEnter) &&
        props.config.mapWidgetId && (
          <JimuMapViewComponent
            useMapWidgetId={props.config.mapWidgetId}
            onActiveViewChange={onActiveViewChange}
          />
        )}
    </div>
  );
}
