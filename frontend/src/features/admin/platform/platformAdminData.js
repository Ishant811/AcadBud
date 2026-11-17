import { CURRICULUM_CSV_HEADERS } from "@/lib/csv.js";


export const tabs = [
  ["requests", "Access queue"], ["institutions", "Institutions"], ["curriculum", "Curriculum"],
  ["invitations", "Invitations"], ["users", "User access"], ["contributors", "Authors"], ["audit", "Audit & activity"],
];
export function stamp(value) { if (!value) return "—"; const d = new Date(value); return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }); }
export function downloadTemplate() {
  const csv = `${CURRICULUM_CSV_HEADERS.join(",")}\r\n`;
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = "acadbud-curriculum-template.csv"; a.click(); URL.revokeObjectURL(url);
}
