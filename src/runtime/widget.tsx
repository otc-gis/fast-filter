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
import { TextInput, WidgetPlaceholder, Select, Option, InputGroup } from 'jimu-ui'

import defaultMessages from './translations/default'
const alertIcon = require('./assets/alert.svg')
const { useState, useEffect } = React

export default function (props: AllWidgetProps<IMConfig>) {
  const [selectedField, setSelectedField] = useState<string>('')
  const [filterValue, setFilterValue] = useState<string>('')
  const [fieldAliases, setFieldAliases] = useState<{ [fieldName: string]: string }>({})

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

  const textInputChangeHandler = (evt) => {
    const value = evt.target.value
    setFilterValue(value)

    if (props.useDataSources.length > 0 && selectedField) {
      // First get the DataSourceManager instance
      const dsManager = DataSourceManager.getInstance()

      // Get the data source using useDataSource.dataSourceId
      const useDataSource = props.useDataSources[0]
      const ds: FeatureLayerDataSource = dsManager.getDataSource(useDataSource.dataSourceId) as FeatureLayerDataSource

      // Build the queryParams, with the selected filterField and the value
      // that has been typed into the TextInput by the user
      // If the input is empty, return all data (including nulls) using '1=1'
      const queryParams: SqlQueryParams = {
        where: value ? `${selectedField} LIKE '%${value}%'` : '1=1'
      }

      // Filter the data source using updateQueryParams function.
      ds.updateQueryParams(queryParams, props.id)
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
    }
  }

  // By default, if we have no filterFields configured, show a placeholder:
  let mainContent = <WidgetPlaceholder icon={alertIcon} message={defaultMessages.chooseAttribute} />

  if (props.config.filterFields && props.config.filterFields.length > 0) {
    // If filterFields are configured, show the integrated field dropdown and text input
    // Use custom display names if configured, otherwise fall back to aliases or field names
    const getFieldDisplayName = (field: string) => {
      return props.config.fieldDisplayNames?.[field] || fieldAliases[field] || field
    }

    const selectedFieldDisplayName = getFieldDisplayName(selectedField)

    // Use custom placeholder text if configured, otherwise use default format
    const getPlaceholderText = () => {
      if (!selectedField) {
        return 'Select a field first...'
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
          disabled={!selectedField}
        />
      </InputGroup>
    </div>
  };

  return (
    <div className="widget-get-map-coordinates jimu-widget p-2">
      {mainContent}
    </div>
  )
}
