import type { TemplateResult } from 'lit'
import { html, nothing } from 'lit'

import type {
  IHorizonCardConfig,
  THorizonCardData,
  THorizonCardFields,
  TMoonTimes,
  TSunTimes,
  TTimeRange
} from '../../types'
import { EHorizonCardI18NKeys } from '../../types'
import { HelperFunctions } from '../../utils/HelperFunctions'
import type { I18N } from '../../utils/I18N'

export class HorizonCardFooter {
  private readonly data: THorizonCardData
  private readonly i18n: I18N
  private readonly sunTimes: TSunTimes
  private readonly moonTimes: TMoonTimes
  private readonly fields: THorizonCardFields
  private readonly azimuths
  private readonly azimuthExtraClasses: string[]
  private readonly elevations
  private readonly elevationExtraClasses: string[]
  private readonly southern_flip: boolean

  constructor (config: IHorizonCardConfig, data: THorizonCardData, i18n: I18N) {
    this.data = data

    this.i18n = i18n
    this.sunTimes = data.sunData.times
    this.moonTimes = data.moonData.times
    this.fields = config.fields as THorizonCardFields

    this.azimuths = []
    if (this.fields.sun_azimuth) {
      this.azimuths.push(this.data.sunData.azimuth)
    }
    if (this.fields.moon_azimuth) {
      this.azimuths.push(this.data.moonData.azimuth)
    }
    if (this.fields.sun_azimuth && this.fields.moon_azimuth) {
      this.azimuthExtraClasses = ['horizon-card-sun-value', 'horizon-card-moon-value']
    } else {
      this.azimuthExtraClasses = []
    }

    this.elevations = []
    if (this.fields.sun_elevation) {
      this.elevations.push(this.data.sunData.elevation)
    }
    if (this.fields.moon_elevation) {
      this.elevations.push(this.data.moonData.elevation)
    }
    if (this.fields.sun_elevation && this.fields.moon_elevation) {
      this.elevationExtraClasses = ['horizon-card-sun-value', 'horizon-card-moon-value']
    } else {
      this.elevationExtraClasses = []
    }

    this.southern_flip = config.southern_flip!
  }

  public render (): TemplateResult | typeof nothing {
    const dawn = this.fields.dawn
      ? HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.Dawn, this.sunTimes.dawn)
      : nothing
    const dusk = this.fields.dusk
      ? HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.Dusk, this.sunTimes.dusk)
      : nothing
    const sunLeft = this.southern_flip ? dusk : dawn
    const sunRight = this.southern_flip ? dawn : dusk

    const moonrise = this.fields.moonrise
      ? HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.Moonrise, this.moonTimes.moonrise)
      : nothing
    const moonset = this.fields.moonset
      ? HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.Moonset, this.moonTimes.moonset)
      : nothing
    const moonLeft = this.southern_flip ? moonset : moonrise
    const moonRight = this.southern_flip ? moonrise : moonset

    const sunRow = this.renderRow(
      sunLeft,
      this.fields.noon
        ? HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.Noon, this.sunTimes.noon)
        : nothing,
      sunRight
    )
    const summaryRow = this.renderRow(
      this.fields.next_event ? this.renderNextEvent() : nothing,
      this.fields.day_length ? this.renderDayLength() : nothing
    )
    const goldenHourRow = this.renderRow(
      this.fields.golden_hour
        ? this.renderHourField(EHorizonCardI18NKeys.GoldenHour,
          this.sunTimes.goldenHourMorning, this.sunTimes.goldenHourEvening)
        : nothing
    )
    const blueHourRow = this.renderRow(
      this.fields.blue_hour
        ? this.renderHourField(EHorizonCardI18NKeys.BlueHour,
          this.sunTimes.blueHourMorning, this.sunTimes.blueHourEvening)
        : nothing
    )
    const azimuthElevationRow = this.renderRow(
      this.fields.sun_azimuth || this.fields.moon_azimuth
        ? HelperFunctions.renderFieldElements(this.i18n, EHorizonCardI18NKeys.Azimuth, this.azimuths,
          this.azimuthExtraClasses)
        : nothing,
      this.fields.sun_elevation || this.fields.moon_elevation
        ? HelperFunctions.renderFieldElements(this.i18n, EHorizonCardI18NKeys.Elevation, this.elevations,
          this.elevationExtraClasses)
        : nothing
    )
    const moonRow = this.renderRow(
      moonLeft,
      this.fields.moon_phase
        ? HelperFunctions.renderMoonElement(this.i18n, this.data.moonData.phase, this.data.moonData.phaseRotation)
        : nothing,
      moonRight
    )

    if (sunRow === nothing && summaryRow === nothing && goldenHourRow === nothing && blueHourRow === nothing
      && azimuthElevationRow === nothing && moonRow === nothing) {
      return nothing
    }

    return html`
      <div class="horizon-card-footer">
        ${sunRow}
        ${summaryRow}
        ${goldenHourRow}
        ${blueHourRow}
        ${azimuthElevationRow}
        ${moonRow}
      </div>
    `
  }

  // "Sunrise in / 2h 15m" (label names the event, value is the countdown). With no event in
  // reach (deep polar day/night) the label falls back to "Next event" and the value to '-',
  // like every other field without data.
  private renderNextEvent (): TemplateResult {
    const nextEvent = this.sunTimes.nextEvent
    const now = this.sunTimes.now
    if (!nextEvent || !now) {
      return HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.NextEvent, undefined)
    }
    const labelKey = nextEvent.type === 'sunrise'
      ? EHorizonCardI18NKeys.SunriseIn
      : EHorizonCardI18NKeys.SunsetIn
    const countdown = HelperFunctions.formatCountdownDuration(nextEvent.time.getTime() - now.getTime())
    return HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.NextEvent, countdown, labelKey)
  }

  // "Day length / 9h 42m (+2m)": daylight today and its change versus yesterday.
  private renderDayLength (): TemplateResult {
    const { dayLengthMs, dayLengthDeltaMs } = this.sunTimes
    if (dayLengthMs === undefined) {
      return HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.DayLength, undefined)
    }
    const delta = dayLengthDeltaMs === undefined
      ? ''
      : ` (${HelperFunctions.formatDayLengthDelta(dayLengthDeltaMs)})`
    return HelperFunctions.renderFieldElement(this.i18n, EHorizonCardI18NKeys.DayLength,
      `${HelperFunctions.formatDuration(dayLengthMs)}${delta}`)
  }

  // "Golden hour / 06:25–07:15 · 17:45–18:35": the morning and evening windows, chronological
  // in both hemispheres (sunrise is in the morning everywhere). A window the Sun never reaches
  // that day is omitted; with neither window the value is '-', like other fields without data.
  private renderHourField (key: EHorizonCardI18NKeys, morning?: TTimeRange,
                           evening?: TTimeRange): TemplateResult {
    const ranges = [morning, evening]
      .filter((range): range is TTimeRange => range !== undefined)
      .map((range) => HelperFunctions.formatTimeRange(this.i18n, range))
    return HelperFunctions.renderFieldElement(this.i18n, key,
      ranges.length > 0 ? ranges.join(' · ') : undefined)
  }

  private renderRow (...args: (typeof nothing | TemplateResult)[]) {
    const nonEmpty = args.filter((tr) => tr !== nothing)
    return nonEmpty.length > 0
      ? html`
        <div class="horizon-card-field-row">
          ${nonEmpty}
        </div>`
      : nothing
  }
}
