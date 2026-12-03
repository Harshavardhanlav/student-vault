import { createFileRoute } from "@tanstack/react-router";
import { StudentVaultApp } from "@/features/student-vault/student-vault-app";

export const Route = createFileRoute("/folder/$viewerToken")({
  component: SharedFolderPage,
});

function SharedFolderPage() {
  const { viewerToken } = Route.useParams();
  return <StudentVaultApp viewerToken={viewerToken} />;
}
