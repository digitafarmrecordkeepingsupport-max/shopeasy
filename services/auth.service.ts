import { UserProfile, UserRole } from '../types';
import { StorageService, StorageKeys } from './storage.service';
import { supabase, isSupabaseConfigured } from './supabase';

const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://shopeasy-sepia.vercel.app/api').replace(/\/$/, '');

const DEFAULT_CUSTOMER_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&auto=format&fit=crop';

const LEGACY_MOCK_EMAILS = ['customer@shopeasy.ng', 'customer@shopeasy.com', 'jane.doe@mail.com', 'michael.johnson@mail.com'];
const LEGACY_MOCK_IDS = ['usr-customer-user', 'usr-customer-jane'];

export const AuthService = {
  /**
   * Check if user completed onboarding
   */
  async hasCompletedOnboarding(): Promise<boolean> {
    return await StorageService.getItem<boolean>(StorageKeys.ONBOARDING_COMPLETED, false);
  },

  /**
   * Mark onboarding completed
   */
  async setOnboardingCompleted(completed = true): Promise<void> {
    await StorageService.setItem(StorageKeys.ONBOARDING_COMPLETED, completed);
  },

  /**
   * Get current authenticated user session
   * Clears any legacy mock customer sessions if present
   */
  async getCurrentUser(): Promise<UserProfile | null> {
    const saved = await StorageService.getItem<UserProfile | null>(StorageKeys.USER_SESSION, null);
    if (!saved) return null;

    if (
      LEGACY_MOCK_EMAILS.includes((saved.email || '').toLowerCase().trim()) ||
      LEGACY_MOCK_IDS.includes(saved.id)
    ) {
      await StorageService.removeItem(StorageKeys.USER_SESSION);
      return null;
    }

    return saved;
  },

  /**
   * Log in user — only customers who have signed up can log in
   */
  async login(email: string, password?: string): Promise<UserProfile> {
    const trimmed = email.toLowerCase().trim();

    if (!trimmed) {
      throw new Error('Email address is required.');
    }
    if (!password) {
      throw new Error('Password is required.');
    }

    // Verify registered customer directly against live MongoDB backend
    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          password,
          mode: 'login',
        }),
      });
    } catch {
      throw new Error('Unable to connect to ShopEasy server. Please check your internet connection.');
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.data) {
      throw new Error(json.error || 'No account found with this email. Please sign up first.');
    }

    const profile: UserProfile = {
      id: json.data.id,
      email: json.data.email || trimmed,
      full_name: json.data.fullName || trimmed.split('@')[0],
      phone_number: json.data.phoneNumber || '',
      avatar_url: json.data.avatarUrl || DEFAULT_CUSTOMER_AVATAR,
      role: 'customer',
      created_at: json.data.createdAt || new Date().toISOString(),
    };

    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.auth.signInWithPassword({
          email: trimmed,
          password,
        });
      } catch (e) {
        console.warn('Supabase login sync warning:', e);
      }
    }

    await StorageService.setItem(StorageKeys.USER_SESSION, profile);
    return profile;
  },

  /**
   * Register a new customer account and persist it directly to the Admin Dashboard backend
   * Note: Customers can never register themselves as administrators.
   */
  async signUp(data: {
    fullName: string;
    email: string;
    phoneNumber?: string;
    password?: string;
  }): Promise<UserProfile> {
    const trimmedEmail = data.email.toLowerCase().trim();
    const trimmedName = data.fullName.trim();
    const trimmedPhone = data.phoneNumber?.trim();

    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trimmedName,
          email: trimmedEmail,
          phoneNumber: trimmedPhone,
          avatarUrl: DEFAULT_CUSTOMER_AVATAR,
          password: data.password,
          mode: 'signup',
        }),
      });
    } catch {
      throw new Error('Unable to connect to ShopEasy server. Please check your internet connection.');
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.data) {
      throw new Error(json.error || 'Unable to register customer account.');
    }

    const profile: UserProfile = {
      id: json.data.id,
      full_name: json.data.fullName || trimmedName,
      email: json.data.email || trimmedEmail,
      phone_number: json.data.phoneNumber || trimmedPhone,
      avatar_url: json.data.avatarUrl || DEFAULT_CUSTOMER_AVATAR,
      role: 'customer', // Strictly customer in mobile application
      created_at: json.data.createdAt || new Date().toISOString(),
    };

    if (isSupabaseConfigured() && supabase && data.password) {
      try {
        await supabase.auth.signUp({
          email: profile.email,
          password: data.password,
          options: {
            data: {
              full_name: profile.full_name,
              phone_number: profile.phone_number,
              role: 'customer',
            },
          },
        });
      } catch (e) {
        console.warn('Supabase sign up warning:', e);
      }
    }

    await StorageService.setItem(StorageKeys.USER_SESSION, profile);
    return profile;
  },

  /**
   * Request password reset instructions
   */
  async resetPassword(email: string): Promise<boolean> {
    const trimmed = email.toLowerCase().trim();
    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.auth.resetPasswordForEmail(trimmed, {
          redirectTo: 'shopeasy://reset-password',
        });
      } catch (e) {
        console.warn('Supabase reset password warning:', e);
      }
    }
    return true;
  },

  /**
   * Switch role (kept for interface compatibility; mobile app always stays customer)
   */
  async switchRole(_role: UserRole): Promise<UserProfile> {
    const current = await this.getCurrentUser();
    if (!current) {
      throw new Error('Please log in first.');
    }
    return current;
  },

  /**
   * Update user profile information and sync to Admin Dashboard backend
   */
  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const current = await this.getCurrentUser();
    if (!current) {
      throw new Error('No active user session found.');
    }

    const updated: UserProfile = {
      ...current,
      ...updates,
    };

    if (updated.email) {
      try {
        const res = await fetch(`${API_BASE_URL}/customers`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: updated.id,
            email: updated.email,
            fullName: updated.full_name,
            phoneNumber: updated.phone_number,
            avatarUrl: updated.avatar_url,
          }),
        });
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          if (json.data) {
            updated.full_name = json.data.fullName || updated.full_name;
            updated.phone_number = json.data.phoneNumber ?? updated.phone_number;
            updated.avatar_url = json.data.avatarUrl || updated.avatar_url;
          }
        }
      } catch (e) {
        console.warn('Could not sync profile update to backend:', e);
      }
    }

    await StorageService.setItem(StorageKeys.USER_SESSION, updated);
    return updated;
  },

  /**
   * Log out
   */
  async logout(): Promise<void> {
    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn('Supabase sign out error:', e);
      }
    }
    await StorageService.removeItem(StorageKeys.USER_SESSION);
  },
};
