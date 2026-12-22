import type { TemplateResult } from 'lit'
import { html, nothing } from 'lit'

import type { IHorizonCardConfig, THorizonCardData } from '../../types'
import type { I18N } from '../../utils/I18N'
import { HorizonCardFooter } from './HorizonCardFooter'
import { HorizonCardGraph } from './HorizonCardGraph'
import { HorizonCardHeader } from './HorizonCardHeader'

export class HorizonCardContent {
  private config: IHorizonCardConfig
  private data: THorizonCardData
  private i18n: I18N

  constructor (config: IHorizonCardConfig, data: THorizonCardData, i18n: I18N) {
    this.config = config
    this.data = data
    this.i18n = i18n
  }

  render (): TemplateResult {
    const compact = this.config.compact === true
    return html`
      <ha-card>
        ${ this.renderCardHeader() }
        <div class="${compact ? 'horizon-card card-content horizon-card-compact' : 'horizon-card card-content'}">
          ${ compact ? nothing : this.renderHeader() }
          ${ this.config.graph !== false ? this.renderGraph() : nothing }
          ${ this.renderFooter() }
        </div>
      </ha-card>
    `
  }

  private renderCardHeader (): TemplateResult | typeof nothing {
    if (this.config.title === undefined) {
      return nothing
    }
    const icon = this.config.icon
      ? html`<ha-icon class="icon" icon="${this.config.icon}"></ha-icon>`
      : nothing
    return html`
      <h1 class="card-header">
        <div class="name">${ icon }${ this.config.title }</div>
      </h1>
    `
  }

  private renderHeader (): TemplateResult | typeof nothing {
    return new HorizonCardHeader(this.config, this.data, this.i18n).render()
  }

  private renderGraph (): TemplateResult {
    return new HorizonCardGraph(this.config, this.data).render()
  }

  private renderFooter (): TemplateResult | typeof nothing {
    if (this.config.compact === true) {
      // Compact mode is the graph plus the next-event countdown, whatever the fields say:
      // the countdown shows even with `fields: false` or `next_event: false`, and every
      // other field is hidden. The title (card header) and `graph: false` are still honoured.
      const compactConfig = { ...this.config, fields: { next_event: true } }
      return new HorizonCardFooter(compactConfig, this.data, this.i18n).render()
    }
    return new HorizonCardFooter(this.config, this.data, this.i18n).render()
  }
}
