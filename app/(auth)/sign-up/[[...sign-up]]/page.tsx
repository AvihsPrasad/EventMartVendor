import { SignUp } from "@clerk/nextjs";
import { AuthLayout } from "@/components/AuthLayout";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthLayout mode="sign-up">
      <SignUp fallbackRedirectUrl="/onboarding" />
    </AuthLayout>
  );
}
