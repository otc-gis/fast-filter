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
import { type AllWidgetProps, jsx, type FeatureLayerDataSource, type SqlQueryParams, DataSourceManager, React } from 'jimu-core'
import type { IMConfig } from '../config'
import { TextInput, WidgetPlaceholder, Select, Option, InputGroup, Button } from 'jimu-ui'
import { SearchOutlined } from 'jimu-icons/outlined/editor/search'
import { JimuMapViewComponent, type JimuMapView, loadArcGISJSAPIModules } from 'jimu-arcgis'

import defaultMessages from './translations/default'
const alertIcon = require('./assets/alert.svg')
const { useState, useEffect, useRef } = React

// Store loaded ArcGIS modules
let arcgisModules: {
  Graphic: any
  SimpleFillSymbol: any
  SimpleLineSymbol: any
  SimpleMarkerSymbol: any
} | null = null

export default function (props: AllWidgetProps<IMConfig>) {
  const [selectedField, setSelectedField] = useState<string>('')
  const [filterValue, setFilterValue] = useState<string>('')
  const [fieldAliases, setFieldAliases] = useState<{ [fieldName: string]: string }>({})
  const [jimuMapView, setJimuMapView] = useState<JimuMapView>(null)
  const [modulesLoaded, setModulesLoaded] = useState<boolean>(false)
  const jimuMapViewRef = useRef<JimuMapView>(null)

  // Load ArcGIS modules on mount
  useEffect(() => {
    if (!arcgisModules) {
      loadArcGISJSAPIModules([
        'esri/Graphic',
        'esri/symbols/SimpleFillSymbol',
        'esri/symbols/SimpleLineSymbol',
        'esri/symbols/SimpleMarkerSymbol'
      ]).then(([Graphic, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol]) => {
        arcgisModules = { Graphic, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol }
        setModulesLoaded(true)
        console.log('[FilterWidget] ArcGIS modules loaded successfully')
      }).catch(err => {
        console.error('[FilterWidget] Failed to load ArcGIS modules:', err)
      })
    } else {
      setModulesLoaded(true)
    }
  }, [])

  // Fetch field aliases from the data source
  useEffect(() => {
    if (props.useDataSources && props.useDataSources.length > 0) {
      const dsManager = DataSourceManager.getInstance()
      const useDataSource = props.useDataSources[0]
      const ds: FeatureLayerDataSource = dsManager.getDataSource(useDataSource.dataSourceId) as FeatureLayerDataSource

      if (ds && ds.getSchema()) {
        const schema = ds.getSchema()
        const aliasMap: { [fieldName: string]: string } = {}

        if (schema.fields) {
          Object.keys(schema.fields).forEach((fieldName) => {
            const field = schema.fields[fieldName]
            aliasMap[fieldName] = field.alias || fieldName
          })
        }

        setFieldAliases(aliasMap)
      }
    }
  }, [props.useDataSources])

  // Set the default field when the component mounts or when defaultField changes
  useEffect(() => {
    if (props.config.defaultField && !selectedField) {
      setSelectedField(props.config.defaultField)
    }
  }, [props.config.defaultField, selectedField])

  // Handle map view activation
  const onActiveViewChange = (jmv: JimuMapView) => {
    console.log('[FilterWidget] onActiveViewChange called', { jmv, hasView: !!jmv?.view })
    if (jmv) {
      setJimuMapView(jmv)
      jimuMapViewRef.current = jmv  // Also store in ref for immediate access

      // Log view status - we'll use view.graphics directly for drawing
      console.log('[FilterWidget] Map view ready, using view.graphics for drawing', {
        hasViewGraphics: !!jmv.view?.graphics,
        currentGraphicsCount: jmv.view?.graphics?.length || 0
      })
    }
  }

  // Function to draw filtered features on the map
  const drawFilteredFeatures = async (whereClause: string) => {
    // Use ref for immediate access (state might not be updated yet)
    const currentMapView = jimuMapViewRef.current

    console.log('[FilterWidget] drawFilteredFeatures called', {
      whereClause,
      drawEnabled: props.config.drawFilteredFeatures,
      hasJimuMapView: !!currentMapView,
      hasJimuMapViewState: !!jimuMapView,
      hasViewGraphics: !!currentMapView?.view?.graphics,
      modulesLoaded: !!arcgisModules
    })

    if (!props.config.drawFilteredFeatures || !currentMapView?.view) {
      console.log('[FilterWidget] Early return - missing requirements', {
        drawEnabled: props.config.drawFilteredFeatures,
        hasMapView: !!currentMapView,
        hasView: !!currentMapView?.view
      })
      return
    }

    // Check if modules are loaded
    if (!arcgisModules) {
      console.log('[FilterWidget] ArcGIS modules not loaded yet, skipping draw')
      return
    }

    const { Graphic, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol } = arcgisModules

    // Clear existing filter graphics from view.graphics (using attribute to identify them)
    const existingFilterGraphics = currentMapView.view.graphics.filter(g => g.attributes?.isFilterHighlight)
    existingFilterGraphics.forEach(g => currentMapView.view.graphics.remove(g))
    console.log('[FilterWidget] Cleared existing filter graphics from view:', existingFilterGraphics.length)

    // If no filter value, don't draw anything
    if (!whereClause || whereClause === '1=1') {
      console.log('[FilterWidget] No filter value, skipping draw')
      return
    }

    if (!props.useDataSources || props.useDataSources.length === 0) {
      console.log('[FilterWidget] No data sources configured')
      return
    }

    const dsManager = DataSourceManager.getInstance()
    const useDataSource = props.useDataSources[0]
    const ds: FeatureLayerDataSource = dsManager.getDataSource(useDataSource.dataSourceId) as FeatureLayerDataSource

    if (!ds) {
      console.log('[FilterWidget] Data source not found')
      return
    }

    console.log('[FilterWidget] Got data source', { dsId: useDataSource.dataSourceId })

    try {
      const threshold = props.config.drawThreshold || 100

      // Get the actual FeatureLayer from the DataSource to query with proper geometry
      const layer = ds.layer as __esri.FeatureLayer
      if (!layer) {
        console.log('[FilterWidget] No FeatureLayer found on data source')
        return
      }

      console.log('[FilterWidget] Got FeatureLayer:', layer.title)

      // Query the FeatureLayer directly for proper geometry objects
      const query = layer.createQuery()
      query.where = whereClause
      query.returnGeometry = true
      query.outFields = ['*']

      console.log('[FilterWidget] Querying FeatureLayer with where:', whereClause)

      const queryResult = await layer.queryFeatures(query)

      const featureCount = queryResult.features?.length || 0
      console.log('[FilterWidget] Query result', {
        hasFeatures: !!queryResult.features,
        featureCount: featureCount,
        threshold: threshold
      })

      if (!queryResult.features || featureCount === 0) {
        console.log('[FilterWidget] No features returned')
        return
      }

      // Check threshold after getting results
      if (featureCount > threshold) {
        console.log('[FilterWidget] Feature count exceeds threshold, skipping draw', { featureCount, threshold })
        return
      }

      // Log first feature structure for debugging
      if (queryResult.features.length > 0) {
        const firstFeature = queryResult.features[0]
        console.log('[FilterWidget] First feature structure', {
          hasGeometry: !!firstFeature.geometry,
          geometryType: firstFeature.geometry?.type,
          geometry: firstFeature.geometry
        })
      }

      // Create symbols based on geometry type
      const polygonSymbol = new SimpleFillSymbol({
        color: [250, 255, 0, 0.12],
        outline: {
          color: [255, 0, 0, 1],
          width: 3
        }
      })

      const lineSymbol = new SimpleLineSymbol({
        color: [0, 122, 194, 1],
        width: 3
      })

      const pointSymbol = new SimpleMarkerSymbol({
        color: [0, 122, 194, 0.8],
        outline: {
          color: [255, 255, 255, 1],
          width: 1
        },
        size: 10
      })

      let graphicsAdded = 0

      // Add graphics for each feature - features from queryFeatures have proper geometry
      // Add directly to view.graphics for guaranteed visibility
      queryResult.features.forEach((feature, index) => {
        const geometry = feature.geometry

        if (geometry) {
          let symbol
          const geomType = geometry.type

          if (geomType === 'polygon' || geomType === 'extent') {
            symbol = polygonSymbol
          } else if (geomType === 'polyline') {
            symbol = lineSymbol
          } else {
            symbol = pointSymbol
          }

          const graphic = new Graphic({
            geometry: geometry,
            symbol: symbol,
            attributes: { isFilterHighlight: true }  // Mark for identification
          })

          // Add directly to view.graphics (always on top)
          currentMapView.view.graphics.add(graphic)
          graphicsAdded++
        }
      })

      console.log('[FilterWidget] Graphics added to view.graphics', {
        graphicsAdded,
        viewGraphicsCount: currentMapView.view.graphics.length
      })
    } catch (error) {
      console.error('[FilterWidget] Error drawing filtered features:', error)
    }
  }

  // Clean up filter graphics when component unmounts
  useEffect(() => {
    return () => {
      if (jimuMapViewRef.current?.view?.graphics) {
        console.log('[FilterWidget] Cleaning up filter graphics')
        const filterGraphics = jimuMapViewRef.current.view.graphics.filter(g => g.attributes?.isFilterHighlight)
        filterGraphics.forEach(g => jimuMapViewRef.current.view.graphics.remove(g))
      }
    }
  }, [jimuMapView])

  // Helper function to escape single quotes for SQL
  const escapeSqlValue = (val: string): string => {
    return val.replace(/'/g, "''")
  }

  // Helper function to build WHERE clause from input value (single field, comma-separated terms)
  const buildWhereClause = (inputValue: string, fieldName: string): string => {
    if (!inputValue || !inputValue.trim()) {
      return '1=1'
    }

    // Split by comma, trim whitespace, filter empty items
    const terms = inputValue
      .split(',')
      .map(term => term.trim())
      .filter(term => term.length > 0)

    if (terms.length === 0) {
      return '1=1'
    }

    // Build OR clause for each term
    const conditions = terms.map(term => {
      const escapedTerm = escapeSqlValue(term)
      return `${fieldName} LIKE '%${escapedTerm}%'`
    })

    return conditions.join(' OR ')
  }

  // Helper function to build WHERE clause for searching all configured fields
  const buildAllFieldsWhereClause = (inputValue: string, fieldNames: string[]): string => {
    if (!inputValue || !inputValue.trim() || !fieldNames || fieldNames.length === 0) {
      return '1=1'
    }

    const escapedValue = escapeSqlValue(inputValue.trim())

    // Build OR clause for each field (single search term across all fields)
    const conditions = fieldNames.map(fieldName => {
      return `${fieldName} LIKE '%${escapedValue}%'`
    })

    return conditions.join(' OR ')
  }

  const textInputChangeHandler = (evt) => {
    const value = evt.target.value
    setFilterValue(value)

    if (props.useDataSources?.length > 0 && selectedField) {
      // First get the DataSourceManager instance
      const dsManager = DataSourceManager.getInstance()

      // Get the data source using useDataSource.dataSourceId
      const useDataSource = props.useDataSources[0]
      const ds: FeatureLayerDataSource = dsManager.getDataSource(useDataSource.dataSourceId) as FeatureLayerDataSource

      // Build the WHERE clause based on selected field
      let whereClause: string
      if (selectedField === '__ALL_FIELDS__') {
        // Search all fields - single value across all configured fields (no comma parsing)
        whereClause = buildAllFieldsWhereClause(value, props.config.filterFields)
      } else {
        // Single field - comma-separated values supported
        whereClause = buildWhereClause(value, selectedField)
      }

      const queryParams: SqlQueryParams = {
        where: whereClause
      }

      // Filter the data source using updateQueryParams function.
      ds.updateQueryParams(queryParams, props.id)

      // Draw filtered features if enabled
      drawFilteredFeatures(whereClause)
    }
  }

  const fieldSelectChangeHandler = (evt) => {
    setSelectedField(evt.target.value)
    setFilterValue('')  // Clear the filter input when field changes

    // Reset the filter when field changes
    if (props.useDataSources.length > 0) {
      const dsManager = DataSourceManager.getInstance()
      const useDataSource = props.useDataSources[0]
      const ds: FeatureLayerDataSource = dsManager.getDataSource(useDataSource.dataSourceId) as FeatureLayerDataSource
      const queryParams: SqlQueryParams = {
        where: '1=1'
      }
      ds.updateQueryParams(queryParams, props.id)

      // Clear filter graphics when field changes
      if (jimuMapViewRef.current?.view?.graphics) {
        const filterGraphics = jimuMapViewRef.current.view.graphics.filter(g => g.attributes?.isFilterHighlight)
        filterGraphics.forEach(g => jimuMapViewRef.current.view.graphics.remove(g))
      }
    }
  }

  // Select first result function - used by both Enter key and search button
  const selectFirstResult = async () => {
    console.log('[FilterWidget] selectFirstResult called', {
      filterValue,
      selectedField,
      hasDataSources: !!props.useDataSources?.length
    })

    if (!filterValue) {
      console.log('[FilterWidget] No filter value entered')
      return
    }

    if (!selectedField) {
      console.log('[FilterWidget] No field selected')
      return
    }

    if (!props.useDataSources?.length) {
      console.log('[FilterWidget] No data sources configured')
      return
    }

    const currentMapView = jimuMapViewRef.current
    console.log('[FilterWidget] Map view check', {
      hasJimuMapViewRef: !!currentMapView,
      hasView: !!currentMapView?.view,
      mapWidgetId: props.config.mapWidgetId
    })

    if (!currentMapView?.view) {
      console.log('[FilterWidget] No map view available for select first')
      return
    }

    const dsManager = DataSourceManager.getInstance()
    const useDataSource = props.useDataSources[0]
    const ds: FeatureLayerDataSource = dsManager.getDataSource(useDataSource.dataSourceId) as FeatureLayerDataSource

    if (!ds) {
      console.log('[FilterWidget] Data source not found')
      return
    }

    console.log('[FilterWidget] Data source found', { dsId: useDataSource.dataSourceId })

    // Build the WHERE clause based on selected field
    let whereClause: string
    if (selectedField === '__ALL_FIELDS__') {
      whereClause = buildAllFieldsWhereClause(filterValue, props.config.filterFields)
    } else {
      whereClause = buildWhereClause(filterValue, selectedField)
    }

    console.log('[FilterWidget] Built WHERE clause for select first', { whereClause })

    try {
      const layer = ds.layer as __esri.FeatureLayer
      if (!layer) {
        console.log('[FilterWidget] No FeatureLayer found on data source')
        return
      }

      // Get sort configuration from data source
      let orderByFields: string[] = []
      try {
        // Try to get sort info from the data source's current query params
        const currentQueryParams = ds.getCurrentQueryParams()
        console.log('[FilterWidget] Current query params from data source', {
          currentQueryParams,
          hasOrderBy: !!currentQueryParams?.orderByFields
        })

        if (currentQueryParams?.orderByFields) {
          orderByFields = currentQueryParams.orderByFields
        }

        // Also check if there's a configured sort on the data source
        const dsConfig = ds.getDataSourceJson()
        console.log('[FilterWidget] Data source config', {
          dsConfig,
          hasSortOptions: !!dsConfig?.sortOptions
        })

        if (!orderByFields.length && dsConfig?.sortOptions?.length > 0) {
          // Convert sort options to orderByFields format: "fieldName ASC" or "fieldName DESC"
          orderByFields = dsConfig.sortOptions.map((sort: any) => {
            const direction = sort.order === 'desc' ? 'DESC' : 'ASC'
            return `${sort.fieldName} ${direction}`
          })
        }
      } catch (sortError) {
        console.log('[FilterWidget] Could not get sort info:', sortError)
      }

      console.log('[FilterWidget] Querying for first feature', {
        layerTitle: layer.title,
        orderByFields
      })

      // Query for the first matching feature
      const query = layer.createQuery()
      query.where = whereClause
      query.returnGeometry = true
      query.outFields = ['*']
      query.num = 1  // Only get the first result

      // Apply sort order if configured
      if (orderByFields.length > 0) {
        query.orderByFields = orderByFields
        console.log('[FilterWidget] Applied sort order to query', { orderByFields })
      }

      const queryResult = await layer.queryFeatures(query)

      console.log('[FilterWidget] Query result', {
        featureCount: queryResult.features?.length || 0,
        hasFeatures: !!queryResult.features?.length
      })

      if (queryResult.features && queryResult.features.length > 0) {
        const firstFeature = queryResult.features[0]

        console.log('[FilterWidget] First feature', {
          hasGeometry: !!firstFeature.geometry,
          geometryType: firstFeature.geometry?.type,
          attributes: firstFeature.attributes
        })

        // Select the feature - open popup
        console.log('[FilterWidget] Opening popup', {
          hasPopup: !!currentMapView.view.popup,
          popupType: typeof currentMapView.view.popup,
          popupMethods: currentMapView.view.popup ? Object.keys(currentMapView.view.popup) : []
        })

        // Try different methods to open popup
        const popupLocation = firstFeature.geometry.type === 'point'
          ? firstFeature.geometry as __esri.Point
          : (firstFeature.geometry as __esri.Polygon | __esri.Polyline).extent?.center

        try {
          // Method 1: Set properties directly
          currentMapView.view.popup.features = [firstFeature]
          currentMapView.view.popup.location = popupLocation
          currentMapView.view.popup.visible = true
          console.log('[FilterWidget] Popup opened via property assignment')
        } catch (popupError) {
          console.log('[FilterWidget] Could not open popup:', popupError)
        }

        // Select the feature in the data source
        try {
          const objectIdField = layer.objectIdField
          const objectId = firstFeature.attributes[objectIdField]
          console.log('[FilterWidget] Selecting feature in data source', { objectIdField, objectId })

          // Select the record by its ID in the data source
          ds.selectRecordsByIds([String(objectId)])
          console.log('[FilterWidget] Feature selected in data source successfully')
        } catch (selectError) {
          console.error('[FilterWidget] Could not select feature:', selectError)
        }

        // Zoom to the feature
        if (firstFeature.geometry) {
          console.log('[FilterWidget] Zooming to feature')
          if (firstFeature.geometry.type === 'point') {
            await currentMapView.view.goTo({
              target: firstFeature.geometry,
              zoom: 15
            })
          } else {
            await currentMapView.view.goTo(firstFeature.geometry.extent.expand(1.5))
          }
          console.log('[FilterWidget] Zoom complete')
        }

        console.log('[FilterWidget] Successfully selected first result on Enter', firstFeature)
      } else {
        console.log('[FilterWidget] No features found matching the query')
      }
    } catch (error) {
      console.error('[FilterWidget] Error selecting first result:', error)
    }
  }

  // Handle Enter key press to select first result
  const handleKeyDown = async (evt: React.KeyboardEvent) => {
    if (evt.key !== 'Enter') {
      return
    }

    if (!props.config.selectFirstOnEnter) {
      return
    }

    console.log('[FilterWidget] Enter key pressed, selecting first result')
    await selectFirstResult()
  }

  // Handle search button click
  const handleSearchButtonClick = async () => {
    console.log('[FilterWidget] Search button clicked, selecting first result')
    await selectFirstResult()
  }

  // By default, if we have no filterFields configured, show a placeholder:
  let mainContent = <WidgetPlaceholder icon={alertIcon} message={defaultMessages.chooseAttribute} />

  if (props.config.filterFields && props.config.filterFields.length > 0) {
    // If filterFields are configured, show the integrated field dropdown and text input
    // Use custom display names if configured, otherwise fall back to aliases or field names
    const getFieldDisplayName = (field: string) => {
      if (field === '__ALL_FIELDS__') {
        return 'Search all fields'
      }
      return props.config.fieldDisplayNames?.[field] || fieldAliases[field] || field
    }

    const selectedFieldDisplayName = getFieldDisplayName(selectedField)

    // Use custom placeholder text if configured, otherwise use default format
    const getPlaceholderText = () => {
      if (!selectedField) {
        return 'Select a field first...'
      }
      if (selectedField === '__ALL_FIELDS__') {
        if (props.config.placeholderText) {
          return props.config.placeholderText.replace('{field}', 'all fields')
        }
        return 'Search all fields...'
      }
      if (props.config.placeholderText) {
        // Replace {field} with the selected field's display name
        return props.config.placeholderText.replace('{field}', selectedFieldDisplayName)
      }
      return `Filter ${selectedFieldDisplayName}...`
    }

    mainContent = <div>
      <InputGroup>
        <Select
          value={selectedField}
          onChange={fieldSelectChangeHandler}
          placeholder="Field..."
          style={{ width: '150px', flex: 'none' }}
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
          onChange={(e) => { textInputChangeHandler(e) }}
          onKeyDown={handleKeyDown}
          disabled={!selectedField}
        />
        {props.config.selectFirstOnEnter && (
          <Button
            icon
            onClick={handleSearchButtonClick}
            disabled={!selectedField || !filterValue}
            title="Select first result"
          >
            <SearchOutlined />
          </Button>
        )}
      </InputGroup>
    </div>
  };

  // Log render state
  console.log('[FilterWidget] Render state', {
    drawFilteredFeatures: props.config.drawFilteredFeatures,
    selectFirstOnEnter: props.config.selectFirstOnEnter,
    mapWidgetId: props.config.mapWidgetId,
    willRenderMapComponent: !!((props.config.drawFilteredFeatures || props.config.selectFirstOnEnter) && props.config.mapWidgetId),
    jimuMapViewState: !!jimuMapView,
    jimuMapViewRef: !!jimuMapViewRef.current
  })

  return (
    <div className="widget-get-map-coordinates jimu-widget p-2">
      {mainContent}
      {(props.config.drawFilteredFeatures || props.config.selectFirstOnEnter) && props.config.mapWidgetId && (
        <JimuMapViewComponent
          useMapWidgetId={props.config.mapWidgetId}
          onActiveViewChange={onActiveViewChange}
        />
      )}
    </div>
  )
}
