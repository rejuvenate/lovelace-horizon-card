import type { HomeAssistant } from 'custom-card-helpers'
import { round } from 'custom-card-helpers'
import type { CSSResult, TemplateResult } from 'lit'
import { html, LitElement } from 'lit'
import { customElement, state } from 'lit/decorators.js'
import { default as SunCalc } from 'suncalc3'

import cardStyles from '../../cardStyles'
import { Constants } from '../../constants'
import type {
  EHorizonCardErrors,
  IHorizonCardConfig,
  TGraphFrame,
  THorizonCardData,
  THorizonCardFields,
  TMoonData,
  TMoonPosition,
  TSunEvent,
  TSunPosition,
  TSunTimes
} from '../../types'
import { HelperFunctions } from '../../utils/HelperFunctions'
import { I18N } from '../../utils/I18N'
import { HorizonErrorContent } from '../HorizonErrorContent'
import { HorizonCardContent } from './HorizonCardContent'
import { HORIZON_CARD_EDITOR_TAG } from './HorizonCardEditor'

@customElement('horizon-card')
export class HorizonCard extends LitElement {
  static readonly cardType = 'horizon-card'
  static readonly cardName = 'Horizon Card'
  static readonly cardDescription = 'Custom card that display a graph to track the sun position and related events'
  static readonly cardDocumentationURL = 'https://github.com/rejuvenate/lovelace-horizon-card#configuration'

  // Provides the visual editor shown in the Lovelace card editor. Returns the editor custom element
  // (bundled alongside the card); Home Assistant awaits this and wires up setConfig/hass itself.
  static async getConfigElement (): Promise<HTMLElement> {
    return document.createElement(HORIZON_CARD_EDITOR_TAG)
  }

  // The starter config used when the card is added from the picker. Every option has a default, so an
  // empty config renders a valid card.
  static getStubConfig (): Record<string, unknown> {
    return {}
  }

  @state()
  private accessor config!: IHorizonCardConfig

  @state()
  private accessor data!: THorizonCardData

  @state()
  private accessor error: EHorizonCardErrors | undefined

  private lastHass!: HomeAssistant

  private hasCalculated = false

  private refreshTimer?: number

  private lastComputeTimestamp = 0

  private readonly onVisibilityChange = () => {
    if (!this.config) {
      return
    }
    if (document.visibilityState !== 'visible') {
      return
    }
    const p = this.refreshPeriodMs()
    if (p > 0 && Date.now() - this.lastComputeTimestamp >= p) {
      this.hasCalculated = false
      this.requestUpdate()
    }
  }

  constructor () {
    super()
    this.data = Constants.DEFAULT_CARD_DATA
  }

  static get styles (): CSSResult {
    return cardStyles
  }

  set hass (hass: HomeAssistant) {
    this.debug(() => `set hass :: ${hass.locale.language} :: ${hass.locale.time_format}`, 2)
    this.lastHass = hass

    if (!this.config) {
      return
    }
    const p = this.refreshPeriodMs()
    if (p > 0 && Date.now() - this.lastComputeTimestamp >= p) {
      this.hasCalculated = false
      this.requestUpdate()
    }
  }

  /**
   * called by HASS to properly distribute card in lovelace view. It should return height
   * of the card as a number where 1 is equivalent of 50 pixels.
   * @see https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/#api
   */
  public getCardSize (): number {
		let height = 4 // Smallest possible card (only graph) is roughly 200px

    const fieldConfig = this.expandedFieldConfig()

    // Each element of card (title, header, content, footer) adds roughly 50px to the height
    if (this.config.title && this.config.title.length > 0) {
      height += 1
    }

    if (this.config.compact) {
      // Graph plus the next-event countdown row, regardless of the field configuration.
      height += 1
      this.debug(() => `getCardSize() => ${height}`, 2)
      return height
    }

    if (fieldConfig.sunrise || fieldConfig.sunset) {
      height += 1
    }

    if (fieldConfig.dawn || fieldConfig.noon || fieldConfig.dusk) {
      height += 1
    }

    if (fieldConfig.next_event || fieldConfig.day_length) {
      height += 1
    }

    if (fieldConfig.golden_hour) {
      height += 1
    }

    if (fieldConfig.blue_hour) {
      height += 1
    }

    if (fieldConfig.sun_azimuth || fieldConfig.moon_azimuth || fieldConfig.sun_elevation || fieldConfig.moon_elevation) {
      height += 1
    }

    if (fieldConfig.moonrise || fieldConfig.moon_phase || fieldConfig.moonset) {
      height += 1
    }

    this.debug(() => `getCardSize() => ${height}`, 2)

    return height
	}

  /**
   * Called by HASS to size the card in the Sections view grid. We intentionally do NOT
   * report a fixed `rows` value: the grid quantizes height to whole rows (56px cell + 8px
   * gap), so any fixed count rounds up and leaves an empty gap below the card (issue #192).
   * Omitting `rows` lets the card size to its actually-rendered content instead, so it is
   * correct at whatever height the card renders — unlike the removed pixel model, which was
   * calibrated for a single card width. We still declare the 12-column default and allow the
   * card to be narrowed to half width.
   * @see https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/#sizing-in-sections-view
   */
  public getGridOptions (): { columns: number, min_columns: number } {
    return { columns: 12, min_columns: 6 }
  }

  // called by HASS whenever config changes
  public setConfig (config: IHorizonCardConfig): void {
    if (config.language && !HelperFunctions.isValidLanguage(config.language)) {
      throw Error(`${config.language} is not a supported language. Supported languages: ${Object.keys(Constants.LOCALIZATION_LANGUAGES)}`)
    }

    if (config.latitude === undefined && config.longitude !== undefined
      || config.latitude !== undefined && config.longitude == undefined) {
      throw Error('Latitude and longitude must be both set or unset')
    }

    this.config = config
    this.hasCalculated = false

    this.debug('setConfig()', 2)
  }

  public override render (): TemplateResult {
    if (!this.lastHass) {
      this.debug('render() [no hass]', 2)
      return html``
    }

    this.debug('render()', 2)

    const expandedConfig = this.expandedConfig()
    this.classList.toggle('horizon-card-dark', expandedConfig.dark_mode)

    if (this.error) {
      return new HorizonErrorContent(this.error, this.i18n(expandedConfig)).render()
    }

    const moonLightnessReduceSign = expandedConfig.dark_mode ? 1 : -1

    this.style.setProperty('--hc-sun-hue-reduce', `${this.data.sunData.hueReduce}`)
    this.style.setProperty('--hc-sun-saturation-reduce', `${this.data.sunData.saturationReduce}%`)
    this.style.setProperty('--hc-sun-lightness-reduce', `${this.data.sunData.lightnessReduce}%`)

    this.style.setProperty('--hc-moon-saturation-reduce', `${this.data.moonData.saturationReduce}%`)
    this.style.setProperty('--hc-moon-lightness-reduce',
      `${this.data.moonData.lightnessReduce * moonLightnessReduceSign}%`)

    // render components
    return new HorizonCardContent(expandedConfig, this.data, this.i18n(expandedConfig)).render()
  }

  protected override updated (changedProperties: Map<string | number | symbol, unknown>): void {
    super.updated(changedProperties)

    this.debug(() => `updated() - ${JSON.stringify(Array.from(changedProperties.keys()))}`, 2)

    if (!this.config) {
      // This happens only in dev mode, hass will call setConfig() before first update
      return
    }

    if (!this.hasCalculated) {
      this.hasCalculated = true
      this.calculateStatePartial()
    } else if (this.data.partial) {
      this.calculateStateFinal()
      this.scheduleRefresh()
    }
  }

  override connectedCallback () {
    super.connectedCallback()
    // Lit does not re-render on reconnect, so re-arm the calculation loop
    // unconditionally to immediately refresh when the view is shown again.
    this.hasCalculated = false
    this.requestUpdate()
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.debug('connectedCallback()', 2)
  }

  override disconnectedCallback () {
    super.disconnectedCallback()
    window.clearTimeout(this.refreshTimer)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.debug('disconnectedCallback()', 2)
  }

  private scheduleRefresh (): void {
    window.clearTimeout(this.refreshTimer)
    if (this.refreshPeriodMs() > 0) {
      this.refreshTimer = window.setTimeout(() => {
        this.debug('refresh via setTimeout()', 2)
        if (this.hasCalculated) {
          this.calculateStatePartial()
        }
      }, this.refreshPeriodMs())
    }
  }

  private calculateStateFinal () {
    this.debug('calculateStateFinal()')

    const sunInfo = this.computeSunPosition(this.data.sunData.times,
      this.isWinterDarkness(this.data.latitude, this.data.sunData.times.now), this.data.sunPosition.scaleY)

    const graphFrame = this.computeGraphFrame(sunInfo.scaleY, sunInfo.offsetY)

    this.data = { ...this.data, partial: false, sunPosition: sunInfo, graphFrame }
  }

  private calculateStatePartial () {
    this.lastComputeTimestamp = Date.now()

    const now = this.now()
    const latitude = this.latitude()
    const longitude = this.longitude()

    this.debug(() => `calculateStatePartial() :: ${now?.toISOString()} ${this.timeZone()} :: ${latitude}, ${longitude}`)

    const times = this.readSunTimes(now, latitude, longitude, this.elevation())
    const fieldConfig = this.expandedFieldConfig()
    if (fieldConfig.next_event || this.config.compact) {
      times.nextEvent = this.computeNextSunEvent(times, latitude, longitude, this.elevation())
    }
    if (fieldConfig.day_length) {
      const dayLength = this.computeDayLength(times, latitude, longitude, this.elevation())
      times.dayLengthMs = dayLength.todayMs
      times.dayLengthDeltaMs = dayLength.todayMs - dayLength.yesterdayMs
    }

    const sunCalcPosition = SunCalc.getPosition(times.now, latitude, longitude)
    const azimuth = this.roundDegree(sunCalcPosition['azimuthDegrees'])
    const elevation = this.roundDegree(sunCalcPosition['altitudeDegrees'])

    const sunPosition = this.computeSunPosition(times, this.isWinterDarkness(latitude, times.now))

    const moonData = this.computeMoonData(times.now, latitude, longitude)
    const moonPosition = this.computeMoonPosition(moonData, sunPosition.scaleY)

    const hueReduce = HelperFunctions.rangeScale(-10, 10, elevation, 15)
    const saturationReduce = HelperFunctions.rangeScale(-23, 10, elevation, 50)
    const lightnessReduce = HelperFunctions.rangeScale(-10, 10, elevation, 12)

    this.data = {
      partial: true,
      latitude,
      longitude,
      sunPosition,
      sunData: {
        azimuth,
        elevation,
        times,
        hueReduce,
        saturationReduce,
        lightnessReduce
      },
      moonPosition,
      moonData,
      // The frame needs the final offsetY, so it is computed in calculateStateFinal; keep the
      // classic frame here so the partial render is never cropped with a stale offset.
      graphFrame: Constants.DEFAULT_CARD_DATA.graphFrame
    }
  }

  private readSunTimes (now: Date, latitude: number, longitude: number, elevation: number): TSunTimes {
    const nowDayBefore = new Date(now.getTime() - Constants.MS_24_HOURS)
    const sunTimesNow = SunCalc.getSunTimes(this.useLongitudeForComputation()
      ? HelperFunctions.noonAtLongitude(now, longitude)
      : HelperFunctions.noonAtTimeZone(now, this.timeZone()),
      latitude, longitude, elevation, false, false, true)
    const sunTimesDayBefore = SunCalc.getSunTimes(this.useLongitudeForComputation()
      ? HelperFunctions.noonAtLongitude(nowDayBefore, longitude)
      : HelperFunctions.noonAtTimeZone(nowDayBefore, this.timeZone()),
      latitude, longitude, elevation, false, false, true)

    const noonDelta = now.getTime() - sunTimesDayBefore.solarNoon.value.getTime()
    if (noonDelta < Constants.MS_12_HOURS) {
      // We are past local standard midnight but previous solar noon was sooner than 12 hours, use previous day's data
      return this.convertSunCalcTimes(sunTimesDayBefore)
    }

    return this.convertSunCalcTimes(sunTimesNow)
  }

  private convertSunCalcTimes (data): TSunTimes {
    return {
      now: this.now(),
      dawn: this.validOrUndefined(data['civilDawn']),
      dusk: this.validOrUndefined(data['civilDusk']),
      midnight: this.validOrUndefined(data['nadir']),
      noon: this.validOrUndefined(data['solarNoon']),
      sunrise: this.validOrUndefined(data['sunriseStart']),
      sunset: this.validOrUndefined(data['sunsetEnd']),
      goldenHourMorning: this.rangeOrUndefined(data['goldenHourDawnStart'], data['goldenHourDawnEnd']),
      goldenHourEvening: this.rangeOrUndefined(data['goldenHourDuskStart'], data['goldenHourDuskEnd']),
      blueHourMorning: this.rangeOrUndefined(data['blueHourDawnStart'], data['blueHourDawnEnd']),
      blueHourEvening: this.rangeOrUndefined(data['blueHourDuskStart'], data['blueHourDuskEnd'])
    }
  }

  private validOrUndefined (event) {
    return event?.valid ? event.value : undefined
  }

  // A golden/blue hour window, present only when both bounds occur that day.
  private rangeOrUndefined (start, end) {
    const startDate = this.validOrUndefined(start)
    const endDate = this.validOrUndefined(end)
    return startDate && endDate ? { start: startDate, end: endDate } : undefined
  }

  // The next sunrise or sunset after `times.now`. Today's events usually suffice; after sunset
  // (or in polar day/night, where a day may have neither event) the search walks forward one
  // solar day at a time, anchored on solar noon so time zones and DST never shift the day. The
  // window covers a full year, so even at the poles the next event is found; it is only walked
  // that far when the countdown field is enabled and no event is near (each step is one cheap
  // SunCalc call).
  private computeNextSunEvent (times: TSunTimes, latitude: number, longitude: number,
                               elevation: number): TSunEvent | undefined {
    const candidates: TSunEvent[] = []
    if (times.sunrise) {
      candidates.push({ type: 'sunrise', time: times.sunrise })
    }
    if (times.sunset) {
      candidates.push({ type: 'sunset', time: times.sunset })
    }
    const today = HelperFunctions.pickNextSunEvent(times.now, candidates)
    if (today) {
      return today
    }

    for (let dayOffset = 1; dayOffset <= 370; dayOffset++) {
      const anchor = new Date(times.noon.getTime() + dayOffset * Constants.MS_24_HOURS)
      const dayTimes = SunCalc.getSunTimes(anchor, latitude, longitude, elevation, false, false, true)
      const dayCandidates: TSunEvent[] = []
      const sunrise = this.validOrUndefined(dayTimes['sunriseStart'])
      const sunset = this.validOrUndefined(dayTimes['sunsetEnd'])
      if (sunrise) {
        dayCandidates.push({ type: 'sunrise', time: sunrise })
      }
      if (sunset) {
        dayCandidates.push({ type: 'sunset', time: sunset })
      }
      const next = HelperFunctions.pickNextSunEvent(times.now, dayCandidates)
      if (next) {
        return next
      }
    }
    return undefined
  }

  // Daylight length today and yesterday (for the day_length field's "+2m vs yesterday").
  // Yesterday is anchored on today's solar noon minus 24h, matching computeNextSunEvent.
  private computeDayLength (times: TSunTimes, latitude: number, longitude: number,
                            elevation: number): { todayMs: number, yesterdayMs: number } {
    const todayMs = this.dayLengthMs(times.sunrise, times.sunset, times.noon, latitude, longitude)
    const yesterdayNoon = new Date(times.noon.getTime() - Constants.MS_24_HOURS)
    const yesterday = SunCalc.getSunTimes(yesterdayNoon, latitude, longitude, elevation, false, false, true)
    const yesterdayMs = this.dayLengthMs(
      this.validOrUndefined(yesterday['sunriseStart']),
      this.validOrUndefined(yesterday['sunsetEnd']),
      yesterdayNoon, latitude, longitude)
    return { todayMs, yesterdayMs }
  }

  // Sunset minus sunrise when both occur. In polar day/night (or on the transition days, when
  // only one of them occurs) there is no such pair, so the lit part of the solar day is sampled
  // instead: the Sun counts as up while its altitude is above the sunrise/sunset threshold
  // (-0.833°, the angle SunCalc uses for sunriseStart/sunsetEnd). Five-minute samples keep the
  // result within a few minutes of the true value on those rare days, and give exactly 24h/0h
  // in deep polar day/night.
  private dayLengthMs (sunrise: Date | undefined, sunset: Date | undefined, noon: Date,
                       latitude: number, longitude: number): number {
    if (sunrise && sunset) {
      return sunset.getTime() - sunrise.getTime()
    }
    const stepMs = 5 * 60 * 1000
    let litMs = 0
    for (let offsetMs = -Constants.MS_12_HOURS; offsetMs < Constants.MS_12_HOURS; offsetMs += stepMs) {
      const altitude = SunCalc.getPosition(new Date(noon.getTime() + offsetMs), latitude, longitude).altitudeDegrees
      if (altitude > -0.833) {
        litMs += stepMs
      }
    }
    return litMs
  }

  private findPointOnCurve (time: Date, noon: Date, useUnscaledPath?: boolean | false) {
    const sunPath = this.shadowRoot?.querySelector('#sun-path' + (useUnscaledPath ? '-unscaled' : '')) as SVGPathElement
    const delta = noon.getTime() - time.getTime()
    const len = sunPath.getTotalLength()
    const position = len / 2 - len * (delta / Constants.MS_24_HOURS)
    return sunPath.getPointAtLength(position)
  }

  private isWinterDarkness (latitude: number, now: Date) {
    const month = now.getMonth() // months are zero-based, UTC or local TZ doesn't matter here
    const northernWinter = month < 2 || month > 8
    // winter darkness when winter in the northern hemisphere and north of the equator
    //   or
    // winter darkness when summer in the northern hemisphere and south of the equator
    return northernWinter && latitude > 0 || !northernWinter && latitude < 0
  }

  private computeScale (sunrise: Date | undefined, noon: Date, canBeWinterDarkness: boolean) {
    const sunrisePoint = this.findPointOnCurve(this.sunriseForComputation(sunrise, noon, canBeWinterDarkness),
      noon, true)
    // Sun path curve top is at 20
    const horizonPosInCurve = sunrisePoint.y - 20
    // Sun path curve midpoint, from 20 (top) to 146 (bottom), halved
    const curveHalfSpan = 63

    const diff = Math.abs(horizonPosInCurve - curveHalfSpan)
    const scaleY = curveHalfSpan / (diff + curveHalfSpan)

    this.debug(() => `scale factor ${scaleY}`)
    return scaleY
  }

  private sunriseForComputation (sunrise: Date | undefined, noon: Date, canBeWinterDarkness: boolean) {
    return sunrise ?? (canBeWinterDarkness ? noon : new Date(noon.getTime() - Constants.MS_12_HOURS))
  }

  private computeSunPosition (times: TSunTimes, canBeWinterDarkness: boolean,
                              previousScaleY?: number | undefined): TSunPosition {
    if (this.config?.graph === false) {
      // The graph is not rendered, so its geometry is never drawn and the #sun-path
      // SVG element does not exist. Skip the path-based position calculation, which
      // would otherwise read getTotalLength() off a null element.
      return Constants.DEFAULT_CARD_DATA.sunPosition
    }

    // Sun position along the curve
    const sunPosition = this.findPointOnCurve(times.now, times.noon)

    let sunsetX = -10
    let sunriseX = -10

    const sunriseForComputation = this.sunriseForComputation(times.sunrise, times.noon, canBeWinterDarkness)
    const sunrisePosition = this.findPointOnCurve(sunriseForComputation, times.noon)

    if (times.sunrise !== undefined && times.sunset !== undefined) {
      // Sunset and sunrise both occur and will be drawn as vertical bars
      sunriseX = sunrisePosition.x
      const sunsetPosition = this.findPointOnCurve(times.sunset, times.noon)
      sunsetX = sunsetPosition.x
    }

    const horizonY = sunrisePosition.y

    let offsetY
    let scaleY
    if (previousScaleY === undefined) {
      // First (partial) run: computes the scale factor
      offsetY = 0
      scaleY = this.computeScale(times.sunrise, times.noon, canBeWinterDarkness)
    } else {
      // Second (final) run: uses the scaled curve (from the partial run) to offset the horizon
      offsetY = Constants.HORIZON_Y - horizonY
      this.debug(() => `scaled horizonY = ${horizonY}, offset ${offsetY}`)
      scaleY = previousScaleY
    }

    return {
      scaleY,
      offsetY,
      horizonY,
      sunsetX,
      sunriseX,
      x: sunPosition.x,
      y: sunPosition.y
    }
  }

  private computeMoonData (now: Date, lat: number, lon: number): TMoonData {
    const moonRawData = SunCalc.getMoonData(now, lat, lon)

    const azimuth = this.roundDegree(moonRawData.azimuthDegrees)
    const elevation = this.roundDegree(moonRawData.altitudeDegrees)

    const moonRawTimes = SunCalc.getMoonTimes(this.useLongitudeForComputation()
      ? HelperFunctions.midnightAtLongitude(now, lon)
      : HelperFunctions.midnightAtTimeZone(now, this.timeZone()),
      lat, lon, false, true)

    const moonPhase = Constants.MOON_PHASES[moonRawData.illumination.phase.id]

    const clampedLat = HelperFunctions.clamp(-66, 66, lat)
    const phaseRotation = this.config.moon_phase_rotation ?? 90 * clampedLat/66 - 90

    const saturationReduce = HelperFunctions.rangeScale(-33, 10, elevation, 60)
    const lightnessReduce = HelperFunctions.rangeScale(-10, 0, elevation, 15)

    return {
      azimuth,
      elevation,
      fraction: moonRawData.illumination.fraction,
      phase: moonPhase,
      phaseRotation,
      zenithAngle: -moonRawData.zenithAngle * 180/Math.PI,
      parallacticAngle: moonRawData.parallacticAngleDegrees,
      times: {
        now,
        moonrise: isNaN(moonRawTimes.rise) ? undefined : moonRawTimes.rise,
        moonset: isNaN(moonRawTimes.set) ? undefined : moonRawTimes.set
      },
      saturationReduce,
      lightnessReduce
    }
  }

  private computeMoonPosition (moonData: TMoonData, scaleY = 1): TMoonPosition {
    // East to West goes left to right (or right to left, if southern-flipped!), like the Sun.
    // The canvas is 550 units wide, minus 5 units (padding)
    // and minus Constants.MOON_RADIUS on either side to keep the moon inside.
    // Left is 0 degrees, 180 degrees is in the middle.
    // The southern flip is the same geometric mirror (about the 550-wide viewBox) the Sun uses.
    const availableSpanX = 550 - 2 * (Constants.MOON_RADIUS + 5)
    const x0 = 5 + Constants.MOON_RADIUS + availableSpanX * moonData.azimuth/360
    const x = this.southernFlip() ? 550 - x0 : x0

    return {
      x,
      y: this.moonElevationToY(moonData.elevation, scaleY)
    }
  }

  // The Moon's elevation mapped to a screen y. Scaled logarithmically so lower elevations appear
  // higher/lower from the drawn horizon, and compressed by the sun curve's scaleY so it stays
  // inside the frame in deep winter. Shared by the Moon disc and the daily-extremes frame calc.
  private moonElevationToY (elevation: number, scaleY: number): number {
    const yLimit = Constants.HORIZON_Y - Constants.MOON_RADIUS
    const calcElevation = Math.abs(elevation) / 2 + 1
    const maxLog = 90 / 2 + 1
    const offset = yLimit * Math.log(calcElevation) / Math.log(maxLog) * Math.sign(elevation) * scaleY
    return Constants.HORIZON_Y - offset
  }

  // Samples the Moon's altitude across the local day to find its lowest and highest points. This
  // is a self-contained calculation (no drawn moon path) used only to size the graph frame so the
  // Moon disc always stays fully visible.
  private computeMoonElevationExtremes (now: Date, lat: number, lon: number): { min: number, max: number } {
    const dayStart = this.useLongitudeForComputation()
      ? HelperFunctions.midnightAtLongitude(now, lon)
      : HelperFunctions.midnightAtTimeZone(now, this.timeZone())
    const step = Constants.MS_24_HOURS / Constants.MOON_EXTREME_SAMPLES

    let min = Infinity
    let max = -Infinity
    // 48 samples over [midnight, midnight + 24h); the +24h point is the next day's midnight, a
    // near-duplicate of the first, so it is left out.
    for (let i = 0; i < Constants.MOON_EXTREME_SAMPLES; i++) {
      const altitude = SunCalc.getMoonPosition(new Date(dayStart.getTime() + i * step), lat, lon).altitudeDegrees
      min = Math.min(min, altitude)
      max = Math.max(max, altitude)
    }
    return { min, max }
  }

  // Vertical crop of the graph so the daily extremes of the Sun and Moon (outer edge incl. radius)
  // touch the frame edges. Pure: given what is shown and the geometry it returns the viewBox top
  // and height (width is always 550, the horizon stays at HORIZON_Y). `above`/`below` are optional
  // fixed distances from the horizon (from CSS) that override the fitted extent on that side.
  private graphFrameFor (sunShown: boolean, moonShown: boolean, scaleY: number, offsetY: number,
                         moonElevMin: number, moonElevMax: number,
                         above: number | undefined, below: number | undefined): TGraphFrame {
    const pad = Constants.GRAPH_EDGE_PADDING
    let top = Infinity
    let bottom = -Infinity

    if (sunShown) {
      // Top: show the noon disc in full (as the classic frame did), with a little breathing room.
      top = Math.min(top, Constants.SUN_CURVE_TOP * scaleY + offsetY - Constants.SUN_RADIUS - pad)
      // Bottom: only to the sun curve base, with no disc reserve. Below the horizon the night
      // shading is clipped by the sun path and can only reach that base, so reserving the radius
      // here would leave an unshaded strip. The midnight disc simply clips at the edge, exactly as
      // the fixed 0 0 550 150 frame always did.
      bottom = Math.max(bottom, Constants.SUN_CURVE_BOTTOM * scaleY + offsetY)
    }
    if (moonShown) {
      // The Moon is a disc (not a shaded area), so it must stay fully visible top and bottom.
      top = Math.min(top, this.moonElevationToY(moonElevMax, scaleY) - Constants.MOON_RADIUS - pad)
      bottom = Math.max(bottom, this.moonElevationToY(moonElevMin, scaleY) + Constants.MOON_RADIUS + pad)
    }

    if (!Number.isFinite(top) || !Number.isFinite(bottom)) {
      // Nothing to fit (neither Sun nor Moon shown): keep the classic frame.
      top = 0
      bottom = Constants.GRAPH_CLASSIC_HEIGHT
    }

    // Fixed CSS overrides win, measured from the horizon.
    if (above !== undefined) {
      top = Constants.HORIZON_Y - above
    }
    if (below !== undefined) {
      bottom = Constants.HORIZON_Y + below
    }

    // A misconfigured override can invert the bounds; keep a positive height so the SVG stays valid.
    return { top, height: Math.max(1, bottom - top) }
  }

  // Reads the fixed graph-crop overrides (viewBox units above/below the horizon) from CSS. Read
  // from the graph element, not the host, so an override set on `ha-card` via a theme or
  // card-mod/Uix resolves the same way the graph's colour variables do. Both are `auto` (undefined)
  // before the graph is rendered.
  private cropOverrides (): { above: number | undefined, below: number | undefined } {
    const graph = this.shadowRoot?.querySelector('.horizon-card-graph')
    if (!(graph instanceof Element)) {
      return { above: undefined, below: undefined }
    }
    const style = getComputedStyle(graph)
    return {
      above: HorizonCard.parseCropValue(style.getPropertyValue('--hc-graph-above-horizon')),
      below: HorizonCard.parseCropValue(style.getPropertyValue('--hc-graph-below-horizon'))
    }
  }

  // Parses a graph-crop CSS value into viewBox units, or undefined for `auto`, an empty value, or
  // anything unparseable (so the fitted extent is used instead).
  private static parseCropValue (raw: string): number | undefined {
    const trimmed = raw.trim()
    if (trimmed === '' || trimmed === 'auto') {
      return undefined
    }
    const value = parseFloat(trimmed)
    return Number.isFinite(value) ? value : undefined
  }

  private computeGraphFrame (scaleY: number, offsetY: number): TGraphFrame {
    // Match the config the graph actually renders from (defaults applied), so the reserved space
    // and the drawn bodies never disagree.
    if ((this.config?.graph ?? Constants.DEFAULT_CONFIG.graph) === false) {
      return Constants.DEFAULT_CARD_DATA.graphFrame
    }
    const sunShown = (this.config?.sun ?? Constants.DEFAULT_CONFIG.sun) !== false
    const moonShown = (this.config?.moon ?? Constants.DEFAULT_CONFIG.moon) !== false

    let min = 0
    let max = 0
    if (moonShown) {
      const extremes = this.computeMoonElevationExtremes(this.data.sunData.times.now,
        this.data.latitude, this.data.longitude)
      // Fold in the drawn (now) elevation so the disc is guaranteed inside the frame even if it
      // sits between two samples near a culmination.
      min = Math.min(extremes.min, this.data.moonData.elevation)
      max = Math.max(extremes.max, this.data.moonData.elevation)
    }

    const overrides = this.cropOverrides()
    return this.graphFrameFor(sunShown, moonShown, scaleY, offsetY, min, max, overrides.above, overrides.below)
  }

  private latitude (): number {
    return this.config.latitude ?? this.lastHass.config.latitude
  }

  private longitude (): number {
    return this.config.longitude ?? this.lastHass.config.longitude
  }

  private elevation (): number {
    // suncalc3 computes the horizon dip as -2.076 * sqrt(elevation) / 60, which is NaN for a
    // negative elevation. Clamp to sea level so below-sea-level locations (e.g. the Netherlands)
    // still get valid sun times instead of a blank card. See #101.
    return Math.max(0, this.config.elevation ?? this.lastHass.config.elevation)
  }

  private southernFlip (): boolean {
    return this.config.southern_flip ?? this.latitude() < 0
  }

  private timeZone (): string {
    return this.config.time_zone ?? this.lastHass.config.time_zone
  }

  // Two independent axes: longitude drives the computation reference, time_zone drives display.
  // Anchor the computation day to the location's solar day only when the user set an explicit
  // longitude without a time_zone. Reads raw config (not the accessors, which always fall back
  // to HA values) so every other setup stays byte-identical to before.
  private useLongitudeForComputation (): boolean {
    return this.config.longitude !== undefined && this.config.time_zone === undefined
  }

  private now (): Date {
    return this.config.now !== undefined ? new Date(this.config.now) : new Date()
  }

  private refreshPeriodMs (): number {
    return (this.config?.refresh_period ?? Constants.DEFAULT_REFRESH_PERIOD) * 1000
  }

  private debugLevel (): number {
    return this.config?.debug_level ?? 0
  }

  private expandedFieldConfig (): THorizonCardFields {
    if (this.config.fields === false) {
      // `fields: false` hides every field at once.
      return {
        sunrise: false, sunset: false, dawn: false, noon: false, dusk: false, next_event: false, day_length: false, golden_hour: false, blue_hour: false,
        azimuth: false, sun_azimuth: false, moon_azimuth: false,
        elevation: false, sun_elevation: false, moon_elevation: false,
        moonrise: false, moonset: false, moon_phase: false
      }
    }

    const fieldConfig = {
      ...Constants.DEFAULT_CONFIG.fields,
      ...this.config.fields
    }

    // Elevation and azimuth have a shared property and a per sun/moon dedicated property too
    fieldConfig.sun_elevation = fieldConfig.sun_elevation ?? fieldConfig.elevation
    fieldConfig.moon_elevation = fieldConfig.moon_elevation ?? fieldConfig.elevation
    fieldConfig.sun_azimuth = fieldConfig.sun_azimuth ?? fieldConfig.azimuth
    fieldConfig.moon_azimuth = fieldConfig.moon_azimuth ?? fieldConfig.azimuth

    return fieldConfig
  }

  private expandedConfig (): IHorizonCardConfig & { fields: THorizonCardFields } {
    const config = {
      ...Constants.DEFAULT_CONFIG,
      ...this.config,
      fields: this.expandedFieldConfig()
    }

    // Default values for these come from Home Assistant
    config.language = this.config.language ?? this.lastHass.locale.language
    config.time_format = this.config.time_format ?? this.lastHass.locale.time_format
    config.number_format = this.config.number_format ?? this.lastHass.locale.number_format
    config.dark_mode = this.config.dark_mode ?? (this.lastHass.themes as unknown as { darkMode: boolean })?.darkMode
    config.latitude = this.latitude()
    config.longitude = this.longitude()
    config.elevation = this.elevation()
    config.southern_flip = this.southernFlip() // default is via latitude
    config.time_zone = this.timeZone()

    // The default value is the current time
    config.now = this.now()

    return config
  }

  private i18n (config: IHorizonCardConfig) {
    let display_time_zone

    // An explicit card `time_zone` always wins, for both computation and display.
    if (this.config.time_zone !== undefined) {
      display_time_zone = this.config.time_zone
    } else if (this.lastHass.locale['time_zone'] === 'local') {
      // Since 2023.7, HA can show times in the local (for the browser) TZ or the server TZ.
      display_time_zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    } else {
      // 'server' or missing value (older HA version)
      display_time_zone = config.time_zone
    }

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return new I18N(config.language!, display_time_zone, config.time_format!, config.number_format!)
  }

  private roundDegree (value: number) {
    return round(value, 1)
  }

  private debug (message, level = 1) {
    if (this.debugLevel() >= level) {
      if (typeof message === 'function') {
        message = message()
      }
      // eslint-disable-next-line no-console
      console.debug(`custom:${HorizonCard.cardType} :: ${message}`)
    }
  }
}

window.customCards = window.customCards || []
window.customCards.push({
  type: HorizonCard.cardType,
  name: HorizonCard.cardName,
  preview: true,
  description: HorizonCard.cardDescription,
  documentationURL: HorizonCard.cardDocumentationURL
})
