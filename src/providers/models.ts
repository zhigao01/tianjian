export interface ModelOption {
  id: string
  name: string
  detail: string
}

export const COMPARE_MODELS: ModelOption[] = [
  { id: 'ecmwf_ifs025', name: 'ECMWF', detail: '欧洲中期 0.25°' },
  { id: 'ncep_gfs_seamless', name: 'GFS', detail: '美国 NOAA' },
  { id: 'jma_seamless', name: 'JMA', detail: '日本气象厅' },
  { id: 'cma_grapes_global', name: 'CMA', detail: '中国气象局 GRAPES' },
  { id: 'dwd_icon_seamless', name: 'ICON', detail: '德国气象局' },
]

export const SELECTABLE_MODELS: ModelOption[] = [
  { id: 'best_match', name: '智能匹配', detail: 'Open-Meteo 综合' },
  { id: 'ecmwf_ifs025', name: 'ECMWF', detail: '欧洲中期 0.25°' },
  { id: 'ecmwf_ifs', name: 'ECMWF 9km', detail: '欧洲中期高分辨率' },
  { id: 'ncep_gfs_seamless', name: 'GFS', detail: '美国 NOAA' },
  { id: 'jma_seamless', name: 'JMA', detail: '日本气象厅' },
  { id: 'cma_grapes_global', name: 'CMA', detail: '中国气象局 GRAPES' },
  { id: 'dwd_icon_seamless', name: 'ICON', detail: '德国气象局' },
]

export function modelLabel(id: string): string {
  return SELECTABLE_MODELS.find((model) => model.id === id)?.name ?? id
}
