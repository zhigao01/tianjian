import { describe, expect, it } from 'vitest'
import {
  agreementLevel,
  currentTakeaway,
  dailyTakeaway,
  describeDay,
  describeWindow,
  hourlyHighlight,
  modelAgreementPhrase,
  precipPhrase,
  stretchOutlook,
  temperatureShiftPhrase,
  weekendCoolingPhrase,
} from '../src/core/humanize'

const NOW = new Date('2026-12-18T10:00:00Z')

describe('humanize', () => {
  it('turns a 70% chance into an umbrella sentence', () => {
    expect(precipPhrase(70, '今天晚上')).toBe('今天晚上有较大可能下雨（约 70%），出门建议带伞')
  })

  it('does not leave a bare percentage for light chances', () => {
    expect(precipPhrase(8, '明天上午')).toBe('明天上午基本没什么雨')
    expect(precipPhrase(null, '后天')).toBe('后天降水趋势还不明确')
  })

  it('names a dry stretch and model agreement', () => {
    expect(stretchOutlook(3)).toBe('未来三天晴天把握较大')
    expect(stretchOutlook(2)).toBeNull()
    expect(modelAgreementPhrase(4, 5, '降温', { includesDomestic: true, includesForeign: true })).toBe('4/5 个国外/国内模型一致看降温')
    expect(weekendCoolingPhrase()).toBe('周末降温概率较高')
  })

  it('describes temperature shifts', () => {
    expect(temperatureShiftPhrase(8, 1, '周末')).toBe('周末降温比较明显，大约低 7℃')
    expect(temperatureShiftPhrase(5, 4, '明天')).toBe('明天气温变化不大')
  })

  it('maps clocks in China to 上午 下午 晚上', () => {
    expect(describeWindow('2026-12-18T02:00:00Z', NOW)).toBe('今天上午')
    expect(describeWindow('2026-12-18T06:00:00Z', NOW)).toBe('今天下午')
    expect(describeWindow('2026-12-18T12:00:00Z', NOW)).toBe('今天晚上')
    expect(describeWindow('2026-12-19T02:00:00Z', NOW)).toBe('明天上午')
    expect(describeDay('2026-12-20', NOW)).toBe('周末')
  })

  it('puts the umbrella line on the current panel when rain is likely', () => {
    const text = currentTakeaway({
      now: NOW,
      hourly: [
        { time: '2026-12-18T10:30:00Z', temperature: -4, precipProbability: 10 },
        { time: '2026-12-18T12:00:00Z', temperature: -5, precipProbability: 70 },
      ],
    })
    expect(text).toBe('今天晚上有较大可能下雨（约 70%），出门建议带伞')
  })

  it('prefers a sunny sentence when the next days are dry', () => {
    expect(
      currentTakeaway({
        now: NOW,
        dryDays: 3,
        hourly: [{ time: '2026-12-18T12:00:00Z', temperature: 2, precipProbability: 0 }],
      }),
    ).toBe('未来三天晴天把握较大')
  })

  it('highlights the wettest upcoming hour', () => {
    expect(
      hourlyHighlight(
        [
          { time: '2026-12-18T10:00:00Z', temperature: 1, precipProbability: 10 },
          { time: '2026-12-18T14:00:00Z', temperature: 0, precipProbability: 40 },
        ],
        NOW,
      ),
    ).toBe('今天晚上有可能下雨（约 40%），可以备一把伞')
  })

  it('writes a weekend cooling line on the daily row', () => {
    expect(
      dailyTakeaway({
        date: '2026-12-20',
        now: NOW,
        precipProbability: 10,
        tempMin: -2,
        tempMax: 3,
        previousMin: 4,
        weatherCode: 3,
        weekendCooling: true,
      }),
    ).toBe('周末降温概率较高')
  })

  it('grades model spread', () => {
    expect(agreementLevel(1.7)).toBe('高一致')
    expect(agreementLevel(3)).toBe('基本一致')
    expect(agreementLevel(6)).toBe('分歧较大')
  })
})
