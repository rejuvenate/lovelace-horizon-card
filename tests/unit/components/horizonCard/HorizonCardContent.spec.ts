import { NumberFormat, TimeFormat } from 'custom-card-helpers'

import { HorizonCardContent } from '../../../../src/components/horizonCard'
import type { IHorizonCardConfig, THorizonCardData } from '../../../../src/types'
import { I18N } from '../../../../src/utils/I18N'
import { TemplateResultTestHelper } from '../../../helpers/TestHelpers'

jest.mock('../../../../src/components/horizonCard/HorizonCardHeader', () => require('../../../mocks/HorizonCardHeader'))
jest.mock('../../../../src/components/horizonCard/HorizonCardGraph', () => require('../../../mocks/HorizonCardGraph'))
jest.mock('../../../../src/components/horizonCard/HorizonCardFooter', () => require('../../../mocks/HorizonCardFooter'))

describe('HorizonCardContent', () => {
  describe('render', () => {
    it('renders the card content', async () => {
      const config: IHorizonCardConfig = {
        type: 'horizon-card',
        language: 'en'
      }

      const i18n = new I18N('en', 'UTC', TimeFormat.language, NumberFormat.language)
      const horizonCardContent = new HorizonCardContent(config, {} as THorizonCardData, i18n)

      const html = await TemplateResultTestHelper.renderElement(horizonCardContent)

      expect(html).toMatchSnapshot()
    })

    it('renders only the graph and footer in compact mode (no sunrise/sunset header)', async () => {
      const config: IHorizonCardConfig = {
        type: 'horizon-card',
        language: 'en',
        compact: true
      }

      const i18n = new I18N('en', 'UTC', TimeFormat.language, NumberFormat.language)
      const horizonCardContent = new HorizonCardContent(config, {} as THorizonCardData, i18n)

      const html = await TemplateResultTestHelper.renderElement(horizonCardContent)

      expect(html).toContain('horizon-card-compact')
      expect(html).toContain('HORIZON CARD GRAPH')
      expect(html).toContain('HORIZON CARD FOOTER')
      expect(html).not.toContain('HORIZON CARD HEADER')
      expect(html).toMatchSnapshot()
    })

    it('still honours the title and graph: false in compact mode', async () => {
      const config: IHorizonCardConfig = {
        type: 'horizon-card',
        language: 'en',
        compact: true,
        graph: false,
        title: 'Sun'
      }

      const i18n = new I18N('en', 'UTC', TimeFormat.language, NumberFormat.language)
      const horizonCardContent = new HorizonCardContent(config, {} as THorizonCardData, i18n)

      const html = await TemplateResultTestHelper.renderElement(horizonCardContent)

      expect(html).toContain('Sun')
      expect(html).not.toContain('HORIZON CARD GRAPH')
      expect(html).toContain('HORIZON CARD FOOTER')
      expect(html).toMatchSnapshot()
    })

    it('does not render the graph when graph is false', async () => {
      const config: IHorizonCardConfig = {
        type: 'horizon-card',
        language: 'en',
        graph: false
      }

      const i18n = new I18N('en', 'UTC', TimeFormat.language, NumberFormat.language)
      const horizonCardContent = new HorizonCardContent(config, {} as THorizonCardData, i18n)

      const html = await TemplateResultTestHelper.renderElement(horizonCardContent)

      expect(html).toMatchSnapshot()
    })
  })
})
