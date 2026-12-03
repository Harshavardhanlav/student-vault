import { createFileRoute } from "@tanstack/react-router";
import { VivaSubjectPage } from "@/features/student-vault/viva/viva-subject-page";

export const Route = createFileRoute("/viva/$subject")({
  component: VivaSubjectRoute,
});

function VivaSubjectRoute() {
  const { subject } = Route.useParams();
  return <VivaSubjectPage subjectSlug={subject} />;
}
