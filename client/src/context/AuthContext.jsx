import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../services/apiClient';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import { AuthContext } from './authContextObject';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [profileError, setProfileError] = useState(null);

  const loadServerProfile = useCallback(async (accessToken) => {
    if (!accessToken) {
      setProfile(null);
      setProfileError(null);
      return null;
    }

    try {
      setProfileError(null);
      const data = await apiRequest('/auth/me', { token: accessToken });
      setProfile(data.profile || null);
      return data.profile || null;
    } catch (error) {
      setProfile(null);
      setProfileError(error.message);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return undefined;
    }

    let mounted = true;

    async function initSession() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!mounted) return;
        if (error) {
          setProfileError(error.message);
          setSession(null);
          setProfile(null);
        } else {
          setSession(data.session);
          if (data.session?.access_token) {
            await loadServerProfile(data.session.access_token);
          }
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    initSession();

    const { data: listener } = supabase.auth.onAuthStateChange(
      async (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
        if (nextSession?.access_token) {
          await loadServerProfile(nextSession.access_token);
        } else {
          setProfile(null);
          setProfileError(null);
        }
        setLoading(false);
      },
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadServerProfile]);

  const signUp = useCallback(async ({ email, password, fullName }) => {
    if (!supabase) {
      throw new Error('Supabase is not configured yet.');
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
      },
    });

    if (error) {
      throw error;
    }

    return data;
  }, []);

  const signIn = useCallback(async ({ email, password }) => {
    if (!supabase) {
      throw new Error('Supabase is not configured yet.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw error;
    }

    return data;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw error;
    }
    setSession(null);
    setProfile(null);
    setProfileError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.access_token) return null;
    return loadServerProfile(session.access_token);
  }, [session, loadServerProfile]);

  const value = {
    isSupabaseConfigured,
    session,
    user: session?.user || null,
    accessToken: session?.access_token || null,
    profile,
    loading,
    profileError,
    signUp,
    signIn,
    signOut,
    refreshProfile,
    setProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
