import api from './api';
import { ApiResponse, User } from '../types';

export interface KycInitiateResponse {
  alreadyVerified: boolean;
  mode: 'DIGILOCKER_OAUTH' | 'DIGILOCKER_SANDBOX';
  sessionId?: string;
  authUrl?: string;
  maskedPhone?: string;
  demoOtp?: string;
  registeredName?: string;
  consentPrompt?: string;
  kycVerifiedAt?: string;
}

export const kycService = {
  async initiate(): Promise<ApiResponse<KycInitiateResponse>> {
    const res = await api.post('/kyc/initiate');
    return res.data;
  },

  async verify(payload: {
    sessionId: string;
    consentAccepted: boolean;
    otp?: string;
    verifiedName?: string;
    oauthCode?: string;
  }): Promise<ApiResponse<User>> {
    const res = await api.post('/kyc/verify', payload);
    return res.data;
  },
};
