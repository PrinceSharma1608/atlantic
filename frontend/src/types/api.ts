/**
 * Raw snake_case API DTOs matching 04-API_CONTRACT.md.
 * Documented ✅ endpoints are typed verbatim here because /api/schema/ was unreachable;
 * proposed 🟡 endpoints live here until replaced by generated OpenAPI types.
 */

// ✅ Documented /accounts/ endpoints
export interface SignupRequestDto {
  email: string;
}

export interface ApiMessageDto {
  message: string;
}

export interface LogonRequestDto {
  email: string;
  password: string;
}

export interface LogonResponseDto {
  token: string;
}

export interface ResetPwRequestDto {
  email: string;
}

export interface ValidateOtpRequestDto {
  email: string;
  otp: string | number;
}

export interface NewPwRequestDto {
  email: string;
  otp: string | number;
  new_password: string;
}

// 🟡 Proposed /accounts/ endpoints (name + onboarding state only; role & user_id come from JWT)
export interface MeResponseDto {
  full_name: string;
  email?: string;
  must_change_password: boolean;
  onboarding_step: number;
  onboarding_complete: boolean;
}

export interface ChangePasswordRequestDto {
  current_password: string;
  new_password: string;
}

// Normalized BFF error envelope
export interface ApiErrorEnvelope {
  message: string;
  code?: string;
  fields?: Record<string, string[]>;
  requestId: string;
}
