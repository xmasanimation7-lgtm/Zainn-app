/**
 * BusinessThemeProvider — Applies per-business custom theming
 * 
 * HOW IT WORKS:
 * 1. Reads `theme_config` JSONB from the `businesses` table
 * 2. Applies custom CSS variables to <html> element
 * 3. Falls back to default Zainn theme if no config exists
 * 
 * HOW TO ADD A NEW THEME PROPERTY:
 * 1. Add the property to ThemeConfig interface below
 * 2. Add default value in defaultThemeConfig
 * 3. Apply it in the useEffect (line ~60)
 * 4. Add UI control in admin/Settings.tsx BusinessBranding section
 * 
 * THEME CONFIG STORED AS JSONB:
 * {
 *   "primary_color": "174 62% 38%",
 *   "accent_color": "12 76% 61%",
 *   "sidebar_color": "222 47% 11%",
 *   "logo_url": "https://...",
 *   "business_name": "Acme Corp"
 * }
 */
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './auth';

export interface ThemeConfig {
  primary_color: string;
  accent_color: string;
  sidebar_color: string;
  logo_url: string | null;
  business_name: string | null;
  cursor_style: string;
}

export const defaultThemeConfig: ThemeConfig = {
  primary_color: '174 62% 38%',
  accent_color: '12 76% 61%',
  sidebar_color: '222 47% 11%',
  logo_url: null,
  business_name: null,
  cursor_style: 'default',
};

interface BusinessThemeContextType {
  themeConfig: ThemeConfig;
  updateThemeConfig: (config: Partial<ThemeConfig>) => Promise<void>;
  loading: boolean;
}

const BusinessThemeContext = createContext<BusinessThemeContextType | undefined>(undefined);

export function BusinessThemeProvider({ children }: { children: ReactNode }) {
  const { businessId, role } = useAuth();
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(defaultThemeConfig);
  const [loading, setLoading] = useState(true);

  // Fetch business theme config
  useEffect(() => {
    const fetchTheme = async () => {
      if (!businessId) {
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from('businesses')
          .select('theme_config, logo_url, name')
          .eq('id', businessId)
          .single();

        if (!error && data) {
          const config = (data.theme_config as Record<string, string>) || {};
          setThemeConfig({
            primary_color: config.primary_color || defaultThemeConfig.primary_color,
            accent_color: config.accent_color || defaultThemeConfig.accent_color,
            sidebar_color: config.sidebar_color || defaultThemeConfig.sidebar_color,
            logo_url: data.logo_url || config.logo_url || null,
            business_name: data.name || null,
            cursor_style: config.cursor_style || defaultThemeConfig.cursor_style,
          });
        }
      } catch (err) {
        console.error('Error fetching business theme:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchTheme();
  }, [businessId]);

  // Apply custom CSS variables when theme changes
  useEffect(() => {
    const root = document.documentElement;
    
    // Only apply custom theme for admin/employee roles (not general_admin)
    if (role === 'general_admin') return;

    // Apply primary color
    if (themeConfig.primary_color !== defaultThemeConfig.primary_color) {
      root.style.setProperty('--primary', themeConfig.primary_color);
      root.style.setProperty('--ring', themeConfig.primary_color);
      // Update sidebar primary to match
      root.style.setProperty('--sidebar-primary', themeConfig.primary_color);
      root.style.setProperty('--sidebar-ring', themeConfig.primary_color);
    } else {
      root.style.removeProperty('--primary');
      root.style.removeProperty('--ring');
      root.style.removeProperty('--sidebar-primary');
      root.style.removeProperty('--sidebar-ring');
    }

    // Apply accent color
    if (themeConfig.accent_color !== defaultThemeConfig.accent_color) {
      root.style.setProperty('--accent', themeConfig.accent_color);
    } else {
      root.style.removeProperty('--accent');
    }

    // Apply sidebar color
    if (themeConfig.sidebar_color !== defaultThemeConfig.sidebar_color) {
      root.style.setProperty('--sidebar-background', themeConfig.sidebar_color);
    } else {
      root.style.removeProperty('--sidebar-background');
    }

    // Apply custom cursor
    if (themeConfig.cursor_style && themeConfig.cursor_style !== 'default') {
      document.body.style.cursor = themeConfig.cursor_style;
    } else {
      document.body.style.cursor = '';
    }

    // Cleanup on unmount
    return () => {
      root.style.removeProperty('--primary');
      root.style.removeProperty('--ring');
      root.style.removeProperty('--accent');
      root.style.removeProperty('--sidebar-primary');
      root.style.removeProperty('--sidebar-ring');
      root.style.removeProperty('--sidebar-background');
      document.body.style.cursor = '';
    };
  }, [themeConfig, role]);

  const updateThemeConfig = async (config: Partial<ThemeConfig>) => {
    if (!businessId) return;

    const updated = { ...themeConfig, ...config };
    setThemeConfig(updated);

    // Separate logo_url from theme_config JSONB
    const { logo_url, business_name, ...themeJsonb } = updated;

    try {
      const updateData: Record<string, unknown> = {
        theme_config: themeJsonb,
      };
      
      if (logo_url !== undefined) {
        updateData.logo_url = logo_url;
      }

      await supabase
        .from('businesses')
        .update(updateData)
        .eq('id', businessId);
    } catch (err) {
      console.error('Error updating business theme:', err);
    }
  };

  return (
    <BusinessThemeContext.Provider value={{ themeConfig, updateThemeConfig, loading }}>
      {children}
    </BusinessThemeContext.Provider>
  );
}

export function useBusinessTheme() {
  const context = useContext(BusinessThemeContext);
  if (context === undefined) {
    throw new Error('useBusinessTheme must be used within a BusinessThemeProvider');
  }
  return context;
}
