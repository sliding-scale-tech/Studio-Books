import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <div className="flex h-svh items-center justify-center bg-background">
      <SignIn />
    </div>
  );
}
