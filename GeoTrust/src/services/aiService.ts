import api from './api';

export type ChatLanguage = 'auto' | 'en' | 'mr' | 'hi';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AiChatResponse {
  success: boolean;
  reply: string;
  fallback?: boolean;
}

export const aiService = {
  async chat(
    message: string,
    language: ChatLanguage = 'auto',
    history: ChatTurn[] = []
  ): Promise<AiChatResponse> {
    const res = await api.post<AiChatResponse>('/ai/chat', {
      message,
      language,
      history,
    });
    return res.data;
  },
};
