import { SignIn } from "@clerk/nextjs";
import { AuthLayout } from "@/components/AuthLayout";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthLayout mode="sign-in">
      <SignIn fallbackRedirectUrl="/dashboard" />
    </AuthLayout>
  );
}
