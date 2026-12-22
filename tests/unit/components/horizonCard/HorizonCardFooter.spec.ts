import { NumberFormat, TimeFormat } from 'custom-card-helpers'

import { HorizonCardFooter } from '../../../../src/components/horizonCard'
import { Constants } from '../../../../src/constants'
import type { IHorizonCardConfig, THorizonCardData } from '../../../../src/types'
import { I18N } from '../../../../src/utils/I18N'
import { TemplateResultTestHelper } from '../../../helpers/TestHelpers'

jest.mock('../../../../src/utils/I18N', () => require('../../../mocks/I18N'))

describe('HorizonCardFooter', () => {
  const dateFieldsSun = ['dawn', 'noon', 'dusk']
  const dateFieldsMoon = ['moonrise', 'moonset']
  const numberFields = [
    'sun_azimuth', 'moon_azimuth', 'sun_elevation', 'moon_elevation',
    ['sun_azimuth', 'moon_azimuth'],
    ['sun_elevation', 'moon_elevation']
  ]
  const allFields = [...dateFieldsSun, ...dateFieldsMoon, ...numberFields, 'moon_phase']

  const falseFields = {}
  allFields.forEach((field) => {
    if (!(field instanceof Array)) {
      falseFields[field as string] = false
    }
  })

  const getConfigForValue = (field, config?) => {
    config = config || { fields: { ...falseFields } }
    config.fields[field] = true
    return config
  }
  const getConfigForValues = (fields) => {
    const config = { fields: { ...falseFields } }
    fields.forEach((f) => getConfigForValue(f, config))
    return config
  }

  const emptyData = () => ({
    sunData: {
      times: {},
    },
    moonData: {
      times: {}
    }
  })
  const getDataForValue = (field, data?) => {
    data = data || emptyData()

    if (dateFieldsSun.includes(field)) {
      data.sunData.times[field] = new Date(0)
    }

    if (dateFieldsMoon.includes(field)) {
      data.moonData.times[field] = new Date(0)
    }

    if (field.startsWith('sun_')) {
      data.sunData[field.substring('sun_'.length)] = 0
    }

    if (field.startsWith('moon_')) {
      const name = field.substring('moon_'.length)
      if (name === 'phase') {
        data.moonData[name] = Constants.MOON_PHASES.fullMoon
        data.moonData['phaseRotation'] = 0
      } else {
        data.moonData[name] = 0
      }
    }

    return data
  }
  const getDataForValues = (fields) => {
    const data = emptyData()
    fields.forEach((f) => getDataForValue(f, data))
    return data
  }

  const i18n = new I18N('en', 'UTC', TimeFormat.language, NumberFormat.language)

  describe('render', () => {
    for (const field of allFields) {
      it(`should render the ${field} field when it is present in the config and data for it is provided`, async () => {
        const config = field instanceof Array ? getConfigForValues(field) : getConfigForValue(field)
        const data = field instanceof Array ? getDataForValues(field) : getDataForValue(field)

        const horizonCardFooter = new HorizonCardFooter(config, data, i18n)

        const html = await TemplateResultTestHelper.renderElement(horizonCardFooter)

        expect(html).toMatchSnapshot()
      })

      it(`should render the ${field} field as '-' when it is present in the config but no data for it is provided`, async () => {
        const config = field instanceof Array ? getConfigForValues(field) : getConfigForValue(field)
        const data = {
          sunData: {
            times: {}
          },
          moonData: {
            times: {}
          }
        } as THorizonCardData

        const horizonCardFooter = new HorizonCardFooter(config, data, i18n)

        const html = await TemplateResultTestHelper.renderElement(horizonCardFooter)

        expect(html).toMatchSnapshot()
      })

      it(`should not render the ${field} field when it is not present in the config but data for it is provided`, async () => {
        const config = { fields: falseFields } as IHorizonCardConfig
        const data = field instanceof Array ? getDataForValues(field) : getDataForValue(field)

        const horizonCardFooter = new HorizonCardFooter(config, data, i18n)

        const html = await TemplateResultTestHelper.renderElement(horizonCardFooter)

        expect(html).toMatchSnapshot()
      })
    }

    it('renders the next_event countdown naming the upcoming event', async () => {
      const config = { fields: { ...falseFields, next_event: true } } as unknown as IHorizonCardConfig
      const data = {
        sunData: {
          times: {
            now: new Date('2023-06-07T16:15:00Z'),
            nextEvent: { type: 'sunset', time: new Date('2023-06-07T18:30:00Z') }
          }
        },
        moonData: { times: {} }
      } as unknown as THorizonCardData

      const html = await TemplateResultTestHelper.renderElement(new HorizonCardFooter(config, data, i18n))

      expect(html).toContain('horizon-card-field-next_event')
      expect(html).toContain('sunset_in')
      expect(html).toContain('2h 15m')
      expect(html).toMatchSnapshot()
    })

    it('renders next_event as - when no event is in reach (polar day/night)', async () => {
      const config = { fields: { ...falseFields, next_event: true } } as unknown as IHorizonCardConfig
      const data = {
        sunData: { times: { now: new Date('2023-06-07T16:15:00Z') } },
        moonData: { times: {} }
      } as unknown as THorizonCardData

      const html = await TemplateResultTestHelper.renderElement(new HorizonCardFooter(config, data, i18n))

      expect(html).toContain('next_event')
      expect(html).toContain('-')
      expect(html).toMatchSnapshot()
    })

    it('does not render next_event when the field is off, even with data', async () => {
      const config = { fields: { ...falseFields } } as unknown as IHorizonCardConfig
      const data = {
        sunData: {
          times: {
            now: new Date('2023-06-07T16:15:00Z'),
            nextEvent: { type: 'sunset', time: new Date('2023-06-07T18:30:00Z') }
          }
        },
        moonData: { times: {} }
      } as unknown as THorizonCardData

      const html = await TemplateResultTestHelper.renderElement(new HorizonCardFooter(config, data, i18n))

      expect(html).not.toContain('next_event')
    })

    it('renders the day_length field with its change versus yesterday', async () => {
      const config = { fields: { ...falseFields, day_length: true } } as unknown as IHorizonCardConfig
      const data = {
        sunData: { times: { dayLengthMs: (9 * 60 + 42) * 60000, dayLengthDeltaMs: 2 * 60000 } },
        moonData: { times: {} }
      } as unknown as THorizonCardData

      const html = await TemplateResultTestHelper.renderElement(new HorizonCardFooter(config, data, i18n))

      expect(html).toContain('horizon-card-field-day_length')
      expect(html).toContain('9h 42m (+2m)')
      expect(html).toMatchSnapshot()
    })

    it('renders day_length as - when no data is provided', async () => {
      const config = { fields: { ...falseFields, day_length: true } } as unknown as IHorizonCardConfig
      const data = { sunData: { times: {} }, moonData: { times: {} } } as unknown as THorizonCardData

      const html = await TemplateResultTestHelper.renderElement(new HorizonCardFooter(config, data, i18n))

      expect(html).toContain('day_length')
      expect(html).toContain('-')
      expect(html).toMatchSnapshot()
    })

    it('renders the golden_hour and blue_hour windows, morning and evening', async () => {
      const config = {
        fields: { ...falseFields, golden_hour: true, blue_hour: true }
      } as unknown as IHorizonCardConfig
      const range = (start: string, end: string) => ({ start: new Date(start), end: new Date(end) })
      const data = {
        sunData: {
          times: {
            goldenHourMorning: range('2023-06-07T06:25:00Z', '2023-06-07T07:15:00Z'),
            goldenHourEvening: range('2023-06-07T17:45:00Z', '2023-06-07T18:35:00Z'),
            blueHourMorning: range('2023-06-07T05:30:00Z', '2023-06-07T05:55:00Z')
            // no blueHourEvening: that window does not occur, it is omitted
          }
        },
        moonData: { times: {} }
      } as unknown as THorizonCardData

      const html = await TemplateResultTestHelper.renderElement(new HorizonCardFooter(config, data, i18n))

      // The mocked I18N formats a Date as its epoch ms, so assert structure, not clock times.
      expect(html).toContain('horizon-card-field-golden_hour')
      expect(html).toContain('horizon-card-field-blue_hour')
      expect(html).toContain('·')
      expect(html).toMatchSnapshot()
    })

    it('renders golden_hour as - when the Sun never reaches the band', async () => {
      const config = { fields: { ...falseFields, golden_hour: true } } as unknown as IHorizonCardConfig
      const data = { sunData: { times: {} }, moonData: { times: {} } } as unknown as THorizonCardData

      const html = await TemplateResultTestHelper.renderElement(new HorizonCardFooter(config, data, i18n))

      expect(html).toContain('golden_hour')
      expect(html).toContain('-')
      expect(html).toMatchSnapshot()
    })

    it('renders nothing when no fields are configured', async () => {
      const config = { fields: { ...falseFields } } as IHorizonCardConfig
      const data = emptyData() as unknown as THorizonCardData

      const horizonCardFooter = new HorizonCardFooter(config, data, i18n)

      const html = await TemplateResultTestHelper.renderElement(horizonCardFooter)

      expect(html).toMatchSnapshot()
    })
  })
})
