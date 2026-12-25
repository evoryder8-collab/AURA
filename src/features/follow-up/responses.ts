import { SESSION_RESPONSE_LABEL, type SessionResponse } from '@/domain/care'

/** Best first, the way the scale is read. */
export const RESPONSES: readonly SessionResponse[] = [2, 1, 0, -1, -2]

export const responseLabel = (response: SessionResponse) => SESSION_RESPONSE_LABEL[`${response}`]
