import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { z } from "zod";
import { Eye, EyeOff, Loader2, Building2, ArrowRight, Mail, ArrowLeft, CheckCircle, Lock, ShieldCheck, Ban, AlertTriangle } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import zainnLogo from "@/assets/zainn-logo.png";

/** OTP-based Forgot Password flow */
function ForgotPasswordFlow() {
  const [step, setStep] = useState<"idle" | "email" | "otp" | "newpass" | "done">("idle");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError("");
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("password-reset-otp", {
        body: { action: "send-code", email },
      });
      if (fnErr) throw fnErr;
      if (data?.error) throw new Error(data.error);
      toast({ title: "Code sent", description: "Check your email for a 6-digit code." });
      setStep("otp");
    } catch (err: any) {
      setError(err.message || "Failed to send code");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async () => {
    if (code.length !== 6) return;
    setLoading(true);
    setError("");
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("password-reset-otp", {
        body: { action: "verify-code", email, code },
      });
      if (fnErr) throw fnErr;
      if (data?.error) throw new Error(data.error);
      setStep("newpass");
    } catch (err: any) {
      setError(err.message || "Invalid or expired code");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
    if (password !== confirmPassword) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("password-reset-otp", {
        body: { action: "reset-password", email, code, new_password: password },
      });
      if (fnErr) throw fnErr;
      if (data?.error) throw new Error(data.error);
      toast({ title: "Password updated!", description: "You can now sign in with your new password." });
      setStep("done");
    } catch (err: any) {
      setError(err.message || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setStep("idle");
    setEmail("");
    setCode("");
    setPassword("");
    setConfirmPassword("");
    setError("");
  };

  if (step === "idle") {
    return (
      <div className="flex justify-end mb-1">
        <button type="button" onClick={() => setStep("email")} className="text-sm text-primary hover:underline">
          Forgot password?
        </button>
      </div>
    );
  }

  if (step === "done") {
    return (
      <div className="rounded-xl bg-primary/5 border border-primary/20 p-6 space-y-4 mb-4 animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
            <CheckCircle className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="font-semibold">Password Reset Successful</p>
            <p className="text-sm text-muted-foreground">You can now sign in with your new password.</p>
          </div>
        </div>
        <Button variant="outline" onClick={reset} className="w-full rounded-xl">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Sign In
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-muted/50 border border-border/50 p-5 space-y-4 mb-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <p className="font-medium text-sm">
            {step === "email" && "Reset your password"}
            {step === "otp" && "Enter verification code"}
            {step === "newpass" && "Set new password"}
          </p>
        </div>
        <button type="button" onClick={reset} className="text-sm text-muted-foreground hover:text-foreground">
          Cancel
        </button>
      </div>

      {/* Step indicators */}
      <div className="flex items-center gap-2">
        {[1, 2, 3].map((s) => {
          const stepIndex = step === "email" ? 1 : step === "otp" ? 2 : 3;
          return (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={cn(
                "h-1.5 rounded-full flex-1 transition-colors",
                s <= stepIndex ? "bg-primary" : "bg-border"
              )} />
            </div>
          );
        })}
      </div>

      {/* Step 1: Email */}
      {step === "email" && (
        <>
          <p className="text-sm text-muted-foreground">
            Enter your email and we'll send you a 6-digit verification code.
          </p>
          <form onSubmit={handleSendCode} className="space-y-3">
            <Input
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-xl"
              disabled={loading}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={loading || !email} className="w-full h-11 rounded-xl">
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
              Send Code
            </Button>
          </form>
        </>
      )}

      {/* Step 2: OTP */}
      {step === "otp" && (
        <>
          <p className="text-sm text-muted-foreground">
            Enter the 6-digit code sent to <strong>{email}</strong>
          </p>
          <div className="flex justify-center py-2">
            <InputOTP maxLength={6} value={code} onChange={setCode}>
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
                <InputOTPSlot index={4} />
                <InputOTPSlot index={5} />
              </InputOTPGroup>
            </InputOTP>
          </div>
          {error && <p className="text-sm text-destructive text-center">{error}</p>}
          <Button
            onClick={handleVerifyCode}
            disabled={loading || code.length !== 6}
            className="w-full h-11 rounded-xl"
          >
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
            Verify Code
          </Button>
          <button
            type="button"
            onClick={() => { setStep("email"); setCode(""); setError(""); }}
            className="text-sm text-muted-foreground hover:text-foreground w-full text-center"
          >
            Didn't receive it? Go back
          </button>
        </>
      )}

      {/* Step 3: New Password */}
      {step === "newpass" && (
        <form onSubmit={handleResetPassword} className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="reset-new-pw" className="text-sm">New Password</Label>
            <div className="relative">
              <Input
                id="reset-new-pw"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 rounded-xl pr-10"
                disabled={loading}
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="reset-confirm-pw" className="text-sm">Confirm Password</Label>
            <Input
              id="reset-confirm-pw"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-11 rounded-xl"
              disabled={loading}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full h-11 rounded-xl">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}
            Reset Password
          </Button>
        </form>
      )}
    </div>
  );
}

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [accountStatus, setAccountStatus] = useState<{ status: string; message: string } | null>(null);
  
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setAccountStatus(null);

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const fieldErrors: { email?: string; password?: string } = {};
      result.error.errors.forEach((err) => {
        if (err.path[0] === "email") fieldErrors.email = err.message;
        if (err.path[0] === "password") fieldErrors.password = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);

    try {
      // First check account status before attempting login
      const { data: statusData } = await supabase.functions.invoke("manage-user", {
        body: { action: "check-status", email },
      });

      if (statusData?.status === "paused") {
        setAccountStatus({ status: "paused", message: statusData.message });
        setLoading(false);
        return;
      }

      if (statusData?.status === "deleted" || statusData?.status === "not_found") {
        // Don't block login — just proceed. Auth will handle invalid credentials.
        // Only block for paused/suspended accounts.
      }

      const { error } = await signIn(email, password);
      
      if (error) {
        // Check if the error is a ban (paused account that tried to bypass)
        if (error.message?.toLowerCase().includes("banned") || error.message?.toLowerCase().includes("user is banned")) {
          setAccountStatus({
            status: "paused",
            message: "Your account has been temporarily suspended by your administrator. Please contact them to reactivate your access.",
          });
        } else {
          toast({
            title: "Login failed",
            description: error.message === "Invalid login credentials" 
              ? "Invalid email or password. Please try again."
              : error.message,
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: "Welcome back!",
          description: "You have successfully logged in.",
        });
        navigate("/");
      }
    } catch (err) {
      toast({
        title: "Error",
        description: "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      {/* Left side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 gradient-hero items-center justify-center p-12 relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-20 left-20 h-72 w-72 rounded-full bg-primary/10 blur-3xl float-effect" />
          <div className="absolute bottom-20 right-20 h-96 w-96 rounded-full bg-primary/5 blur-3xl float-effect" style={{ animationDelay: '2s' }} />
          <div className="absolute top-1/2 left-1/3 h-48 w-48 rounded-full bg-accent/5 blur-3xl float-effect" style={{ animationDelay: '4s' }} />
          <div className="absolute inset-0 opacity-5" style={{
            backgroundImage: 'linear-gradient(hsl(var(--primary) / 0.3) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary) / 0.3) 1px, transparent 1px)',
            backgroundSize: '60px 60px'
          }} />
        </div>
        
        <div className="max-w-md text-center animate-fade-in relative z-10">
          <div className="inline-flex h-28 w-28 items-center justify-center rounded-3xl bg-white/10 backdrop-blur-xl mb-8 overflow-hidden border border-white/20"
            style={{ boxShadow: '0 20px 60px -15px hsla(174, 62%, 38%, 0.4), 0 0 40px hsla(174, 62%, 48%, 0.15)' }}>
            <img src={zainnLogo} alt="Zainn Logo" className="h-22 w-22 object-contain" />
          </div>
          <h1 className="text-5xl font-bold text-white mb-4 tracking-tight">Zainn</h1>
          <p className="text-lg text-white/70 leading-relaxed">
            Modern workforce management platform for teams who want to achieve more.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            {['Attendance', 'Tasks', 'Chat', 'Analytics'].map((tag, i) => (
              <span 
                key={tag}
                className="px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm text-white/80 text-sm border border-white/10 float-effect"
                style={{ animationDelay: `${i * 0.5}s` }}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Right side - Login Form */}
      <div className="flex flex-1 items-center justify-center p-8 relative">
        <div className="absolute inset-0 opacity-30" style={{
          backgroundImage: 'radial-gradient(circle at 50% 50%, hsl(var(--primary) / 0.05) 0%, transparent 70%)'
        }} />
        
        <div className="w-full max-w-md space-y-8 animate-slide-up relative z-10">
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            <div className="inline-flex h-20 w-20 items-center justify-center rounded-2xl gradient-hero mb-4 overflow-hidden"
              style={{ boxShadow: '0 10px 40px -10px hsla(174, 62%, 38%, 0.3)' }}>
              <img src={zainnLogo} alt="Zainn Logo" className="h-16 w-16 object-contain" />
            </div>
            <h1 className="text-2xl font-bold">Zainn</h1>
          </div>

          <div className="text-center lg:text-left">
            <h2 className="text-3xl font-bold tracking-tight">Welcome back</h2>
            <p className="mt-2 text-muted-foreground">
              Sign in to your account to continue
            </p>
          </div>

          {/* Account Status Alerts */}
          {accountStatus && (
            <div className={cn(
              "rounded-xl border p-5 space-y-3 animate-fade-in",
              accountStatus.status === "paused" 
                ? "bg-warning/5 border-warning/30" 
                : "bg-destructive/5 border-destructive/30"
            )}>
              <div className="flex items-start gap-3">
                <div className={cn(
                  "h-10 w-10 rounded-full flex items-center justify-center shrink-0",
                  accountStatus.status === "paused" ? "bg-warning/10" : "bg-destructive/10"
                )}>
                  {accountStatus.status === "paused" ? (
                    <Ban className="h-5 w-5 text-warning" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-destructive" />
                  )}
                </div>
                <div>
                  <p className="font-semibold">
                    {accountStatus.status === "paused" ? "Account Suspended" : "Account Deleted"}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {accountStatus.message}
                  </p>
                </div>
              </div>
              <Button 
                variant="outline" 
                onClick={() => setAccountStatus(null)} 
                className="w-full rounded-xl"
                size="sm"
              >
                Try a different account
              </Button>
            </div>
          )}

          <ForgotPasswordFlow />

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-medium">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setAccountStatus(null); }}
                className={cn("h-12 rounded-xl bg-muted/50 border-border/50 focus:bg-card transition-colors", errors.email && "border-destructive")}
                disabled={loading}
              />
              {errors.email && (
                <p className="text-sm text-destructive">{errors.email}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-medium">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={cn("h-12 rounded-xl bg-muted/50 border-border/50 focus:bg-card transition-colors pr-10", errors.password && "border-destructive")}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-sm text-destructive">{errors.password}</p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full h-12 text-base font-semibold rounded-xl gradient-primary hover:opacity-90 transition-all duration-300 group"
              disabled={loading}
              style={{ boxShadow: '0 4px 20px -4px hsl(var(--primary) / 0.4)' }}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </Button>
          </form>

          <div className="space-y-4 text-center">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 text-sm text-primary font-medium hover:underline transition-all group"
            >
              <Building2 className="h-4 w-4" />
              Register Your Business
              <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
            </Link>
            <p className="text-sm text-muted-foreground">
              Employee? Contact your administrator for account access
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
