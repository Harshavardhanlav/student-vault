import { createFileRoute } from "@tanstack/react-router";
import { StudentVaultApp } from "@/features/student-vault/student-vault-app";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Student Vault — Your academic files, one vault" },
      { name: "description", content: "Organize academic files, browse shared resources, and create temporary private folders in Student Vault." },
      { property: "og:title", content: "Student Vault — Your academic files, one vault" },
      { property: "og:description", content: "Organize academic files, browse shared resources, and create temporary private folders in Student Vault." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudentVaultApp,
});
