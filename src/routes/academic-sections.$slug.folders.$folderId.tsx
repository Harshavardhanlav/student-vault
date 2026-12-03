import { createFileRoute } from "@tanstack/react-router";
import { AcademicSectionPage } from "@/features/student-vault/academic-sections/academic-section-page";

export const Route = createFileRoute("/academic-sections/$slug/folders/$folderId")({
  component: AcademicFolderRoute,
});

function AcademicFolderRoute() {
  const { slug, folderId } = Route.useParams();
  return <AcademicSectionPage slug={slug} folderId={folderId} />;
}
