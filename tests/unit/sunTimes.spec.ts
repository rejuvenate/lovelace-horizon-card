import * as SunCalc from 'suncalc3'

/**
 * Accuracy guard for the sun times the card draws and labels.
 *
 * The expected values are independent. They come from pyephem, which uses full VSOP87 solar
 * coordinates rather than the low order series in suncalc3. The card calls getSunTimes with
 * dateAsIs, so every fixture passes an absolute instant and the assertions never depend on the
 * host time zone.
 *
 * See #86 and #161.
 */
describe('suncalc3 sun times', () => {
  // pyephem itself agrees with the Home Assistant sun integration to about 25 seconds, so a
  // tolerance below a minute keeps the card and the sun integration on the same displayed minute.
  const TOLERANCE_SECONDS = 30

  const fixtures = [
    {
      name: 'Poznan, March equinox',
      latitude: 52.4064,
      longitude: 16.9252,
      instant: '2026-03-20T10:52:17.952Z',
      expected: {
        civilDawn: '2026-03-20T04:21:17Z',
        sunriseStart: '2026-03-20T04:55:12Z',
        solarNoon: '2026-03-20T10:59:44Z',
        sunsetEnd: '2026-03-20T17:05:19Z',
        civilDusk: '2026-03-20T17:39:21Z'
      }
    },
    {
      name: 'Poznan, June solstice',
      latitude: 52.4064,
      longitude: 16.9252,
      instant: '2026-06-21T10:52:17.952Z',
      expected: {
        civilDawn: '2026-06-21T01:39:44Z',
        sunriseStart: '2026-06-21T02:29:43Z',
        solarNoon: '2026-06-21T10:54:06Z',
        sunsetEnd: '2026-06-21T19:18:28Z',
        civilDusk: '2026-06-21T20:08:27Z'
      }
    },
    {
      name: 'Poznan, September',
      latitude: 52.4064,
      longitude: 16.9252,
      instant: '2026-09-10T10:52:17.952Z',
      expected: {
        civilDawn: '2026-09-10T03:43:18Z',
        sunriseStart: '2026-09-10T04:18:06Z',
        solarNoon: '2026-09-10T10:49:18Z',
        sunsetEnd: '2026-09-10T17:19:24Z',
        civilDusk: '2026-09-10T17:54:03Z'
      }
    },
    {
      name: 'Poznan, December solstice',
      latitude: 52.4064,
      longitude: 16.9252,
      instant: '2026-12-21T10:52:17.952Z',
      expected: {
        civilDawn: '2026-12-21T06:18:40Z',
        sunriseStart: '2026-12-21T07:00:10Z',
        solarNoon: '2026-12-21T10:50:20Z',
        sunsetEnd: '2026-12-21T14:40:29Z',
        civilDusk: '2026-12-21T15:21:59Z'
      }
    },
    {
      name: 'Reykjavik, high northern latitude',
      latitude: 64.1466,
      longitude: -21.9426,
      instant: '2026-09-10T13:27:46.224Z',
      expected: {
        civilDawn: '2026-09-10T05:45:59Z',
        sunriseStart: '2026-09-10T06:36:15Z',
        solarNoon: '2026-09-10T13:24:44Z',
        sunsetEnd: '2026-09-10T20:11:23Z',
        civilDusk: '2026-09-10T21:01:15Z'
      }
    },
    {
      name: 'Quito, equator',
      latitude: -0.1807,
      longitude: -78.4678,
      instant: '2026-09-10T17:13:52.272Z',
      expected: {
        civilDawn: '2026-09-10T10:46:51Z',
        sunriseStart: '2026-09-10T11:07:36Z',
        solarNoon: '2026-09-10T17:10:46Z',
        sunsetEnd: '2026-09-10T23:13:57Z',
        civilDusk: '2026-09-10T23:34:41Z'
      }
    },
    {
      name: 'Sydney, southern hemisphere',
      latitude: -33.8688,
      longitude: 151.2093,
      instant: '2026-09-10T01:55:09.768Z',
      expected: {
        civilDawn: '2026-09-09T19:37:05Z',
        sunriseStart: '2026-09-09T20:02:01Z',
        solarNoon: '2026-09-10T01:52:17Z',
        sunsetEnd: '2026-09-10T07:43:03Z',
        civilDusk: '2026-09-10T08:08:01Z'
      }
    }
  ]

  for (const fixture of fixtures) {
    describe(fixture.name, () => {
      const times = SunCalc.getSunTimes(
        new Date(fixture.instant), fixture.latitude, fixture.longitude, 0, false, false, true
      )

      for (const [key, expected] of Object.entries(fixture.expected)) {
        it(`${key} is within ${TOLERANCE_SECONDS} s of the reference`, () => {
          expect.hasAssertions()
          const actual = new Date(times[key].value)
          const drift = Math.abs(actual.getTime() - new Date(expected).getTime()) / 1000
          expect(drift).toBeLessThanOrEqual(TOLERANCE_SECONDS)
        })
      }

      it('marks every event as valid', () => {
        expect.hasAssertions()
        for (const key of Object.keys(fixture.expected)) {
          expect(times[key].valid).toBe(true)
        }
      })
    })
  }

  it('marks an event that never happens as invalid', () => {
    expect.hasAssertions()
    // Longyearbyen during the midnight sun. The sun never reaches the horizon.
    const times = SunCalc.getSunTimes(new Date('2026-06-21T11:00:00Z'), 78.2232, 15.6469, 0, false, false, true)
    expect(times.sunsetEnd.valid).toBe(false)
    expect(times.sunriseStart.valid).toBe(false)
    expect(times.solarNoon.valid).toBe(true)
  })
})
