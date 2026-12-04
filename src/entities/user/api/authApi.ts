import { api } from '../../../shared/api'
import type { LoginRequest, RegisterRequest, UpdateProfileRequest, User } from '../model/types'

type ApiUser = Omit<User, 'id' | 'avatar_emoji'> & {
  avatar_emoji: string | null
} & ({ user_id: string } | { id: string })

function toUser(data: ApiUser): User {
  return {
    id: 'user_id' in data ? data.user_id : data.id,
    email: data.email,
    nickname: data.nickname,
    avatar_emoji: data.avatar_emoji ?? '👤',
  }
}

export const authApi = {
  register: (data: RegisterRequest) => api.post<ApiUser>('/auth/register', data).then(toUser),
  login: (data: LoginRequest) => api.post<ApiUser>('/auth/login', data).then(toUser),
  logout: () => api.post<{ status: string }>('/auth/logout'),
  getMe: () => api.get<ApiUser>('/users/me').then(toUser),
  updateMe: (data: UpdateProfileRequest) => api.patch<ApiUser>('/users/me', data).then(toUser),
}