import type { AuthStatusResponse, HealthResponse, LoginResponse, SystemVersionResponse } from '../types/api'
import { apiClient } from './client'

/**
 * 获取系统版本信息
 */
export async function getSystemVersion(): Promise<SystemVersionResponse> {
  return apiClient.get('system/version').json<SystemVersionResponse>()
}

export async function checkAuthStatus(): Promise<AuthStatusResponse> {
  return apiClient.get('system/auth-status').json<AuthStatusResponse>()
}

export async function login(password: string): Promise<LoginResponse> {
  return apiClient
    .post('system/login', {
      json: { password },
    })
    .json<LoginResponse>()
}

export async function checkSystemHealth(): Promise<HealthResponse> {
  return apiClient
    .get(`system/health?t=${Date.now()}`, {
      cache: 'no-store',
      timeout: 1500,
      retry: { limit: 0 },
    })
    .json<HealthResponse>()
}
