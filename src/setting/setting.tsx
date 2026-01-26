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
import { jsx, Immutable, type UseDataSource, JimuFieldType, DataSourceTypes } from 'jimu-core'
import type { AllWidgetSettingProps } from 'jimu-for-builder'
import { DataSourceSelector, FieldSelector } from 'jimu-ui/advanced/data-source-selector'
import {
  SettingSection,
  SettingRow,
  MapWidgetSelector
} from 'jimu-ui/advanced/setting-components'
import { TextInput, Label, Switch, NumericInput, Select, Option } from 'jimu-ui'
import type { IMConfig } from '../config'
import defaultI18nMessages from './translations/default'

export default function (props: AllWidgetSettingProps<IMConfig>) {
  const supportedDsTypes = Immutable([DataSourceTypes.FeatureLayer])
  const supportedFieldTypes = Immutable([JimuFieldType.String])

  // When the dataSource is chosen, save it to the settings.
  const onDataSourceChange = (useDataSources: UseDataSource[]) => {
    if (!useDataSources) {
      return
    }

    props.onSettingChange({
      id: props.id,
      useDataSources: useDataSources
    })
  }

  // When fields are chosen from the dropdown, save them to the settings.
  const fieldsListChangeHandler = (evt) => {
    if (evt) {
      const fieldNames = evt.map((field) => field.name)
      props.onSettingChange({
        id: props.id,
        config: props.config.set('filterFields', fieldNames)
      })
    }
  }

  // When the default field is chosen, save it to the settings.
  const defaultFieldChangeHandler = (evt) => {
    if (evt && evt.length === 1) {
      props.onSettingChange({
        id: props.id,
        config: props.config.set('defaultField', evt[0].name)
      })
    }
  }

  // When a field display name is changed, save it to the settings.
  const fieldDisplayNameChangeHandler = (fieldName: string, displayName: string) => {
    const currentDisplayNames = props.config.fieldDisplayNames || {}
    const updatedDisplayNames = {
      ...currentDisplayNames,
      [fieldName]: displayName
    }
    props.onSettingChange({
      id: props.id,
      config: props.config.set('fieldDisplayNames', updatedDisplayNames)
    })
  }

  // When the placeholder text is changed, save it to the settings.
  const placeholderTextChangeHandler = (text: string) => {
    props.onSettingChange({
      id: props.id,
      config: props.config.set('placeholderText', text)
    })
  }

  // When the draw filtered features toggle is changed, save it to the settings.
  const drawFilteredFeaturesChangeHandler = (evt) => {
    props.onSettingChange({
      id: props.id,
      config: props.config.set('drawFilteredFeatures', evt.target.checked)
    })
  }

  // When the draw threshold is changed, save it to the settings.
  const drawThresholdChangeHandler = (value: number) => {
    props.onSettingChange({
      id: props.id,
      config: props.config.set('drawThreshold', value)
    })
  }

  // When the map widget is changed, save it to the settings.
  const mapWidgetChangeHandler = (useMapWidgetIds: string[]) => {
    props.onSettingChange({
      id: props.id,
      config: props.config.set('mapWidgetId', useMapWidgetIds?.[0] || null)
    })
  }

  // When the search all fields toggle is changed, save it to the settings.
  const searchAllFieldsChangeHandler = (evt) => {
    props.onSettingChange({
      id: props.id,
      config: props.config.set('searchAllFields', evt.target.checked)
    })
  }

  // When the select first on enter toggle is changed, save it to the settings.
  const selectFirstOnEnterChangeHandler = (evt) => {
    props.onSettingChange({
      id: props.id,
      config: props.config.set('selectFirstOnEnter', evt.target.checked)
    })
  }

  return (
    <div>
      <div className="widget-setting-get-map-coordinates">

        <SettingSection
          className="data-source-selector-section"
          title={props.intl.formatMessage({
            id: 'dataSourceSelectorLabel',
            defaultMessage: defaultI18nMessages.selectDataSource
          })}
        >
          <SettingRow>
            <DataSourceSelector
              types={supportedDsTypes}
              useDataSourcesEnabled
              mustUseDataSource
              useDataSources={props.useDataSources}
              onChange={onDataSourceChange} widgetId={props.id}
              hideDataView={false}
            />

          </SettingRow>
        </SettingSection>

        {props.useDataSources && props.useDataSources.length > 0 &&
          <SettingSection
            className="attribute-selector-section"
            title={props.intl.formatMessage({
              id: 'chooseAttributeSelectorLabel',
              defaultMessage: defaultI18nMessages.chooseAttribute
            })}
          >
            <SettingRow>
              <FieldSelector
                useDataSources={props.useDataSources}
                types={supportedFieldTypes}
                onChange={fieldsListChangeHandler}
                selectedFields={Immutable(props.config.filterFields || [])}
                isMultiple={true}
                isSearchInputHidden={false}
                isDataSourceDropDownHidden
                useDropdown
              />
            </SettingRow>
          </SettingSection>
        }

        {props.useDataSources && props.useDataSources.length > 0 && props.config.filterFields && props.config.filterFields.length > 1 &&
          <SettingSection
            className="search-all-fields-section"
            title="Search Options"
          >
            <SettingRow label="Enable 'Search all fields' option:">
              <Switch
                checked={props.config.searchAllFields || false}
                onChange={searchAllFieldsChangeHandler}
              />
            </SettingRow>
            {props.config.searchAllFields &&
              <SettingRow>
                <p style={{ fontSize: '12px', color: '#6a6a6a', margin: 0 }}>
                  Adds "Search all fields" to the dropdown. When selected, searches across all configured fields (comma-separated parsing disabled).
                </p>
              </SettingRow>
            }
          </SettingSection>
        }

        {props.useDataSources && props.useDataSources.length > 0 && props.config.filterFields && props.config.filterFields.length > 0 &&
          <SettingSection
            className="enter-behavior-section"
            title="Enter Key Behavior"
          >
            <SettingRow label="Select first result on Enter:">
              <Switch
                checked={props.config.selectFirstOnEnter || false}
                onChange={selectFirstOnEnterChangeHandler}
              />
            </SettingRow>
            {props.config.selectFirstOnEnter &&
              <SettingRow>
                <p style={{ fontSize: '12px', color: '#6a6a6a', margin: 0 }}>
                  When pressing Enter, automatically selects and zooms to the first matching feature.
                </p>
              </SettingRow>
            }
            {props.config.selectFirstOnEnter && !props.config.drawFilteredFeatures &&
              <SettingRow flow="wrap" label="Select map widget:">
                <MapWidgetSelector
                  useMapWidgetIds={props.config.mapWidgetId ? [props.config.mapWidgetId] : []}
                  onSelect={mapWidgetChangeHandler}
                />
              </SettingRow>
            }
          </SettingSection>
        }

        {props.useDataSources && props.useDataSources.length > 0 && props.config.filterFields && props.config.filterFields.length > 0 &&
          <SettingSection
            className="default-field-selector-section"
            title="Default Field"
          >
            <SettingRow>
              <Select
                value={props.config.defaultField || ''}
                onChange={(e) => {
                  props.onSettingChange({
                    id: props.id,
                    config: props.config.set('defaultField', e.target.value)
                  })
                }}
                placeholder="Select default field..."
                style={{ width: '100%' }}
              >
                {props.config.searchAllFields && (
                  <Option value="__ALL_FIELDS__">Search all fields</Option>
                )}
                {props.config.filterFields.map((fieldName) => (
                  <Option key={fieldName} value={fieldName}>
                    {props.config.fieldDisplayNames?.[fieldName] || fieldName}
                  </Option>
                ))}
              </Select>
            </SettingRow>
          </SettingSection>
        }

        {props.useDataSources && props.useDataSources.length > 0 && props.config.filterFields && props.config.filterFields.length > 0 &&
          <SettingSection
            className="field-display-names-section"
            title="Field Display Names"
          >
            {props.config.filterFields.map((fieldName) => (
              <SettingRow key={fieldName} label={`${fieldName}:`}>
                <TextInput
                  type="text"
                  value={props.config.fieldDisplayNames?.[fieldName] || ''}
                  placeholder={`Default: ${fieldName}`}
                  onChange={(e) => fieldDisplayNameChangeHandler(fieldName, e.target.value)}
                />
              </SettingRow>
            ))}
          </SettingSection>
        }

        {props.useDataSources && props.useDataSources.length > 0 && props.config.filterFields && props.config.filterFields.length > 0 &&
          <SettingSection
            className="placeholder-text-section"
            title="Text Input Placeholder"
          >
            <SettingRow label="Custom placeholder text:">
              <TextInput
                type="text"
                value={props.config.placeholderText || ''}
                placeholder="Default: Filter {field}..."
                onChange={(e) => placeholderTextChangeHandler(e.target.value)}
              />
            </SettingRow>
          </SettingSection>
        }

        {props.useDataSources && props.useDataSources.length > 0 && props.config.filterFields && props.config.filterFields.length > 0 &&
          <SettingSection
            className="draw-features-section"
            title="Draw Filtered Features"
          >
            <SettingRow label="Draw shapes on map:">
              <Switch
                checked={props.config.drawFilteredFeatures || false}
                onChange={drawFilteredFeaturesChangeHandler}
              />
            </SettingRow>
            {props.config.drawFilteredFeatures &&
              <SettingRow label="Max features to draw:">
                <NumericInput
                  value={props.config.drawThreshold || 100}
                  min={1}
                  max={10000}
                  onChange={drawThresholdChangeHandler}
                  style={{ width: '100px' }}
                />
              </SettingRow>
            }
            {props.config.drawFilteredFeatures &&
              <SettingRow flow="wrap" label="Select map widget:">
                <MapWidgetSelector
                  useMapWidgetIds={props.config.mapWidgetId ? [props.config.mapWidgetId] : []}
                  onSelect={mapWidgetChangeHandler}
                />
              </SettingRow>
            }
          </SettingSection>
        }

      </div>
    </div>
  )
};
