import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";
import { Eye, EyeOff, Loader2, Building2, ArrowLeft } from "lucide-react";
import zainnLogo from "@/assets/zainn-logo.png";

const registrationSchema = z.object({
  business_name: z.string().min(2, "Business name must be at least 2 characters"),
  admin_name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  contact_phone: z.string().optional(),
});

export default function RegisterBusiness() {
  const [formData, setFormData] = useState({
    business_name: "",
    admin_name: "",
    email: "",
    password: "",
    contact_phone: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = registrationSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach((err) => {
        fieldErrors[err.path[0] as string] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);

    try {
      const response = await supabase.functions.invoke("manage-user", {
        body: {
          action: "register-business",
          business_name: formData.business_name,
          admin_name: formData.admin_name,
          email: formData.email,
          password: formData.password,
          contact_phone: formData.contact_phone || null,
        },
      });

      if (response.error) throw new Error(response.error.message);
      if (response.data?.error) throw new Error(response.data.error);

      toast({
        title: "Business registered!",
        description: "Your business has been created. You can now sign in with your credentials. Your account will be activated after payment.",
      });

      navigate("/auth");
    } catch (error: any) {
      toast({
        title: "Registration failed",
        description: error.message || "An unexpected error occurred.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="flex min-h-screen">
      {/* Left side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 gradient-hero items-center justify-center p-12">
        <div className="max-w-md text-center animate-fade-in">
          <div className="inline-flex h-24 w-24 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-sm mb-8 overflow-hidden shadow-2xl">
            <img src={zainnLogo} alt="Zainn Logo" className="h-20 w-20 object-contain" />
          </div>
          <h1 className="text-4xl font-bold text-white mb-4">Start with Zainn</h1>
          <p className="text-lg text-white/80">
            Register your business and start managing your workforce with the most modern HR platform.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-4 text-left">
            {["Employee Management", "Task Tracking", "GPS Attendance", "Leave Management"].map((feature) => (
              <div key={feature} className="flex items-center gap-2 text-white/70 text-sm">
                <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
                {feature}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-md space-y-6 animate-slide-up">
          <Button
            variant="ghost"
            className="mb-2"
            onClick={() => navigate("/auth")}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to login
          </Button>

          <div className="lg:hidden text-center mb-4">
            <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl gradient-hero mb-3 overflow-hidden shadow-lg">
              <img src={zainnLogo} alt="Zainn Logo" className="h-12 w-12 object-contain" />
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 mb-2">
              <Building2 className="h-6 w-6 text-primary" />
              <h2 className="text-2xl font-bold tracking-tight">Register Your Business</h2>
            </div>
            <p className="text-muted-foreground text-sm">
              Create your business account to get started
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="business_name">Business Name</Label>
              <Input
                id="business_name"
                placeholder="Acme Corporation"
                value={formData.business_name}
                onChange={(e) => updateField("business_name", e.target.value)}
                className={errors.business_name ? "border-destructive" : ""}
                disabled={loading}
              />
              {errors.business_name && <p className="text-sm text-destructive">{errors.business_name}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="admin_name">Your Full Name</Label>
              <Input
                id="admin_name"
                placeholder="John Doe"
                value={formData.admin_name}
                onChange={(e) => updateField("admin_name", e.target.value)}
                className={errors.admin_name ? "border-destructive" : ""}
                disabled={loading}
              />
              {errors.admin_name && <p className="text-sm text-destructive">{errors.admin_name}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Business Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="admin@company.com"
                value={formData.email}
                onChange={(e) => updateField("email", e.target.value)}
                className={errors.email ? "border-destructive" : ""}
                disabled={loading}
              />
              {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  className={errors.password ? "border-destructive pr-10" : "pr-10"}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="contact_phone">Contact Phone (optional)</Label>
              <Input
                id="contact_phone"
                type="tel"
                placeholder="+1 234 567 890"
                value={formData.contact_phone}
                onChange={(e) => updateField("contact_phone", e.target.value)}
                disabled={loading}
              />
            </div>

            <Button
              type="submit"
              className="w-full h-12 text-base font-semibold gradient-primary hover:opacity-90 transition-opacity"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Registering...
                </>
              ) : (
                "Register Business"
              )}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            Payment will be required to activate your business account
          </p>
        </div>
      </div>
    </div>
  );
}
