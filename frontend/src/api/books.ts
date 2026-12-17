/**
 * 书籍相关 API
 */

import type {
  BatchDeleteBooksResponse,
  Book,
  ListBooksParams,
  RandomBooksParams,
  UpdateProgressParams,
} from '../types/api'
import { apiClient, toSearchParams } from './client'

/**
 * 获取书架列表
 */
export async function listBooks(params?: ListBooksParams): Promise<Book[]> {
  const searchParams = params ? toSearchParams(params) : undefined
  return apiClient
    .get('books', {
      searchParams,
      cache: 'no-store',
    })
    .json<Book[]>()
}

/**
 * 随机获取书籍
 */
export async function getRandomBooks(params?: RandomBooksParams): Promise<Book[]> {
  const searchParams = params ? toSearchParams(params) : undefined
  return apiClient
    .get('books/random', {
      searchParams,
      cache: 'no-store',
    })
    .json<Book[]>()
}

/**
 * 获取书籍详情
 */
export async function getBook(bookId: number): Promise<Book> {
  return apiClient.get(`books/${bookId}`).json<Book>()
}

/**
 * 同步阅读进度
 */
export async function updateProgress(bookId: number, params: UpdateProgressParams): Promise<Book> {
  return apiClient
    .patch(`books/${bookId}/progress`, {
      json: params,
    })
    .json<Book>()
}

/**
 * 手动标记为已读完/未读完
 */
export async function markFinished(bookId: number, finished: boolean): Promise<Book> {
  return apiClient
    .patch(`books/${bookId}/finish`, {
      json: { finished },
    })
    .json<Book>()
}

/**
 * 标星/取消标星
 */
export async function toggleStar(bookId: number, starred: boolean): Promise<Book> {
  return apiClient
    .patch(`books/${bookId}/star`, {
      json: { starred },
    })
    .json<Book>()
}

/**
 * 重新解析指定书籍
 */
export async function reparseBook(bookId: number): Promise<Book> {
  return apiClient.post(`books/${bookId}/reparse`).json<Book>()
}

/**
 * 删除书籍
 * @param bookId 书籍 ID
 * @param physical 是否物理删除文件（默认 false）
 */
export async function deleteBook(bookId: number, physical = false): Promise<{ message: string }> {
  return apiClient
    .delete(`books/${bookId}`, {
      searchParams: { physical },
    })
    .json<{ message: string }>()
}

/**
 * 批量删除书籍
 */
export async function batchDeleteBooks(
  bookIds: number[],
  physical = true,
): Promise<BatchDeleteBooksResponse> {
  return apiClient
    .post('books/batch-delete', {
      context: {
        silentSuccessToast: true,
      },
      json: {
        book_ids: bookIds,
        physical,
      },
    })
    .json<BatchDeleteBooksResponse>()
}
