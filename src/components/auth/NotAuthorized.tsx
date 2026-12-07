import { Button } from "@/components/shared/Button";
import { AuthLayout } from "@/components/auth/AuthLayout";

interface NotAuthorizedProps {
  onSignOut: () => void;
}

export function NotAuthorized({ onSignOut }: NotAuthorizedProps) {
  return (
    <AuthLayout
      title="Not authorized"
      subtitle="This account is signed in but doesn't have access to the dashboard here."
    >
      <Button variant="secondary" onClick={onSignOut} className="w-full">
        Sign out
      </Button>
    </AuthLayout>
  );
}
