import { AdminLayout } from "@/components/layout/AdminLayout";
import { useSettings } from "@/lib/settings";
import { useAuth } from "@/lib/auth";
import { useBusinessTheme, defaultThemeConfig } from "@/lib/businessTheme";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Avatar } from "@/components/ui/CustomAvatar";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Moon, Sun, Bell, Volume2, Layout, User, Shield, LogOut, Palette, Upload, RotateCcw, Lock, Eye, EyeOff, Loader2 } from "lucide-react";
import { useState, useRef, useEffect } from "react";

/** Preset color options for quick selection */
const COLOR_PRESETS = [
  { name: "Teal (Default)", value: "174 62% 38%" },
  { name: "Blue", value: "217 91% 50%" },
  { name: "Purple", value: "262 83% 58%" },
  { name: "Rose", value: "346 77% 50%" },
  { name: "Orange", value: "25 95% 53%" },
  { name: "Green", value: "142 71% 45%" },
  { name: "Indigo", value: "239 84% 67%" },
  { name: "Amber", value: "38 92% 50%" },
];

const SIDEBAR_PRESETS = [
  { name: "Dark Navy (Default)", value: "222 47% 11%" },
  { name: "Charcoal", value: "0 0% 15%" },
  { name: "Dark Blue", value: "217 33% 17%" },
  { name: "Dark Purple", value: "262 40% 15%" },
  { name: "Dark Green", value: "160 40% 12%" },
  { name: "Dark Rose", value: "346 30% 15%" },
];

/** Converts HSL string to CSS hsl() for preview swatches */
function hslToStyle(hsl: string): string {
  return `hsl(${hsl})`;
}

export default function AdminSettings() {
  const { settings, updateSettings } = useSettings();
  const { user, signOut, businessId } = useAuth();
  const { themeConfig, updateThemeConfig } = useBusinessTheme();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  const handleManageSubscription = async () => {
    setPortalLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("customer-portal");
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Could not open subscription portal.", variant: "destructive" });
    } finally {
      setPortalLoading(false);
    }
  };

  const handleThemeChange = async (theme: "light" | "dark") => {
    await updateSettings({ theme });
    toast({ title: "Theme updated", description: `Switched to ${theme} mode` });
  };

  const handleLayoutChange = async (density: "compact" | "comfortable" | "spacious") => {
    await updateSettings({ layout_density: density });
    toast({ title: "Layout updated", description: `Layout density set to ${density}` });
  };

  const handleNotificationsChange = async (enabled: boolean) => {
    await updateSettings({ notifications_enabled: enabled });
    toast({ title: enabled ? "Notifications enabled" : "Notifications disabled" });
  };

  const handleSoundChange = async (enabled: boolean) => {
    await updateSettings({ sound_enabled: enabled });
    toast({ title: enabled ? "Sound enabled" : "Sound disabled" });
  };

  const handlePrimaryColorChange = async (color: string) => {
    await updateThemeConfig({ primary_color: color });
    toast({ title: "Brand color updated" });
  };

  const handleAccentColorChange = async (color: string) => {
    await updateThemeConfig({ accent_color: color });
    toast({ title: "Accent color updated" });
  };

  const handleSidebarColorChange = async (color: string) => {
    await updateThemeConfig({ sidebar_color: color });
    toast({ title: "Sidebar color updated" });
  };

  const handleResetTheme = async () => {
    await updateThemeConfig({
      primary_color: defaultThemeConfig.primary_color,
      accent_color: defaultThemeConfig.accent_color,
      sidebar_color: defaultThemeConfig.sidebar_color,
    });
    toast({ title: "Theme reset to defaults" });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !businessId) return;

    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${businessId}/logo.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(path);

      await updateThemeConfig({ logo_url: urlData.publicUrl });
      toast({ title: "Logo uploaded successfully" });
    } catch (error: any) {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <AdminLayout>
      <div className="max-w-2xl space-y-8 animate-fade-in">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground mt-1">
            Manage your preferences, branding, and account settings
          </p>
        </div>

        {/* Profile Edit */}
        <AdminProfileSection />

        {/* Business Branding */}
        <div className="rounded-2xl bg-card p-6 shadow-card space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">Business Branding</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={handleResetTheme} className="gap-1.5 text-muted-foreground">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
          <Separator />

          {/* Logo Upload */}
          <div className="space-y-3">
            <Label className="text-base">Business Logo</Label>
            <p className="text-sm text-muted-foreground">
              Upload your logo — it appears in the sidebar and employee app
            </p>
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-xl bg-muted flex items-center justify-center overflow-hidden border-2 border-dashed border-border">
                {themeConfig.logo_url ? (
                  <img src={themeConfig.logo_url} alt="Logo" className="h-full w-full object-contain" />
                ) : (
                  <Upload className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  {uploading ? "Uploading..." : "Choose File"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <p className="text-xs text-muted-foreground mt-1">PNG, JPG, SVG. Max 2MB.</p>
              </div>
            </div>
          </div>

          {/* Primary Color */}
          <div className="space-y-3">
            <Label className="text-base">Brand Color</Label>
            <p className="text-sm text-muted-foreground">
              Main color used for buttons, links, and active states
            </p>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  onClick={() => handlePrimaryColorChange(preset.value)}
                  className={`h-9 w-9 rounded-lg border-2 transition-all ${
                    themeConfig.primary_color === preset.value
                      ? "border-foreground scale-110 shadow-md"
                      : "border-transparent hover:border-muted-foreground/30 hover:scale-105"
                  }`}
                  style={{ backgroundColor: hslToStyle(preset.value) }}
                  title={preset.name}
                />
              ))}
            </div>
          </div>

          {/* Accent Color */}
          <div className="space-y-3">
            <Label className="text-base">Accent Color</Label>
            <p className="text-sm text-muted-foreground">
              Secondary color for highlights and badges
            </p>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  onClick={() => handleAccentColorChange(preset.value)}
                  className={`h-9 w-9 rounded-lg border-2 transition-all ${
                    themeConfig.accent_color === preset.value
                      ? "border-foreground scale-110 shadow-md"
                      : "border-transparent hover:border-muted-foreground/30 hover:scale-105"
                  }`}
                  style={{ backgroundColor: hslToStyle(preset.value) }}
                  title={preset.name}
                />
              ))}
            </div>
          </div>

          {/* Sidebar Color */}
          <div className="space-y-3">
            <Label className="text-base">Sidebar Color</Label>
            <p className="text-sm text-muted-foreground">
              Background color of the sidebar navigation
            </p>
            <div className="flex flex-wrap gap-2">
              {SIDEBAR_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  onClick={() => handleSidebarColorChange(preset.value)}
                  className={`h-9 w-9 rounded-lg border-2 transition-all ${
                    themeConfig.sidebar_color === preset.value
                      ? "border-foreground scale-110 shadow-md"
                      : "border-transparent hover:border-muted-foreground/30 hover:scale-105"
                  }`}
                  style={{ backgroundColor: hslToStyle(preset.value) }}
                  title={preset.name}
                />
              ))}
            </div>
          </div>

          {/* Custom Cursor */}
          <div className="space-y-3">
            <Label className="text-base">Custom Cursor</Label>
            <p className="text-sm text-muted-foreground">
              Choose a cursor style for your business dashboard
            </p>
            <Select
              value={themeConfig.cursor_style}
              onValueChange={async (value) => {
                await updateThemeConfig({ cursor_style: value });
                toast({ title: "Cursor updated" });
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Default</SelectItem>
                <SelectItem value="crosshair">Crosshair</SelectItem>
                <SelectItem value="pointer">Pointer</SelectItem>
                <SelectItem value="cell">Cell</SelectItem>
                <SelectItem value="grab">Grab</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Preview */}
          <div className="rounded-xl bg-muted p-4 space-y-2">
            <p className="text-sm font-medium">Preview</p>
            <div className="flex items-center gap-3">
              <div className="h-10 rounded-lg px-4 flex items-center text-sm font-medium text-white" style={{ backgroundColor: hslToStyle(themeConfig.primary_color) }}>
                Primary Button
              </div>
              <div className="h-10 rounded-lg px-4 flex items-center text-sm font-medium text-white" style={{ backgroundColor: hslToStyle(themeConfig.accent_color) }}>
                Accent
              </div>
              <div className="h-10 w-10 rounded-lg" style={{ backgroundColor: hslToStyle(themeConfig.sidebar_color) }} />
            </div>
          </div>
        </div>

        {/* Appearance */}
        <div className="rounded-2xl bg-card p-6 shadow-card space-y-6">
          <div className="flex items-center gap-2">
            <Sun className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold">Appearance</h2>
          </div>
          <Separator />

          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label className="text-base">Theme</Label>
              <p className="text-sm text-muted-foreground">Choose between light and dark mode</p>
            </div>
            <div className="flex items-center gap-2 p-1 rounded-xl bg-muted">
              <Button variant={settings.theme === "light" ? "default" : "ghost"} size="sm" onClick={() => handleThemeChange("light")} className="gap-2">
                <Sun className="h-4 w-4" /> Light
              </Button>
              <Button variant={settings.theme === "dark" ? "default" : "ghost"} size="sm" onClick={() => handleThemeChange("dark")} className="gap-2">
                <Moon className="h-4 w-4" /> Dark
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label className="text-base">Layout Density</Label>
              <p className="text-sm text-muted-foreground">Adjust the spacing of interface elements</p>
            </div>
            <Select value={settings.layout_density} onValueChange={(value) => handleLayoutChange(value as "compact" | "comfortable" | "spacious")}>
              <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">Compact</SelectItem>
                <SelectItem value="comfortable">Comfortable</SelectItem>
                <SelectItem value="spacious">Spacious</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Notifications */}
        <div className="rounded-2xl bg-card p-6 shadow-card space-y-6">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold">Notifications</h2>
          </div>
          <Separator />

          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label className="text-base">Push Notifications</Label>
              <p className="text-sm text-muted-foreground">Receive notifications for important updates</p>
            </div>
            <Switch checked={settings.notifications_enabled} onCheckedChange={handleNotificationsChange} />
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label className="text-base">Sound</Label>
              <p className="text-sm text-muted-foreground">Play sound for notifications</p>
            </div>
            <Switch checked={settings.sound_enabled} onCheckedChange={handleSoundChange} />
          </div>
        </div>

        {/* Change Password */}
        <div className="rounded-2xl bg-card p-6 shadow-card space-y-6">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold">Change Password</h2>
          </div>
          <Separator />
          <AdminChangePassword />
        </div>

        {/* Security */}
        <div className="rounded-2xl bg-card p-6 shadow-card space-y-6">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold">Security</h2>
          </div>
          <Separator />

          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label className="text-base">Subscription</Label>
              <p className="text-sm text-muted-foreground">Manage your plan, billing and payment details</p>
            </div>
            <Button variant="outline" onClick={handleManageSubscription} disabled={portalLoading} className="gap-2">
              {portalLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
              Manage Plan
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label className="text-base">Sign Out</Label>
              <p className="text-sm text-muted-foreground">Sign out from your account</p>
            </div>
            <Button variant="destructive" onClick={signOut} className="gap-2">
              <LogOut className="h-4 w-4" /> Sign Out
            </Button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function AdminChangePassword() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      toast({ title: "Error", description: "Password must be at least 6 characters", variant: "destructive" });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: "Error", description: "Passwords do not match", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast({ title: "Password updated" });
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>New Password</Label>
        <div className="relative">
          <Input
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="pr-10"
          />
          <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div className="space-y-2">
        <Label>Confirm Password</Label>
        <Input
          type={showPassword ? "text" : "password"}
          placeholder="••••••••"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
      </div>
      <Button onClick={handleChangePassword} disabled={loading || !newPassword} className="gap-2">
        {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Updating...</> : <><Lock className="h-4 w-4" /> Update Password</>}
      </Button>
    </div>
  );
}

function AdminProfileSection() {
  const { user, businessId } = useAuth();
  const { toast } = useToast();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [loading, setLoading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState("");
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).maybeSingle()
      .then(({ data }) => {
        if (data) {
          setFullName(data.full_name || "");
          setAvatarUrl(data.avatar_url || "");
        }
      });
    if (businessId) {
      supabase.from("businesses").select("name, contact_phone").eq("id", businessId).single()
        .then(({ data }) => {
          if (data) {
            setBusinessName(data.name || "");
            setPhone(data.contact_phone || "");
          }
        });
    }
  }, [user, businessId]);

  const handleSave = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await supabase.from("profiles").update({ full_name: fullName }).eq("id", user.id);
      if (businessId) {
        await supabase.from("businesses").update({ name: businessName, contact_phone: phone }).eq("id", businessId);
      }
      toast({ title: "Profile updated" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setAvatarUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${user.id}/avatar.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      await supabase.from("profiles").update({ avatar_url: data.publicUrl }).eq("id", user.id);
      setAvatarUrl(data.publicUrl);
      toast({ title: "Avatar updated" });
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setAvatarUploading(false);
    }
  };

  return (
    <div className="rounded-2xl bg-card p-6 shadow-card space-y-6">
      <div className="flex items-center gap-2">
        <User className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold">Profile</h2>
      </div>
      <Separator />
      <div className="flex items-center gap-4">
        <div className="relative">
          <Avatar size="xl" src={avatarUrl} fallback={fullName || user?.email || "A"} />
          <Button size="sm" variant="outline" className="absolute -bottom-1 -right-1 h-7 w-7 p-0 rounded-full" onClick={() => avatarInputRef.current?.click()} disabled={avatarUploading}>
            <Upload className="h-3 w-3" />
          </Button>
          <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
        </div>
        <div>
          <p className="font-semibold">{fullName || "Admin"}</p>
          <p className="text-sm text-muted-foreground">{user?.email}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Full Name</Label>
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" />
        </div>
        <div className="space-y-2">
          <Label>Email</Label>
          <Input value={user?.email || ""} disabled className="bg-muted" />
        </div>
        <div className="space-y-2">
          <Label>Phone</Label>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 (555) 000-0000" />
        </div>
        <div className="space-y-2">
          <Label>Business Name</Label>
          <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Company name" />
        </div>
      </div>
      <Button onClick={handleSave} disabled={loading} className="gap-2">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <User className="h-4 w-4" />}
        Save Profile
      </Button>
    </div>
  );
}
