import { describe, expect, it } from 'vitest'
import { CHART_MODELS } from '../src/core/modelEnsemble'
import { analyzeLocal, analyzeNational, type LocalEnsembleHour, type LocalHourInput, type NationalCityInput } from '../src/core/aiWeatherAnalysis'
import { llmConfigured, llmEndpoint, llmMessageText } from '../src/core/llmAnalysis'
import type { RegionId } from '../src/core/regionalAnalysis'

const zone = 'Asia/Shanghai'
const now = new Date('2026-12-18T02:00:00Z')

function hour(iso: string, temperature: number, precipitation = 0, precipProbability: number | null = 0): LocalHourInput {
  return { time: iso, temperature, precipitation, precipProbability, cloudCover: 40, windSpeed: 10 }
}

function ensemble(spread: number, metOffset = 0): LocalEnsembleHour[] {
  return Array.from({ length: 8 }, (_, index) => {
    const byModel: Record<string, number | null> = {}
    CHART_MODELS.forEach((model, modelIndex) => {
      byModel[model.id] = modelIndex === 0 ? 5 : 5 + (modelIndex === 1 ? spread : 0)
    })
    const values = Object.values(byModel).filter((value): value is number => value != null)
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    return {
      time: new Date(now.getTime() + index * 3600_000).toISOString(),
      byModel,
      met: mean + metOffset,
      mean,
      spread: Math.max(...values) - Math.min(...values),
    }
  })
}

const baseCurrent = {
  temperature: 6,
  apparentTemperature: 3,
  windSpeed: 12,
  humidity: 55,
  cloudCover: 30,
  precipitation: 0,
  weatherText: '多云',
  aqi: 42,
}

describe('local AI analysis', () => {
  it('names the rain window and keeps high confidence when models agree', () => {
    const hours = [
      hour('2026-12-18T02:00:00Z', 6),
      hour('2026-12-18T06:00:00Z', 8, 4.2, 80),
      hour('2026-12-18T07:00:00Z', 7, 1, 60),
      hour('2026-12-18T08:00:00Z', 6, 0, 10),
    ]
    const briefing = analyzeLocal({
      placeName: '台基厂社区',
      timeZone: zone,
      now,
      current: baseCurrent,
      hours,
      ensemble: ensemble(1),
      regionSummary: '华北地区未来几天以晴到多云为主。',
    })
    expect(briefing.confidence).toBe('高')
    expect(briefing.headline).toContain('14时')
    expect(briefing.blocks.find((block) => block.title === '今日演变与关键节点')?.body).toContain('14时')
    expect(briefing.blocks.find((block) => block.title === '多模型与云图/雷达研判')?.body).toContain('华北')
    expect(briefing.blocks.find((block) => block.title === '生活与出行建议')?.body).toContain('带伞')
    expect(briefing.tags).toEqual(['5模型集成', '云图/云量', '降水雷达', '区域形势'])
  })

  it('drops confidence when the five models diverge and MET disagrees', () => {
    const briefing = analyzeLocal({
      placeName: '北京',
      timeZone: zone,
      now,
      current: { ...baseCurrent, cloudCover: 85, precipitation: 0 },
      hours: [hour('2026-12-18T02:00:00Z', 1), hour('2026-12-18T08:00:00Z', 8), hour('2026-12-18T14:00:00Z', 0)],
      ensemble: ensemble(6, 3),
    })
    expect(briefing.confidence === '中' || briefing.confidence === '低').toBe(true)
    const judge = briefing.blocks.find((block) => block.title === '多模型与云图/雷达研判')?.body ?? ''
    expect(judge).toContain('MET Norway')
    expect(judge).toContain('云层偏厚')
    expect(judge).toMatch(/偏高|偏低/)
  })

  it('stays usable when hourly data is missing', () => {
    const briefing = analyzeLocal({
      placeName: '北京',
      timeZone: zone,
      now,
      current: baseCurrent,
      hours: [],
      ensemble: [],
    })
    expect(briefing.confidence).toBe('低')
    expect(briefing.headline).toContain('逐小时')
  })
})

function city(regionId: RegionId, name: string, precip: number, lowToday: number, lowLater: number, cloud: number | null = null): NationalCityInput {
  return {
    name,
    regionId,
    daily: [
      { date: '2026-12-18', tempMin: lowToday, tempMax: lowToday + 8, precipSum: precip, precipProb: precip > 1 ? 70 : 10 },
      { date: '2026-12-19', tempMin: lowLater, tempMax: lowLater + 8, precipSum: precip, precipProb: precip > 1 ? 70 : 10 },
      { date: '2026-12-20', tempMin: lowLater, tempMax: lowLater + 7, precipSum: precip, precipProb: precip > 1 ? 60 : 10 },
    ],
    temperature: lowToday + 4,
    humidity: 60,
    pressure: regionId === 'north' ? 1032 : 1012,
    cloud,
    windSpeed: 12,
  }
}

describe('national AI analysis', () => {
  it('ranks the wet region and describes the north-south contrast', () => {
    const briefing = analyzeNational({
      now,
      cities: [
        city('north', '北京', 0, 2, -6, 40),
        city('north', '天津', 0, 3, -5, 30),
        city('northeast', '哈尔滨', 0, -8, -14, 50),
        city('northwest', '乌鲁木齐', 0, -4, -8, 20),
        city('south', '广州', 18, 16, 15, 85),
        city('south', '南宁', 12, 15, 14, 80),
        city('east', '上海', 2, 8, 7, 55),
        city('central', '武汉', 1, 6, 4, 40),
        city('southwest', '成都', 1, 7, 6, 50),
        city('east', '杭州', 1, 8, 6, 45),
      ],
    })
    expect(briefing.blocks.find((block) => block.title === '重点高影响区域')?.body).toContain('华南')
    expect(briefing.blocks.find((block) => block.title === '全国大势总览')?.body).toMatch(/南北温差|雨区/)
    expect(briefing.blocks.find((block) => block.title === '分区域关注要点')?.body).toContain('华北')
    expect(briefing.confidence).toBe('高')
    expect(briefing.tags).toContain('云量与风')
  })

  it('does not invent a severe event when the country is quiet', () => {
    const briefing = analyzeNational({
      now,
      cities: [city('north', '北京', 0, 2, 1, 20), city('east', '上海', 0, 8, 8, 25)],
    })
    expect(briefing.blocks.find((block) => block.title === '重点高影响区域')?.body).toContain('没有同时出现')
    expect(briefing.confidence).toBe('低')
  })
})

describe('optional LLM endpoint', () => {
  it('treats a complete OpenAI-compatible config as ready and joins the chat path', () => {
    expect(llmConfigured({ baseUrl: '', apiKey: '', model: '' })).toBe(false)
    expect(llmConfigured({ baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk', model: 'deepseek-chat' })).toBe(true)
    expect(llmEndpoint('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1/chat/completions')
    expect(llmEndpoint('https://example.com/v1/chat/completions')).toBe('https://example.com/v1/chat/completions')
    expect(llmMessageText('  明天有雨  ')).toBe('明天有雨')
    expect(llmMessageText([{ type: 'text', text: '先看云图' }, { type: 'text', text: '再看雷达' }])).toBe('先看云图再看雷达')
    expect(llmMessageText(42)).toBe('')
    expect(llmMessageText([{ type: 'image' }])).toBe('')
  })
})
