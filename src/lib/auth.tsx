/**
 * auth.tsx — Authentication context provider
 * 
 * Provides: user, session, role, businessId, loading, signIn, signOut
 * 
 * HOW IT WORKS:
 * 1. On mount, checks for existing session
 * 2. Listens for auth state changes (login/logout/token refresh)
 * 3. Fetches user role from `user_roles` table and businessId from `profiles`
 * 4. All components access auth via useAuth() hook
 * 
 * HOW TO ADD AUTH DATA:
 * - Add new fields to AuthContextType interface
 * - Fetch them in fetchUserData()
 * - Expose via the context provider value
 * 
 * SECURITY NOTE:
 * - Roles are fetched from the server (user_roles table), NOT from localStorage
 * - This prevents privilege escalation attacks
 */
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

/** Must match the app_role enum in the database */
type AppRole = 'admin' | 'employee' | 'general_admin';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  businessId: string | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUserData = async (userId: string) => {
    try {
      const [roleResult, profileResult] = await Promise.all([
        supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('business_id')
          .eq('id', userId)
          .maybeSingle(),
      ]);

      const userRole = roleResult.data?.role as AppRole | null;
      const userBusinessId = profileResult.data?.business_id as string | null;

      return { role: userRole, businessId: userBusinessId };
    } catch (err) {
      console.error('Error fetching user data:', err);
      return { role: null, businessId: null };
    }
  };

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          setTimeout(async () => {
            const userData = await fetchUserData(session.user.id);
            setRole(userData.role);
            setBusinessId(userData.businessId);
            setLoading(false);
          }, 0);
        } else {
          setRole(null);
          setBusinessId(null);
          setLoading(false);
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        fetchUserData(session.user.id).then((userData) => {
          setRole(userData.role);
          setBusinessId(userData.businessId);
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRole(null);
    setBusinessId(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, role, businessId, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
