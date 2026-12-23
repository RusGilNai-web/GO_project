import { mockApi } from './mock'
import { httpApi, initializeHttpApi } from './http'
import type { Api } from './types'

const useMock = import.meta.env.VITE_USE_MOCK_API === 'true'
export const api: Api = useMock ? mockApi : httpApi
if (!useMock) initializeHttpApi()
