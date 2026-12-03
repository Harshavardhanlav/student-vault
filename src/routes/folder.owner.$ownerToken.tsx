import { createFileRoute } from "@tanstack/react-router";
import { StudentVaultApp } from "@/features/student-vault/student-vault-app";

export const Route = createFileRoute("/folder/owner/$ownerToken")({
  component: OwnerFolderPage,
});

function OwnerFolderPage() {
  const { ownerToken } = Route.useParams();
  return <StudentVaultApp ownerToken={ownerToken} />;
}
