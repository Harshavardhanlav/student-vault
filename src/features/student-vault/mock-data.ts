export type FileKind = "PDF" | "DOCX" | "JPG" | "PNG" | "ZIP" | "PY" | "JAVA";

export interface VaultFile {
  id: string;
  name: string;
  kind: FileKind;
  size: string;
  uploaded: string;
  modified: string;
  folder: string;
  shared?: boolean;
  description?: string;
}

export interface ResourceFolder {
  name: string;
  folders?: ResourceFolder[];
  files?: VaultFile[];
}

export const personalFiles: VaultFile[] = [
  { id: "f-01", name: "Data Structures — Unit 3 Notes.pdf", kind: "PDF", size: "4.8 MB", uploaded: "Today", modified: "2 hours ago", folder: "My files", shared: true, description: "Stacks, queues, trees and graph traversal notes." },
  { id: "f-02", name: "Database Systems Lab Record.docx", kind: "DOCX", size: "1.2 MB", uploaded: "Today", modified: "5 hours ago", folder: "My files", description: "Semester lab exercises and query outputs." },
  { id: "f-03", name: "Campus timetable — Fall.jpg", kind: "JPG", size: "2.6 MB", uploaded: "Yesterday", modified: "Yesterday", folder: "Images" },
  { id: "f-04", name: "Python practice set 04.py", kind: "PY", size: "18 KB", uploaded: "Yesterday", modified: "Yesterday", folder: "Code" },
  { id: "f-05", name: "Operating Systems — revision.pdf", kind: "PDF", size: "6.1 MB", uploaded: "Nov 28, 2026", modified: "Nov 28, 2026", folder: "My files", shared: true, description: "Processes, scheduling, memory and file systems." },
  { id: "f-06", name: "Networks project assets.zip", kind: "ZIP", size: "28.4 MB", uploaded: "Nov 27, 2026", modified: "Nov 27, 2026", folder: "Archives" },
  { id: "f-07", name: "Java inheritance examples.java", kind: "JAVA", size: "24 KB", uploaded: "Nov 26, 2026", modified: "Nov 26, 2026", folder: "Code" },
  { id: "f-08", name: "Computer Networks — lab manual.pdf", kind: "PDF", size: "8.3 MB", uploaded: "Nov 25, 2026", modified: "Nov 25, 2026", folder: "My files", description: "Hands-on networking experiments and checklists." },
  { id: "f-09", name: "Database schema diagram.png", kind: "PNG", size: "880 KB", uploaded: "Nov 24, 2026", modified: "Nov 24, 2026", folder: "Images" },
  { id: "f-10", name: "Web development sprint plan.docx", kind: "DOCX", size: "640 KB", uploaded: "Nov 22, 2026", modified: "Nov 22, 2026", folder: "My files" },
  { id: "f-11", name: "Algorithms quick reference.pdf", kind: "PDF", size: "3.4 MB", uploaded: "Nov 21, 2026", modified: "Nov 21, 2026", folder: "My files", description: "Complexity, sorting and graph algorithms at a glance." },
  { id: "f-12", name: "Lab screenshots.zip", kind: "ZIP", size: "14.2 MB", uploaded: "Nov 20, 2026", modified: "Nov 20, 2026", folder: "Archives" },
];

const resourceFile = (
  id: string,
  name: string,
  kind: FileKind,
  size: string,
  description: string,
): VaultFile => ({
  id,
  name,
  kind,
  size,
  uploaded: "Nov 29, 2026",
  modified: "Nov 29, 2026",
  folder: "Academic resources",
  description,
});

export const resourceTree: ResourceFolder = {
  name: "Academic Resources",
  folders: [
    {
      name: "CSE",
      folders: [
        { name: "1st Year", folders: [{ name: "Python Lab", files: [resourceFile("r-01", "Python Programming — lab manual.pdf", "PDF", "3.2 MB", "A practical guide to introductory Python labs.")], folders: [{ name: "Exercises", files: [resourceFile("r-02", "Python exercises — week 1.py", "PY", "12 KB", "Starter exercises covering variables and loops.")] }] }] },
        { name: "2nd Year", folders: [{ name: "Database Management", files: [resourceFile("r-03", "Relational Database Systems — syllabus.pdf", "PDF", "1.1 MB", "Course outline, learning objectives and reading list.")], folders: [{ name: "Lab", files: [resourceFile("r-04", "SQL practice workbook.pdf", "PDF", "2.7 MB", "Worked SQL exercises for the database lab.")] }] }] },
        { name: "3rd Year", folders: [
          { name: "Data Structures", files: [resourceFile("r-05", "ADSA — lecture notes, Unit 3.pdf", "PDF", "5.4 MB", "Trees, heaps and graph algorithms for exam revision."), resourceFile("r-06", "ADSA lab programs.zip", "ZIP", "2.9 MB", "Reference implementations for the practical sessions.")] },
          { name: "Operating Systems", files: [resourceFile("r-07", "Operating Systems — lecture notes.pdf", "PDF", "6.8 MB", "Processes, concurrency, memory and storage systems.")] },
          { name: "Java Lab", files: [resourceFile("r-08", "Java programming lab manual.docx", "DOCX", "1.6 MB", "Weekly experiments for object-oriented programming.")] },
          { name: "Computer Networks", files: [resourceFile("r-09", "Computer Networks — previous papers.pdf", "PDF", "4.1 MB", "A curated set of previous semester question papers.")] },
        ] },
        { name: "4th Year", folders: [{ name: "Web Development", files: [resourceFile("r-10", "Full-stack web development syllabus.pdf", "PDF", "980 KB", "Module plan, assessment schedule and suggested projects.")] }] },
      ],
    },
    { name: "ECE", folders: [{ name: "2nd Year", folders: [{ name: "Digital Systems", files: [resourceFile("r-11", "Digital systems — course notes.pdf", "PDF", "4.3 MB", "Combinational and sequential circuit design notes.")] }] }, { name: "3rd Year", folders: [{ name: "Signal Processing", files: [resourceFile("r-12", "Signals and systems — lab guide.pdf", "PDF", "2.4 MB", "Experiment sheets for signal analysis labs.")] }] }] },
    { name: "MECH", folders: [{ name: "2nd Year", folders: [{ name: "Thermodynamics", files: [resourceFile("r-13", "Thermodynamics — worked problems.pdf", "PDF", "3.7 MB", "Worked examples for core thermodynamics topics.")] }] }] },
    { name: "IT", folders: [{ name: "3rd Year", folders: [{ name: "Web Development", files: [resourceFile("r-14", "Web development — project brief.docx", "DOCX", "720 KB", "Milestones and assessment criteria for the term project.")] }] }] },
    { name: "Previous Question Papers", folders: [{ name: "CSE", folders: [{ name: "3rd Year", files: [resourceFile("r-15", "CSE Semester 5 — question papers.zip", "ZIP", "18.6 MB", "Previous semester papers for core third-year subjects.")] }] }] },
  ],
};

export const resourceShortcuts = [
  { label: "Computer Science", path: ["CSE"] },
  { label: "Programming", path: ["CSE", "1st Year", "Python Lab"] },
  { label: "Data Structures", path: ["CSE", "3rd Year", "Data Structures"] },
  { label: "Database Management", path: ["CSE", "2nd Year", "Database Management"] },
  { label: "Python", path: ["CSE", "1st Year", "Python Lab"] },
  { label: "Java", path: ["CSE", "3rd Year", "Java Lab"] },
  { label: "Web Development", path: ["CSE", "4th Year", "Web Development"] },
  { label: "Previous Question Papers", path: ["Previous Question Papers"] },
];

export const activityLog = [
  { action: "New resource added", detail: "ADSA — lecture notes, Unit 3.pdf", time: "12 min ago" },
  { action: "Folder shared", detail: "Group project references", time: "48 min ago" },
  { action: "Resource downloaded", detail: "Python Programming — lab manual.pdf", time: "2 hours ago" },
  { action: "Private folder created", detail: "Study group handouts", time: "Yesterday" },
];